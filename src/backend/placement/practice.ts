import "server-only";

import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { transaction } from "@/backend/bridge/db";
import { emailLive, mailStore, queueMail, renderMail, validEmail } from "@/backend/bridge/email";
import { userMetadata } from "@/backend/bridge/notify";
import { portalPublicOrigin } from "@/shared/bridge/public-sources";
import type { ExamSection } from "@/shared/placement/types";
import { runPipeline } from "./pipeline";

export const practiceIdPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const packColumns = "id, name, status, created_by, practice_department, practice_paper_id, practice_mail_mode, practice_origin, practice_mail_queued_at";

type PracticePack = {
  id: string;
  name: string;
  status: string;
  created_by: string | null;
  practice_department: string | null;
  practice_paper_id: string | null;
  practice_mail_mode: "sandbox" | "live" | null;
  practice_origin: string | null;
  practice_mail_queued_at: string | null;
};

export function practiceDestination() {
  const publicOrigin = portalPublicOrigin(process.env.CAMPUS_PUBLIC_URL);
  const live = Boolean(publicOrigin && emailLive());
  const localOrigin = process.env.CAMPUS_PUBLIC_URL;
  const local = localOrigin && URL.canParse(localOrigin) ? new URL(localOrigin) : null;
  return {
    mode: live ? "live" : "sandbox",
    origin: publicOrigin ?? (local && ["http:", "https:"].includes(local.protocol) &&
      ["localhost", "127.0.0.1", "[::1]"].includes(local.hostname) ? local.origin : "http://localhost:3011"),
  } as const;
}

async function getPack(client: SupabaseClient, id: string): Promise<PracticePack | null> {
  const { data, error } = await client.from("exam_definitions").select(packColumns).eq("id", id).maybeSingle();
  if (error) throw new Error("Placement practice request unavailable.");
  return data;
}

async function queueInvitations(client: SupabaseClient, pack: PracticePack, paperId: string) {
  const mode = pack.practice_mail_mode;
  const origin = pack.practice_origin;
  if (!mode || !origin || (mode === "live" && portalPublicOrigin(origin) !== origin)) {
    throw new Error("Invalid placement invitation delivery configuration.");
  }
  const directory = await userMetadata(client);
  const recipients = new Map<string, string>();
  for (let start = 0; ; start += 500) {
    const { data, error } = await client.from("profiles").select("id,email,full_name,department")
      .eq("role", "student").eq("is_active", true).order("id").range(start, start + 499);
    if (error || !data) throw new Error("Student directory unavailable.");
    for (const row of data) {
      const member = directory.get(row.id);
      const email = row.email?.trim().toLowerCase();
      const department = (member?.department ?? row.department)?.trim().toUpperCase();
      if (!member?.confirmed || !member.alerts || member.email !== email || !validEmail(email)) continue;
      if (pack.practice_department && department !== pack.practice_department.toUpperCase()) continue;
      recipients.set(email, row.full_name?.trim() || "student");
    }
    if (data.length < 500) break;
  }

  const now = new Date();
  const heading = `${pack.name} placement practice`;
  const items = [
    { title: "Take the practice exam", url: new URL(`/placement-portal/exam/${paperId}`, origin).href },
    { title: "Start the mock interview", url: new URL(`/placement-portal/interview/${pack.id}`, origin).href },
  ];
  const store = mailStore();
  const count = transaction(() => {
    const staged = store.prepare("SELECT detail FROM bridge_mail_requests WHERE source='placement' AND source_id=? AND done IS NOT NULL").get(pack.id);
    if (staged) return Number(staged.detail);
    for (const [email, name] of recipients) {
      const content = renderMail({
        heading,
        intro: [`Hello ${name},`, "Your practice exam and mock interview are ready. Sign in with your BVCITS portal account to get started.",
          "These exercises are based on available placement references and are for practice."],
        items,
        footer: "BVCITS Placement Portal · Manage your email alerts in My Profile.",
      });
      const recipientKey = createHash("sha256").update(email).digest("hex");
      queueMail({ key: `placement:${pack.id}:${recipientKey}`, kind: "placement", to: email, subject: heading, ...content }, now, mode);
    }
    const total = Number(store.prepare("SELECT count(*) AS total FROM bridge_mail WHERE kind='placement' AND key LIKE ?")
      .get(`placement:${pack.id}:%`)?.total ?? 0);
    store.prepare("INSERT INTO bridge_mail_requests (source,source_id,created,done,detail) VALUES ('placement',?,?,?,?)")
      .run(pack.id, now.toISOString(), now.toISOString(), String(total));
    return total;
  });
  const { error } = await client.from("exam_definitions").update({
    practice_mail_count: count, practice_mail_queued_at: now.toISOString(),
  }).eq("id", pack.id).is("practice_mail_queued_at", null);
  if (error) throw new Error("Could not record the placement email batch.");
}

export async function processPracticePack(client: SupabaseClient, id: string) {
  const pack = await getPack(client, id);
  if (!pack?.practice_mail_mode || pack.practice_mail_queued_at) return;

  if (pack.status === "draft") {
    const { data: claimant, error } = await client.from("exam_definitions")
      .update({ status: "researching", error_message: null }).eq("id", id).eq("status", "draft").select("id").maybeSingle();
    if (error) throw new Error("Could not start the placement practice request.");
    if (!claimant) return;
    if (!pack.created_by) {
      await client.from("exam_definitions").update({ status: "failed", error_message: "The requesting account is no longer available." }).eq("id", id);
      return;
    }
    const result = await runPipeline(client, { examId: id, examName: pack.name, adminUserId: pack.created_by, requireCompanySources: true });
    if (!result.ok) return;
    pack.status = "review";
  }

  if (pack.status === "review") {
    const { data: paper, error } = await client.from("papers").select("id,sections").eq("exam_id", id)
      .in("status", ["review", "published"]).order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (error || !paper) throw new Error("The generated practice paper is unavailable.");
    const sections = paper.sections as ExamSection[];
    const topics = [...new Set(sections.flatMap(({ name, topics }) => topics.length ? topics : [name]))].slice(0, 12);
    const { data: published, error: publishError } = await client.rpc("publish_placement_practice_pack", {
      p_exam_id: id, p_paper_id: paper.id, p_topics: topics,
    });
    if (publishError || !published) throw new Error("Could not publish the practice pack.");
    pack.status = "published";
    pack.practice_paper_id = paper.id;
  }
  if (pack.status === "published" && pack.practice_paper_id) await queueInvitations(client, pack, pack.practice_paper_id);
}

export async function syncPracticePacks(client: SupabaseClient) {
  const { data, error } = await client.from("exam_definitions").select("id").not("practice_mail_mode", "is", null)
    .is("practice_mail_queued_at", null).in("status", ["draft", "review", "published"])
    .order("updated_at", { ascending: true }).limit(5);
  if (error) throw new Error("Placement practice queue unavailable.");
  for (const { id } of data) {
    try { await processPracticePack(client, id); }
    catch (error) { console.error("[placement] Practice pack will retry", id, error); }
  }
}
