// Opportunity service: ranked matches per student, saving, and the 3-day
// deadline reminders (R2.3).

import type { Db } from "../db";
import { iso } from "../db";
import { forbidden, notFound } from "../errors";
import { log } from "../redact";
import { allowed } from "@/shared/campusbridge/roles";
import { sendTelegram } from "../telegram";
import { addDaysIso, todayIst } from "../time";
import { getStudentProfile, getTelegramChatId, listStudents, type PublicUser, type StudentProfile } from "../users";
import { listOpenOpportunities, toOpportunity } from "./ingest";
import { rankForProfile, type MatchResult } from "./matcher";

export const REMINDER_DAYS_BEFORE = 3;
/** Only matches this strong trigger an unsolicited reminder; saved items always do. */
export const REMINDER_MIN_SCORE = 45;

export function profileFor(student: StudentProfile) {
  return { id: student.id, department: student.department, studyYear: student.studyYear, skills: student.skills, interests: student.interests };
}

export async function savedIds(db: Db, userId: string): Promise<Set<string>> {
  const rows = await db.query<{ opportunity_id: string }>("select opportunity_id from cb_saved_opportunities where user_id = $1", [userId]);
  return new Set(rows.map((r) => r.opportunity_id));
}

export async function matchesForStudent(
  db: Db,
  viewer: PublicUser,
  studentId: string,
  opts: { limit?: number; now?: Date } = {},
): Promise<{ student: StudentProfile; today: string; matches: (MatchResult & { saved: boolean })[] }> {
  const own = viewer.id === studentId;
  if (own ? !allowed(viewer.role, "opportunity.viewOwn") : !allowed(viewer.role, "opportunity.viewAny")) {
    throw forbidden("You can only view your own matches.");
  }
  const student = await getStudentProfile(db, studentId);
  if (!student) throw notFound("Student not found.");

  const today = todayIst(opts.now);
  const all = await listOpenOpportunities(db, today);
  const ranked = rankForProfile(all, profileFor(student), today).slice(0, opts.limit ?? 20);
  const saved = await savedIds(db, studentId);
  return { student, today, matches: ranked.map((m) => ({ ...m, saved: saved.has(m.opportunity.id) })) };
}

export async function setSaved(db: Db, user: PublicUser, opportunityId: string, saved: boolean): Promise<void> {
  if (!allowed(user.role, "opportunity.save")) throw forbidden();
  const exists = await db.query("select 1 from cb_opportunities where id = $1", [opportunityId]);
  if (!exists.length) throw notFound("Opportunity not found.");
  if (saved) {
    await db.query("insert into cb_saved_opportunities (user_id, opportunity_id) values ($1, $2) on conflict do nothing", [user.id, opportunityId]);
  } else {
    await db.query("delete from cb_saved_opportunities where user_id = $1 and opportunity_id = $2", [user.id, opportunityId]);
  }
}

export async function listAllOpen(db: Db, now = new Date()) {
  return listOpenOpportunities(db, todayIst(now));
}

export async function notify(db: Db, userId: string, n: { kind: string; title: string; body: string; link?: string }) {
  await db.query("insert into cb_notifications (user_id, kind, title, body, link) values ($1, $2, $3, $4, $5)", [userId, n.kind, n.title, n.body, n.link ?? null]);
}

export async function listNotifications(db: Db, userId: string, limit = 30) {
  const rows = await db.query<Record<string, unknown>>(
    "select id, at, kind, title, body, link, read_at from cb_notifications where user_id = $1 order by at desc, id desc limit $2",
    [userId, limit],
  );
  return rows.map((r) => ({ id: Number(r.id), at: iso(r.at), kind: String(r.kind), title: String(r.title), body: String(r.body), link: (r.link as string) ?? null, read: Boolean(r.read_at) }));
}

/**
 * Deadline reminders, exactly REMINDER_DAYS_BEFORE calendar days (IST) before
 * the deadline, for (a) opportunities the student saved and (b) strong matches.
 * Idempotent: cb_reminders has a unique (user, opportunity, kind) key, so
 * running the scheduler every 20 seconds still sends each reminder once.
 */
export async function runDeadlineReminders(db: Db, now = new Date(), deps: { sendTelegram?: typeof sendTelegram } = {}): Promise<number> {
  const today = todayIst(now);
  const target = addDaysIso(today, REMINDER_DAYS_BEFORE);
  const dueRows = await db.query<Record<string, unknown>>(
    "select *, deadline::text as deadline_text from cb_opportunities where deadline = $1::date",
    [target],
  );
  if (!dueRows.length) return 0;
  const due = dueRows.map(toOpportunity);
  const students = await listStudents(db);
  const send = deps.sendTelegram ?? sendTelegram;
  let sent = 0;

  for (const s of students) {
    const saved = await savedIds(db, s.id);
    const ranked = rankForProfile(due, profileFor(s), today);
    const picks = ranked.filter((m) => saved.has(m.opportunity.id) || m.score >= REMINDER_MIN_SCORE);

    for (const m of picks) {
      const claim = await db.query<{ id: number }>(
        `insert into cb_reminders (user_id, opportunity_id, kind) values ($1, $2, 'deadline_3d')
         on conflict (user_id, opportunity_id, kind) do nothing returning id`,
        [s.id, m.opportunity.id],
      );
      if (!claim.length) continue; // already reminded

      const title = `⏰ 3 days left: ${m.opportunity.title}`;
      const body = `${m.opportunity.organization} · deadline ${m.opportunity.deadline}. ${saved.has(m.opportunity.id) ? "You saved this." : `Match score ${m.score}/100.`}`;
      await notify(db, s.id, { kind: "deadline_reminder", title, body, link: m.opportunity.applyUrl });

      const channels: Record<string, unknown> = { inApp: true };
      const chatId = await getTelegramChatId(db, s.id);
      if (chatId) {
        const tg = await send(db, {
          chatId,
          text: `<b>${escapeHtml(title)}</b>\n${escapeHtml(body)}\n<a href="${escapeHtml(m.opportunity.applyUrl)}">Apply</a>`,
          refType: "reminder",
          refId: m.opportunity.id,
        });
        channels.telegram = tg;
      }
      await db.query("update cb_reminders set channels = $2::jsonb where id = $1", [claim[0].id, JSON.stringify(channels)]);
      sent++;
    }
  }
  if (sent) log.info(`deadline reminders sent: ${sent}`);
  return sent;
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
