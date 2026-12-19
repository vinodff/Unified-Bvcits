import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { changeCircular } from "./circulars";
import { collegeRoster } from "./college";
import { deliverMail, mailStore, recentMail } from "./email";
import { runQueue } from "./jobs";
import { syncRequestedMail } from "./notify";
import type { BridgeActor } from "../../shared/bridge/shared";
import { deliverDue } from "./telegram";

vi.mock("server-only", () => ({}));
vi.mock("./college", async importOriginal => ({
  ...await importOriginal<typeof import("./college")>(),
  collegeRoster: vi.fn(),
}));

const cohort = Array.from({ length: 5 }, (_, i) => ({
  email: "00x00x000" + (i + 1) + "@bvcits.edu.in", department: "CSE", name: i === 0 ? "Anika" : undefined,
}));
const staff: BridgeActor = { id: "writer", name: "Test Faculty", department: "CSE", role: "staff" };
const hod: BridgeActor = { ...staff, id: "reviewer", role: "hod" };
const admin: BridgeActor = { ...staff, id: "publisher", role: "admin", department: null };
const resend = "https://api.resend.com/emails";
const telegram = "https://api.telegram.org/botmock/sendMessage";

beforeEach(() => {
  expect(process.env.NODE_ENV).toBe("test"); // bridgeDb must be in memory
  vi.stubEnv("BRIDGE_DRAFT_PROVIDER", "");
  vi.stubEnv("BRIDGE_OLLAMA_MODEL", "");
  vi.stubEnv("CAMPUS_TELEGRAM_MODE", "live");
  vi.stubEnv("TELEGRAM_BOT_TOKEN", "mock");
  vi.stubEnv("TELEGRAM_CHAT_ID_CSE", "mock-cse");
  vi.stubEnv("CAMPUS_EMAIL_MODE", "live");
  vi.stubEnv("CAMPUS_EMAIL_REDIRECT", "demo@example.com");
  vi.stubEnv("CAMPUS_EMAIL_FROM", "BVCITS <notify@example.com>");
  vi.stubEnv("RESEND_API_KEY", "mock");
  vi.stubEnv("CAMPUS_EMAIL_DAILY_LIMIT", "90");
  vi.stubEnv("CAMPUS_PUBLIC_URL", "http://localhost:3011");
  vi.stubGlobal("fetch", vi.fn<typeof fetch>(async url => {
    if (url === telegram) return Response.json({ ok: true });
    if (url === resend) return Response.json({ id: "mock-message" });
    throw new Error("Unexpected network request");
  }));
  vi.mocked(collegeRoster).mockReturnValue(cohort);
  mailStore().exec(`
    DELETE FROM bridge_circular_targets;
    DELETE FROM bridge_mail;
    DELETE FROM bridge_mail_requests;
    DELETE FROM bridge_outbox;
    DELETE FROM bridge_routes;
  `);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.mocked(collegeRoster).mockReset();
});

function directory(accounts: {
  email: string; name?: string; active?: boolean; alerts?: boolean; authDepartment?: string;
}[] = []) {
  const profiles = accounts.map((account, i) => ({
    id: String(i), email: account.email, full_name: account.name, role: "student",
    department: "CSE", is_active: account.active ?? true,
  }));
  const users = accounts.map((account, i) => ({
    id: String(i), email: account.email.toLowerCase(),
    app_metadata: { campus_role: "student", campus_department: account.authDepartment ?? "CSE" },
    user_metadata: { email_alerts: account.alerts ?? true },
  }));
  return {
    auth: { admin: { listUsers: async () => ({ data: { users }, error: null }) } },
    from(table: string) {
      expect(table).toBe("profiles");
      return {
        data: profiles, error: null,
        select() { return this; },
        limit() { return this; },
        in(key: keyof typeof profiles[number], values: unknown[]) {
          this.data = this.data.filter(row => values.includes(row[key]));
          return this;
        },
        eq(key: keyof typeof profiles[number], value: unknown) {
          this.data = this.data.filter(row => row[key] === value);
          return this;
        },
      };
    },
  } as unknown as SupabaseClient;
}

async function approve() {
  const draft = await changeCircular(staff, {
    action: "request", title: "Robotics workshop", details: "Bring your laptop to Lab 2.",
  }, "en");
  const edited = await changeCircular(hod, {
    action: "edit", id: draft.id, version: draft.version, title: draft.title, body: "Room change.\nBring your laptop to Lab 3.",
  }, "en");
  return changeCircular(hod, { action: "approve", id: edited.id, version: edited.version }, "en");
}

function publish({ id, version }: { id: string; version: number }) {
  return changeCircular(admin, { action: "publish", id, version }, "en");
}

async function schedule() {
  const { id, version } = await approve();
  const due = new Date(Date.now() + 120_000);
  await changeCircular(admin, { action: "schedule", id, version, publishAt: due.toISOString() }, "en");
  return { id, due };
}

function messages() {
  return vi.mocked(fetch).mock.calls.filter(([url]) => url === resend).map(([, init]) => ({
    key: new Headers(init?.headers).get("Idempotency-Key"),
    body: JSON.parse(String(init?.body)) as { to: string[]; text: string; html: string; subject: string },
  }));
}

