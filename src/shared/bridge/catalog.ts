import { can, type UserRole } from "@/shared/auth/roles";

export const agents = ["circulars", "opportunities", "assistant", "resume", "exams", "marketing", "blog"] as const;
export type Agent = (typeof agents)[number];
export type Lang = "en" | "te" | "hi";
export const isAgent = (value: unknown): value is Agent => agents.some(agent => agent === value);

export interface CustomAgent {
  id: string;
  agent: Agent;
  name: string;
  preset: string;
}

export const limits = {name: 50, preset: 400};

export function readCustomAgents(raw: string | null): CustomAgent[] {
  if (!raw) return [];
  const values: unknown = JSON.parse(raw);
  if (!Array.isArray(values)) throw new Error("Invalid agent list");
  return values.filter((v): v is CustomAgent => v !== null && typeof v === "object"
    && typeof v.id === "string" && isAgent(v.agent)
    && typeof v.name === "string" && v.name.trim() && v.name.length <= limits.name
    && typeof v.preset === "string" && v.preset.trim() && v.preset.length <= limits.preset);
}

/** Deep links are only hints. The destination still enforces its own access rules. */
export function workspace(agent: Agent, role: UserRole | null, serviceEnabled: boolean): string | undefined {
  if (!role) return;
  switch (agent) {
    case "opportunities": return serviceEnabled && can(role, "opportunities.moderate") ? "/dashboard/opportunities/agent" : "/dashboard/opportunities";
    case "resume": return role === "student" ? "/dashboard/resume" : undefined;
    case "exams":
      if (!serviceEnabled) return;
      return can(role, "exams.create") ? "/placement-portal/admin" : can(role, "exams.review") ? "/placement-portal/review" : "/placement-portal/exams";
    case "marketing":
    case "blog": return can(role, "marketing.studio") ? "/admin/marketing-studio?section=" + (agent === "blog" ? "blog" : "create") : undefined;
    case "assistant": return serviceEnabled && can(role, "assistant.insights") ? "/dashboard/insights" : undefined;
  }
}
