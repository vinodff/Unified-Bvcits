import { beforeEach, describe, expect, it, vi } from "vitest";
import { bridgeDb } from "@/backend/bridge/db";
import { GET, POST } from "@/app/api/bridge/access/route";
import { updateUserRole, setUserActive } from "../users/actions";
import { changeAccount } from "./accounts";

const client = vi.hoisted(() => ({
  session: vi.fn(),
  read: vi.fn(),
  update: vi.fn(),
  from: vi.fn(),
  rpc: vi.fn(),
  profile: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/backend/auth/server", () => ({
  getSessionUser: client.session,
  getServiceClient: () => ({
    auth: { admin: { getUserById: client.read, updateUserById: client.update } },
    from: client.from, rpc: client.rpc,
  }),
}));

const id = "f7716914-63c0-4a25-bc11-2b56ba59a8a8";
const user = { id: "admin", role: "admin", fullName: "Operator", isActive: true };
const grant = { id, role: "faculty", department: "CSE", assignment: "hod" };
const url = "http://localhost/api/bridge/access";
const post = (input: Record<string, unknown>) => POST(new Request(url, {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input),
}));
const actions = () => bridgeDb().prepare(
  "SELECT action FROM bridge_audit WHERE target=? ORDER BY id DESC"
).all(id).map(row => row.action);

beforeEach(() => {
  vi.clearAllMocks();
  client.session.mockResolvedValue(user);
  client.profile.mockResolvedValue({ data: { role: "faculty", is_active: true } });
  client.from.mockReturnValue({
    select() { return this; }, eq() { return this; }, update() { return this; }, maybeSingle: client.profile,
  });
  client.update.mockResolvedValue({ error: null });
  client.rpc.mockResolvedValue({ error: null });
});

describe("campus access", () => {
  it("checks admin rights before touching the service client", async () => {
    client.session.mockResolvedValue({ ...user, role: "faculty" });
    expect((await post(grant)).status).toBe(403);
    expect((await GET(new Request(url + "?id=" + id))).status).toBe(403);
    expect(client.from).not.toHaveBeenCalled();
    expect(client.update).not.toHaveBeenCalled();
  });

  it("rejects invalid departments, stale roles, inactive accounts and student HOD grants", async () => {
    expect((await post({ ...grant, department: "Not a department" })).status).toBe(400);
    expect((await post({ ...grant, assignment: "admin" })).status).toBe(400);
    client.profile.mockResolvedValue({ data: { role: "faculty", is_active: false } });
    expect((await post(grant)).status).toBe(409);
    client.profile.mockResolvedValue({ data: { role: "student", is_active: true } });
    expect((await post(grant)).status).toBe(409);
    expect((await post({ ...grant, role: "student" })).status).toBe(400);
    expect(client.update).not.toHaveBeenCalled();
    expect((await post({ ...grant, role: "student", assignment: null })).status).toBe(200);
    expect(client.update).toHaveBeenCalledWith(id, { app_metadata: { campus_department: "CSE", campus_role: null } });
  });

  it("uses protected assignments and limits the read response", async () => {
    expect((await post(grant)).status).toBe(200);
    expect(client.update).toHaveBeenCalledWith(id, { app_metadata: { campus_department: "CSE", campus_role: "hod" } });
    client.read.mockResolvedValue({ data: { user: {
      app_metadata: { campus_department: "CSE", campus_role: "hod", private: true },
      user_metadata: { campus_department: "ECE" },
    } } });
    const result = await GET(new Request(url + "?id=" + id));
    expect(await result.json()).toEqual({ department: "CSE", assignment: "hod", role: "faculty" });
    expect(actions()[0]).toBe("access.assigned");
    expect((await post({ ...grant, department: null, assignment: null })).status).toBe(200);
    expect(actions()[0]).toBe("access.revoked");
  });

  it("serializes assignments and clears old HOD grants on role change", async () => {
    await changeAccount(id, async () => {
      expect((await post(grant)).status).toBe(409);
    });
    const form = new FormData();
    form.set("userId", id);
    form.set("role", "student");
    const initial = { error: null, message: null };
    client.update.mockResolvedValueOnce({ error: {} });
    expect((await updateUserRole(initial, form)).error).toBeTruthy();
    expect(client.rpc).not.toHaveBeenCalled();
    expect((await updateUserRole(initial, form)).error).toBeNull();
    expect(client.update).toHaveBeenCalledWith(id, { app_metadata: { campus_role: null, campus_department: null } });
    expect(actions().slice(0, 2)).toEqual(["account.role", "access.reset"]);
    form.set("isActive", "false");
    expect((await setUserActive(initial, form)).error).toBeNull();
    expect(actions()[0]).toBe("account.deactivated");
    expect(() => bridgeDb().prepare("DELETE FROM bridge_audit WHERE target=?").run(id)).toThrow();
  });
});
