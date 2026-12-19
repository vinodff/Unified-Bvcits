import { OPPORTUNITY_KINDS, WORK_MODES } from "../../shared/opportunities/types";

export interface OpportunityPreferences {
  skills: string[];
  interests: string[];
  preferredRoles: string[];
  preferredLocations: string[];
  workModes: string[];
  preferredKinds: string[];
}

export const TOPIC_FIELDS = [
  { key: "skills", label: "Skills", limit: 15, hint: "Python, SQL, AutoCAD" },
  { key: "interests", label: "Interests", limit: 8, hint: "Machine learning, Robotics" },
  { key: "preferredRoles", label: "Preferred roles", limit: 5, hint: "Software engineer, Data analyst" },
  { key: "preferredLocations", label: "Preferred locations", limit: 5, hint: "Hyderabad, Bengaluru" },
] as const;

// User-editable Supabase metadata is never an authorization input. Only keep
// short lists of strings since these values travel in the session cookie.
export function parsePreferences(raw: unknown): OpportunityPreferences {
  const data = raw && typeof raw === "object" ? raw as Record<string, unknown> : {};
  const preferences: OpportunityPreferences = {
    skills: [], interests: [], preferredRoles: [], preferredLocations: [],
    workModes: [], preferredKinds: [],
  };
  for (const { key, limit } of TOPIC_FIELDS) {
    const list = data[key];
    if (!Array.isArray(list)) continue;
    const seen = new Set<string>();
    for (const item of list) {
      if (typeof item !== "string") continue;
      const value = item.trim().replace(/\s+/g, " ");
      if (!value || value.length > 48 || /[,\u0000-\u001f]/.test(value)) continue;
      if (seen.has(value.toLowerCase())) continue;
      seen.add(value.toLowerCase());
      preferences[key].push(value);
      if (preferences[key].length === limit) break;
    }
  }
  const { workModes, preferredKinds } = data;
  preferences.workModes = WORK_MODES.filter(mode => Array.isArray(workModes) && workModes.includes(mode));
  preferences.preferredKinds = OPPORTUNITY_KINDS.filter(kind => Array.isArray(preferredKinds) && preferredKinds.includes(kind));
  return preferences;
}

export function preferencesFromForm(form: FormData): OpportunityPreferences {
  const values: Record<string, unknown> = {
    workModes: form.getAll("workModes"),
    preferredKinds: form.getAll("preferredKinds"),
  };
  for (const { key, limit, label } of TOPIC_FIELDS) {
    const entries = String(form.get(key) ?? "").split(",").map(item => item.trim()).filter(Boolean);
    if (entries.some(item => item.length > 48 || /[\u0000-\u001f]/.test(item))) {
      throw new Error(`Keep each entry in ${label.toLowerCase()} to 48 characters or fewer.`);
    }
    if (new Set(entries.map(item => item.toLowerCase())).size > limit) {
      throw new Error(`Add up to ${limit} entries for ${label.toLowerCase()}.`);
    }
    values[key] = entries;
  }
  const preferences = parsePreferences(values);
  if (new TextEncoder().encode(JSON.stringify(preferences)).length > 1400) {
    throw new Error("Please shorten your lists to focus on your top preferences.");
  }
  return preferences;
}