it("sends one private personalized email per college address only after publishing the approved text", async () => {
  const client = directory();
  const approved = await approve();
  expect(await syncRequestedMail(client)).toBe(0);
  expect(await deliverDue()).toBe(0);
  expect(await deliverMail()).toBe(0);
  expect(fetch).not.toHaveBeenCalled();

  await publish(approved);
  expect(await deliverDue()).toBe(1);
  const [, init] = vi.mocked(fetch).mock.calls[0];
  expect(JSON.parse(String(init?.body))).toMatchObject({ chat_id: "mock-cse", text: expect.stringContaining(approved.body) });
  expect(await syncRequestedMail(client)).toBe(5);
  expect(await deliverMail()).toBe(5);
  expect(await syncRequestedMail(client)).toBe(0);
  expect(await deliverDue()).toBe(0);
  expect(await deliverMail()).toBe(0);
  expect(fetch).toHaveBeenCalledTimes(6);

  const sent = messages();
  expect(recentMail().map(row => row.to).sort()).toEqual(
    cohort.map((_, i) => "***0" + (i + 1) + "@bvcits.edu.in")
  );
  expect(new Set(sent.map(item => item.key)).size).toBe(5);
  for (const { email, name } of cohort) {
    const body = sent.find(item => item.body.to.includes(email))!.body;
    expect(body.to).toEqual([email]);
    expect(body).not.toHaveProperty("cc");
    expect(body).not.toHaveProperty("bcc");
    expect(body.subject).toContain(approved.title);
    const greeting = "Hi " + (name || email.split("@")[0].toUpperCase()) + ",";
    expect(body.text).toContain(greeting);
    expect(body.html).toContain(greeting);
    expect(body.text).toContain(approved.body);
    expect(body.text + body.html).not.toMatch(/localhost|127\.0\.0\.1|demo@example\.com|Lab 2/i);
  }
});

it("merges duplicate profile and roster addresses and honors opt-outs, deactivation and department restrictions", async () => {
  vi.mocked(collegeRoster).mockReturnValue([...cohort.slice(0, 4), { ...cohort[4], department: "ECE" }]);
  const client = directory([
    { email: cohort[0].email.toUpperCase(), name: "Profile Name" },
    { email: cohort[1].email, alerts: false },
    { email: cohort[2].email, active: false },
    { email: cohort[3].email, authDepartment: "ECE" },
  ]);
  await publish(await approve());
  expect(await syncRequestedMail(client)).toBe(1);
  expect(await deliverMail()).toBe(1);
  expect(messages().map(item => item.body.to)).toEqual([[cohort[0].email]]);
  expect(messages()[0].body.text).toContain("Hi Profile Name,");
});

it("retries a temporary mail failure with the same key without reposting to Telegram", async () => {
  vi.mocked(collegeRoster).mockReturnValue([cohort[0]]);
  await publish(await approve());
  expect(await deliverDue()).toBe(1);
  expect(await syncRequestedMail(directory())).toBe(1);
  vi.mocked(fetch).mockResolvedValueOnce(Response.json({ name: "internal_server_error" }, { status: 500 }));
  const now = new Date();
  expect(await deliverMail(now)).toBe(0);
  expect(await deliverMail(now)).toBe(0);
  expect(await deliverMail(new Date(now.getTime() + 60_000))).toBe(1);
  expect(await deliverDue()).toBe(0);
  const attempts = messages();
  expect(attempts).toHaveLength(2);
  expect(attempts[0].key).toBeTruthy();
  expect(attempts[1]).toEqual(attempts[0]);
  expect(fetch).toHaveBeenCalledTimes(3);
});

it("excludes later additions to the roster and rechecks removed recipients before sending", async () => {
  vi.mocked(collegeRoster).mockReturnValue(cohort.slice(0, 2));
  await publish(await approve());
  vi.mocked(collegeRoster).mockReturnValue(cohort.slice(0, 3));
  expect(await syncRequestedMail(directory())).toBe(2);
  vi.mocked(collegeRoster).mockReturnValue([cohort[0], cohort[2]]);
  expect(await deliverMail()).toBe(1);
  expect(messages().map(item => item.body.to)).toEqual([[cohort[0].email]]);
});

it("sends a scheduled circular to Telegram and college inboxes once, on the first due tick", async () => {
  const client = directory();
  const { due } = await schedule();
  const idle = { published: 0, delivered: 0, queuedMail: 0, mailed: 0 };
  expect(await runQueue(new Date(due.getTime() - 1), client)).toEqual(idle);
  expect(fetch).not.toHaveBeenCalled();
  expect(await runQueue(due, client)).toEqual({ published: 1, delivered: 1, queuedMail: 5, mailed: 5 });
  expect(await runQueue(new Date(due.getTime() + 1), client)).toEqual(idle);
  expect(vi.mocked(fetch).mock.calls.filter(([url]) => url === telegram)).toHaveLength(1);
  expect(messages().flatMap(item => item.body.to).sort()).toEqual(cohort.map(person => person.email));
});

it("creates no direct email targets if Telegram switches to sandbox before scheduled publication", async () => {
  const { id, due } = await schedule();
  vi.stubEnv("CAMPUS_TELEGRAM_MODE", "sandbox");
  const result = await runQueue(due, directory());
  expect(result.published).toBe(1);
  expect(mailStore().prepare("SELECT 1 FROM bridge_circular_targets WHERE source_id=?").get(id)).toBeUndefined();
  expect(result).toMatchObject({ queuedMail: 0, mailed: 0 });
  expect(fetch).not.toHaveBeenCalled();
});

it.each(["CAMPUS_TELEGRAM_MODE", "CAMPUS_EMAIL_MODE"])(
  "does not email the roster for a publication made with %s in sandbox mode",
  async mode => {
    vi.stubEnv(mode, "sandbox");
    await publish(await approve());
    vi.stubEnv(mode, "live");
    expect(await syncRequestedMail(directory())).toBe(0);
    expect(await deliverMail()).toBe(0);
    expect(fetch).not.toHaveBeenCalled();
  },
);
