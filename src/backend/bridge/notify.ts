import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { OPPORTUNITY_COLUMNS } from "../opportunities/records";
import { istDate } from "../opportunities/runs";
import { daysUntil } from "../opportunities/score";
import { parsePreferences, type OpportunityPreferences } from "../opportunities/preferences";
import { resumeSkillSet } from "../../shared/resume/gap";
import { sanitizeSections } from "../../shared/resume/types";
import { audit, recordJob, transaction } from "./db";
import { collegeRoster } from "./college";
import { rankedMatches } from "./matches";
import { appUrl, mailQueued, mailStore, queueMail, renderMail, type MailInput } from "./email";

/** Only listings this close to the student's profile are emailed. */
export const MATCH_MIN = 60;
const DIGEST_SIZE = 5;
const REMINDERS_PER_RUN = 3;

export interface MailStudent {
  id: string;
  email: string;
  name: string;
  department: string | null;
  studyYear: number | null;
  preferences?: OpportunityPreferences;
  resumeSkills: string[];
  /** Opportunity id → tracker status ("saved", "applied", …). */
  saves: Map<string, string>;
}

const footer = (manage: string) =>
  `You receive this because email alerts are on in your BVCITS CampusBridge profile. Turn them off: ${manage}`;

function when(days: number) {
  return days <= 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days`;
}

/**
 * Decide which emails one student should get now. Pure, so it can be tested
 * without a database: a daily digest of new strong matches, and deadline
 * reminders 3 days and 1 day before for strong matches and saved listings.
 */
export function planStudentMail(
  student: MailStudent,
  rows: Record<string, unknown>[],
  now: Date,
  state: { seen: (opportunityId: string) => boolean; queued: (key: string) => boolean },
): { mails: MailInput[]; seen: string[] } {
  const ranked = rankedMatches(rows, {
    department: student.department, studyYear: student.studyYear,
    preferences: student.preferences, resumeSkills: student.resumeSkills,
  }, now);
  const strong = ranked.filter(item => (item.score.fit.percent ?? 0) >= MATCH_MIN).slice(0, 10);
  const today = istDate(now);
  const manage = appUrl("/dashboard/profile#email-alerts");
  const mails: MailInput[] = [];
  const seen: string[] = [];

  const fresh = strong.filter(item => !state.seen(item.opportunity.id)).slice(0, DIGEST_SIZE);
  const digestKey = `matches:${student.id}:${today}`;
  if (fresh.length && !state.queued(digestKey)) {
    const count = fresh.length;
    const body = renderMail({
      heading: count === 1 ? "A new opportunity matches your profile" : `${count} new opportunities match your profile`,
      intro: [`Hi ${student.name},`, "These verified listings fit your skills and preferences.",
        "మీ ప్రొఫైల్‌కు సరిపోయే కొత్త అవకాశాలు · आपकी प्रोफ़ाइल से मेल खाते नए अवसर"],
      items: fresh.map(({ opportunity, score }) => ({
        title: `${opportunity.title} · ${opportunity.organization}`,
        meta: [`${score.fit.percent}% match`, opportunity.deadline ? `apply by ${opportunity.deadline}` : "no deadline listed"].join(" · "),
        url: opportunity.applyUrl,
      })),
      action: { label: "See all your matches", url: appUrl("/dashboard/matches") },
      footer: footer(manage),
    });
    mails.push({ key: digestKey, kind: "match", to: student.email,
      subject: count === 1 ? `New match: ${fresh[0].opportunity.title}` : `${count} new opportunities match your profile`, ...body });
    seen.push(...fresh.map(item => item.opportunity.id));
  }

  // Remind about strong matches and anything the student saved but has not applied to.
  const open = new Map(ranked.map(item => [item.opportunity.id, item]));
  const candidates = new Map(strong.map(item => [item.opportunity.id, item]));
  for (const [id, status] of student.saves) {
    const item = open.get(id);
    if (item && status === "saved") candidates.set(id, item);
  }
  let reminders = 0;
  for (const [id, { opportunity, score }] of candidates) {
    if (reminders >= REMINDERS_PER_RUN) break;
    const status = student.saves.get(id);
    if (status && status !== "saved") continue;
    const days = daysUntil(opportunity.deadline, now);
    if (days === null || days < 0 || days > 3) continue;
    const stage = days <= 1 ? "1d" : "3d";
    const key = `deadline:${student.id}:${id}:${opportunity.deadline}:${stage}`;
    // A listing first seen 1 day out gets only the last reminder.
    if (state.queued(key)) continue;
    const body = renderMail({
      heading: `Deadline ${when(days)}: ${opportunity.title}`,
      intro: [`Hi ${student.name},`,
        `${opportunity.organization} closes applications ${when(days)} (${opportunity.deadline}).`,
        status === "saved" ? "You saved this listing." : `It is a ${score.fit.percent}% match for your profile.`,
        `గడువు ${days <= 0 ? "ఈరోజు" : days + " రోజుల్లో"} · समय सीमा ${days <= 0 ? "आज" : days + " दिन में"}`],
      action: { label: "Apply now", url: opportunity.applyUrl },
      footer: footer(manage),
    });
    mails.push({ key, kind: "deadline", to: student.email,
      subject: `Reminder: ${opportunity.title} closes ${when(days)}`, ...body });
    reminders++;
  }
  return { mails, seen };
}

interface UserMeta {
  preferences?: OpportunityPreferences;
  alerts: boolean;
  email?: string;
  department?: string;
  confirmed: boolean;
}

export async function userMetadata(client: SupabaseClient) {
  const meta = new Map<string, UserMeta>();
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await client.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) throw new Error("User list unavailable");
    for (const user of data.users) {
      meta.set(user.id, {
        preferences: parsePreferences(user.user_metadata?.opportunity_preferences),
        alerts: user.user_metadata?.email_alerts !== false,
        email: user.email?.trim().toLowerCase(),
        department: user.app_metadata?.campus_department,
        confirmed: Boolean(user.email_confirmed_at),
      });
    }
    if (data.users.length < 1000) return meta;
  }
  throw new Error("Recipient directory incomplete");
}

/** Queue match digests and deadline reminders for every student with email alerts on. */
export async function syncStudentMail(client: SupabaseClient, now = new Date()) {
  const [profiles, meta, resumes, saves, listings] = await Promise.all([
    client.from("profiles").select("id,email,full_name,department,study_year")
      .eq("role", "student").eq("is_active", true).limit(2000),
    userMetadata(client),
    client.from("resumes").select("student_id,sections,updated_at").order("updated_at", { ascending: false }).limit(5000),
    client.from("opportunity_saves").select("user_id,opportunity_id,status").limit(20_000),
    client.from("opportunities").select(`${OPPORTUNITY_COLUMNS}, last_check_result, retired_at`)
      .eq("status", "verified").is("retired_at", null)
      .or(`deadline.is.null,deadline.gte.${istDate(now)}`)
      .order("discovered_at", { ascending: false }).limit(300),
  ]);
  if (profiles.error || listings.error) {
    recordJob("mail", "error", now);
    throw new Error("Student mail source unavailable");
  }
  const skills = new Map<string, string[]>();
  for (const row of resumes.data ?? []) {
    const id = String(row.student_id);
    if (!skills.has(id)) skills.set(id, resumeSkillSet(sanitizeSections(row.sections)));
  }
  const saved = new Map<string, Map<string, string>>();
  for (const row of saves.data ?? []) {
    const id = String(row.user_id);
    if (!saved.has(id)) saved.set(id, new Map());
    saved.get(id)!.set(String(row.opportunity_id), String(row.status));
  }
  const db = mailStore();
  const isSeen = db.prepare("SELECT 1 FROM bridge_mail_seen WHERE student_id=? AND opportunity_id=?");
  const markSeen = db.prepare("INSERT OR IGNORE INTO bridge_mail_seen (student_id,opportunity_id,created) VALUES (?,?,?)");
  let queued = 0;
  for (const profile of profiles.data ?? []) {
    const id = String(profile.id);
    const info = meta.get(id);
    if (!info?.alerts) continue;
    const student: MailStudent = {
      id, email: String(profile.email), name: String(profile.full_name || "student"),
      department: profile.department ?? null, studyYear: profile.study_year ?? null,
      preferences: info.preferences, resumeSkills: skills.get(id) ?? [], saves: saved.get(id) ?? new Map(),
    };
    const plan = planStudentMail(student, listings.data ?? [], now, {
      seen: opportunity => Boolean(isSeen.get(id, opportunity)),
      queued: mailQueued,
    });
    for (const mail of plan.mails) if (queueMail(mail, now)) queued++;
    for (const opportunity of plan.seen) markSeen.run(id, opportunity, now.toISOString());
  }
  recordJob("mail", String(queued), now);
  return queued;
}

/** Recipients for an announcement: active accounts in its audience (all roles when empty) and department. */
async function recipients(client: SupabaseClient, roles: string[], department: string | null) {
  let query = client.from("profiles").select("id,email,full_name,role,department,is_active").eq("is_active", true).limit(2000);
  if (roles.length) query = query.in("role", roles);
  if (department) query = query.eq("department", department);
  const { data, error } = await query;
  if (error) throw new Error("Recipient list unavailable");
  return data ?? [];
}

type Recipient = { email: string; name: string; key: string; college: boolean };

/** Only registered, eligible students or explicitly listed college mailboxes.
 * An inactive or opted-out account must not re-enter through the roster. */
function circularRecipients(id: string, department: string, people: Awaited<ReturnType<typeof recipients>>,
  meta: Map<string, UserMeta>): Recipient[] {
  const contacts = new Map<string, Recipient>();
  const registered = new Set([...meta.values()].map(info => info.email).filter(Boolean));
  for (const person of people) {
    const email = String(person.email).trim().toLowerCase();
    registered.add(email);
    const info = meta.get(String(person.id));
    if (!info?.alerts || person.is_active === false || person.role !== "student" ||
        (info.email && info.email !== email) || (info.department ?? person.department) !== department) continue;
    contacts.set(email, { email, name: person.full_name?.trim() || "", key: `circular:${id}:${person.id}`, college: false });
  }
  const targets = mailStore().prepare(
    "SELECT email, mail_key FROM bridge_circular_targets WHERE source_id=? AND department=?"
  ).all(id, department);
  if (targets.length) {
    const roster = new Map(collegeRoster().filter(row => row.department === department).map(row => [row.email, row]));
    for (const target of targets) {
      const email = String(target.email);
      const current = roster.get(email);
      const student = contacts.get(email);
      if (!current || (!student && registered.has(email))) continue;
      const name = student?.name || current.name || email.split("@")[0].toUpperCase();
      contacts.set(email, { email, name, key: String(target.mail_key), college: true });
    }
  }
  return [...contacts.values()];
}

function publicPortalLink(path: string): string | undefined {
  const url = new URL(appUrl(path));
  if (url.protocol !== "https:" || ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) return;
  return url.href;
}

/** Email announcements and circulars that staff asked to send, once they are live. */
export async function syncRequestedMail(client: SupabaseClient, now = new Date()) {
  const db = mailStore();
  const pending = db.prepare(`SELECT * FROM bridge_mail_requests WHERE done IS NULL
    ORDER BY (source='circular') DESC, created LIMIT 20`).all();
  if (!pending.length) return 0;
  const meta = await userMetadata(client);
  const finish = db.prepare("UPDATE bridge_mail_requests SET done=?, detail=? WHERE source=? AND source_id=?");
  let queued = 0;
  for (const request of pending) {
    const source = String(request.source), id = String(request.source_id);
    if (Date.parse(String(request.created)) < now.getTime() - 30 * 86_400_000) {
      finish.run(now.toISOString(), "expired", source, id);
      continue;
    }
    let mail: { subject: string; heading: string; body: string; roles: string[]; department: string | null; link: string } | null = null;
    if (source === "announcement") {
      const { data, error } = await client.from("announcements")
        .select("id,title,body,audience,department,published,publish_at,expires_at").eq("id", id).maybeSingle();
      if (error) continue;
      if (!data || (data.expires_at && Date.parse(data.expires_at) <= now.getTime())) {
        finish.run(now.toISOString(), "not sent", source, id);
        continue;
      }
      // Scheduled or draft announcements wait until they are visible on the portal.
      if (!data.published || Date.parse(data.publish_at) > now.getTime()) continue;
      mail = { subject: `BVCITS: ${data.title}`, heading: data.title, body: data.body,
        roles: Array.isArray(data.audience) ? data.audience.map(String) : [],
        department: data.department ?? null, link: appUrl("/dashboard/announcements") };
    } else if (source === "circular") {
      let row: Record<string, unknown> | undefined;
      try {
        row = db.prepare(`SELECT department,title,body,stage FROM current_circulars WHERE id=?`).get(id);
      } catch {
        continue; // The circular store is created on first use.
      }
      if (!row || row.stage !== "published") continue;
      mail = { subject: `${row.department} circular: ${row.title}`, heading: String(row.title), body: String(row.body),
        roles: ["student"], department: String(row.department), link: appUrl("/dashboard/circulars#" + id) };
    } else {
      finish.run(now.toISOString(), "unknown", source, id);
      continue;
    }
    const people = await recipients(client, mail.roles, mail.department);
    const audience: Recipient[] = source === "circular"
      ? circularRecipients(id, String(mail.department), people, meta)
      : people.filter(person => meta.get(String(person.id))?.alerts !== false).map(person => ({
          key: `${source}:${id}:${person.id}`, email: String(person.email), name: person.full_name, college: false,
        }));
    // Another worker can finish the same request while Supabase is responding.
    queued += transaction(() => {
      if (!db.prepare("SELECT 1 FROM bridge_mail_requests WHERE source=? AND source_id=? AND done IS NULL")
        .get(source, id)) return 0;
      let count = 0;
      for (const person of audience) {
        const url = person.college ? publicPortalLink("/dashboard/circulars#" + id) : mail.link;
        const body = renderMail({
          heading: mail.heading,
          intro: [`Hi ${person.name || "there"},`, mail.body],
          action: url ? { label: "Open in CampusBridge", url } : undefined,
          footer: person.college
            ? `Sent to your college email for ${mail.department} circulars. Contact your department office to update your email preferences.`
            : footer(appUrl("/dashboard/profile#email-alerts")),
        });
        if (queueMail({ key: person.key, kind: source === "circular" ? "circular" : "announcement",
          to: person.email, subject: mail.subject, ...body }, now)) count++;
      }
      finish.run(now.toISOString(), `${count} recipients`, source, id);
      audit(null, "email.queued", `${source}:${id}`, `${count} recipients`);
      return count;
    });
  }
  return queued;
}
