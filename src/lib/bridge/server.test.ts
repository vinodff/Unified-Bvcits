import { beforeEach, expect, it, vi } from "vitest";
import { bridgeApi, readJson } from "./server";
import { bridgeActor } from "./permissions";
import { bridgeCards } from "./cards";
import { bridgeDb } from "./db";
import { getSessionUser, type SessionUser } from "../auth/server";

vi.mock("server-only",()=>({}));
vi.mock("../auth/server",()=>({getSessionUser:vi.fn()}));
vi.mock("next/headers",()=>({cookies:vi.fn()}));

const student = { id:"student-id",role:"student",fullName:"Student",isActive:true,department:"CSE" } as SessionUser;
const req = (body="{}",origin="http://localhost:3011")=>new Request("http://localhost:3011/api/bridge/test",{
  method:"POST",headers:{"content-type":"application/json",host:"localhost:3011",origin},body
});

beforeEach(()=>{
  bridgeDb().exec("DELETE FROM bridge_limits");
  vi.mocked(getSessionUser).mockResolvedValue(student);
});
it("uses the admin-controlled assignment for HOD privileges and department scope",()=>{
  const staff: SessionUser = {...student,role:"faculty",campusAssignment:"hod"};
  expect(bridgeActor(staff)).toMatchObject({role:"staff",department:null});
  expect(bridgeActor({...staff,campusDepartment:"ECE"})).toMatchObject({role:"hod",department:"ECE"});
  expect(bridgeActor({...student,campusAssignment:"hod"})).toMatchObject({role:"student"});
  expect(bridgeActor({...staff,isActive:false})).toBeNull();
  expect(bridgeActor({...student,role:"parent"})).toBeNull();
});
it("filters dashboard features for each role and language",()=>{
  const rules = {student:"alerts",staff:"circulars/request",hod:"circulars/review",admin:"circulars/schedule"} as const;
  for (const lang of ["en","te","hi"] as const) {
    for (const role of Object.keys(rules) as (keyof typeof rules)[]) {
      const pages = bridgeCards(role,lang).map(c=>c.page);
      expect(pages.filter(p=>Object.values<string>(rules).includes(p))).toEqual([rules[role]]);
      expect(pages.includes("audit")).toBe(role==="admin");
      expect(pages).toEqual(expect.arrayContaining(["circulars","matches","ask"]));
      expect(new Set(pages).size).toEqual(pages.length);
    }
  }
});
it("prevents unauthenticated, cross-origin, and unauthorized calls before mutation",async()=>{
  const handler = vi.fn();
  vi.mocked(getSessionUser).mockResolvedValueOnce(null);
  expect((await bridgeApi(req(),null,handler)).status).toBe(401);
  expect((await bridgeApi(req("{}","null"),null,handler)).status).toBe(403);
  expect((await bridgeApi(req("{}","https://other.invalid"),null,handler)).status).toBe(403);
  expect((await bridgeApi(req(),["admin"],handler)).status).toBe(403);
  expect(handler).not.toHaveBeenCalled();
  const db = bridgeDb();
  expect(db.prepare("SELECT actor_id FROM bridge_audit WHERE action='access.denied'").get()?.actor_id).toBe(student.id);
  expect(()=>db.exec("DELETE FROM bridge_audit")).toThrow();
});
it("returns 429 on the 21st request and does not invoke the handler",async()=>{
  const handler = vi.fn(()=>({ok:true}));
  for (let i=0;i<20;i++) expect((await bridgeApi(req(),["student"],handler)).status).toBe(200);
  expect((await bridgeApi(req(),["student"],handler)).status).toBe(429);
  expect(handler).toHaveBeenCalledTimes(20);
});
it("limits streamed inputs and never echoes internal errors",async()=>{
  for (const body of ["null","[]","{"]) await expect(readJson(req(body))).rejects.toMatchObject({status:400});
  await expect(readJson(req("abc"),2)).rejects.toMatchObject({status:413});
  const response = await bridgeApi(req(),null,()=>{throw new Error("private");});
  expect(response.status).toBe(500);
  expect(await response.text()).not.toContain("private");
});
