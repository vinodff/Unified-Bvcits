import { rankOpportunities } from "@/backend/opportunities/score";
import type { OpportunityRecord } from "@/shared/opportunities/types";
import { extractSkillsFromText, normalizeSkill, splitSkillList } from "@/shared/resume/skills";
import type { Match } from "@/shared/bridge/tools/model";

type Listing = [id: string, title: string, skills: string[], daysLeft: number];

// All three feeds are synthetic fixtures. Their labels identify the source
// templates only. These rows never enter the database or link to live jobs.
const feeds: Record<string, Listing[]> = {
  Unstop: [
    ["dashboard", "Frontend dashboard hackathon", ["React", "JavaScript", "CSS"], 7],
    ["forecast", "Demand forecasting challenge", ["Python", "Statistics", "Machine learning"], 8],
    ["sensor", "Smart sensor hackathon", ["IoT", "C", "Embedded systems"], 12],
    ["brand", "Brand strategy challenge", ["Marketing", "Communication", "Sales"], 9],
    ["vision", "Computer vision sprint", ["Python", "Machine learning", "Computer vision"], 14],
    ["chip", "VLSI design challenge", ["Verilog", "VLSI", "Electronics"], 10],
  ],
  Internshala: [
    ["ui", "Web developer internship", ["React", "TypeScript", "CSS"], 5],
    ["api", "Full stack internship", ["JavaScript", "React", "SQL"], 9],
    ["insights", "Data analyst internship", ["SQL", "Python", "Pandas"], 6],
    ["boards", "Hardware internship", ["PCB design", "Electronics", "C"], 6],
    ["social", "Marketing internship", ["Marketing", "Communication", "Excel"], 5],
    ["accounts", "Finance internship", ["Excel", "Finance", "Business analysis"], 12],
    ["firmware", "Firmware internship", ["C", "Embedded systems", "IoT"], 8],
  ],
  "Campus sheet": [
    ["sprint", "Accessible web sprint", ["HTML", "CSS", "JavaScript"], 8],
    ["charts", "Frontend charts workshop", ["React", "TypeScript", "Git"], 6],
    ["lab", "Data science workshop", ["Statistics", "Python", "Pandas"], 8],
    ["sql", "Database analytics sprint", ["SQL", "Excel", "Statistics"], 10],
    ["robot", "Robotics sprint", ["Embedded systems", "IoT", "Electronics"], 5],
    ["pitch", "Start-up pitch contest", ["Marketing", "Finance", "Public speaking"], 9],
    ["market", "Market research sprint", ["Business analysis", "Excel", "Communication"], 8],
  ],
};

export function sampleMatches(department: string, skills: string, now: Date): Match[] {
  const known = new Set([...splitSkillList(skills), ...extractSkillsFromText(skills.replace(/[,;]/g, " "))]);
  const listings = Object.entries(feeds).flatMap(([source, rows]) =>
    rows.map<OpportunityRecord>(([id, title, skills, days]) => ({
      id, title, skills, organization: source,
      kind: source === "Internshala" ? "internship" : title.includes("workshop") ? "workshop" : "competition",
      applyUrl: `https://sample.invalid/${id}`,
      deadline: new Date(now.getTime() + days * 86_400_000).toISOString().slice(0, 10),
      discoveredAt: now.toISOString(),
      status: "pending", sourceTier: "unknown", signals: [], corroborations: 0, lastCheckedAt: null,
    })),
  );

  // Use the production ranking for department, freshness, type and urgency.
  // Add explicit skill overlap because users can edit individual skills here.
  return rankOpportunities(listings, { department }, now).map(({ opportunity: row, score }) => {
    const matched = row.skills.filter((skill) => known.has(normalizeSkill(skill)));
    return {
      id: row.id,
      title: row.title,
      job: `${row.title}. Skills: ${row.skills.join(", ")}.`,
      deadline: row.deadline!,
      source: row.organization,
      department: score.breakdown.profile ? department : null,
      skills: matched,
      points: Math.round(score.total * 0.5 + 50 * matched.length / row.skills.length),
    };
  }).sort((a, b) => b.points - a.points || a.deadline.localeCompare(b.deadline)).slice(0, 5);
}
