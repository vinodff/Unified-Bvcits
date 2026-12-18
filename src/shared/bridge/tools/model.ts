import { analyzeGap } from "@/shared/resume/gap";
import { parsePastedResume } from "@/shared/resume/parse-paste";
import { extractRequirements } from "@/shared/resume/requirements";
import { scoreResume } from "@/shared/resume/scoring";
import type { Agent, Lang } from "@/shared/bridge/catalog";

export type Tool = Exclude<Agent, "assistant" | "circulars">;
export type Language = Lang;

export const profiles = [
  { name: "Ananya", department: "CSE", skills: "React, TypeScript, JavaScript, CSS" },
  { name: "Kiran", department: "ECE", skills: "IoT, C, Embedded systems, Verilog" },
  { name: "Sana", department: "AI & DS", skills: "Python, SQL, Statistics, Pandas" },
  { name: "Arjun", department: "MBA", skills: "Marketing, Communication, Excel, Finance" },
];

export const exams = ["TCS NQT", "Wipro NLTH", "Infosys SP & InfyTQ", "Accenture", "Cognizant", "Capgemini"];

export const examples: Record<Tool, string> = {
  opportunities: profiles[0].skills,
  exams: exams[0],
  resume: "Frontend developer intern. Build accessible dashboards with React, TypeScript, CSS, Git and REST API integration.",
  blog: "How to prepare for your first campus placement interview",
  marketing: 'A workshop called "Build your first robot" held at the Innovation Lab on 15-01-2027.',
};

export const sampleResume = `ANANYA RAO
ananya@example.com
Education
B.Tech in Computer Science, 2024–2028
Skills
React, JavaScript, CSS, Git
Projects
Campus notice board
- Built a dashboard for student events with React and CSS.
- Worked on filters for departments.`;

export const sampleResumes = [
  sampleResume,
  `KIRAN
kiran@example.com
Education
B.Tech in Electronics and Communication, 2024–2028
Skills
IoT, C, Embedded systems, Verilog
Projects
Smart irrigation monitor
- Built a sensor board to track water use.
- Connected the board to a dashboard using C.`,
  `SANA
sana@example.com
Education
B.Tech in AI and Data Science, 2024–2028
Skills
Python, SQL, Statistics, Pandas
Projects
Library trends
- Analysed borrowing data in Python.
- Built a report on reading trends by department.`,
  `ARJUN
arjun@example.com
Education
MBA, 2025–2027
Skills
Marketing, Communication, Excel, Finance
Projects
Campus book fair
- Managed a marketing campaign for the college book club.
- Tracked expenses in Excel.`,
];

// Keep pasted résumé text in the browser, using only deterministic modules.
export function reviewResume(text: string, job: string) {
  const sections = parsePastedResume(text);
  // The skill dictionary expects whitespace at token boundaries.
  const requirements = extractRequirements({
    kind: "text",
    jdText: job.replace(/[,;:()\/•]|\.(?=\s|$)/g, " "),
  });
  const score = scoreResume(sections, requirements, job);
  const gap = analyzeGap(sections, requirements);
  return {
    ...score,
    ...gap,
    hasEmail: Boolean(sections.contact.email),
    hasSummary: sections.summary.length >= 40,
    hasEducation: sections.education.length > 0,
    project: sections.projects[0]?.name || sections.experience[0]?.role,
  };
}

export interface Match {
  id: string;
  title: string;
  job: string;
  source: string;
  deadline: string;
  points: number;
  skills: string[];
  department: string | null;
}

/** A local calendar file with one optional alert. No mail or scheduling API. */
export function reminder(match: Match, now: Date): string {
  const timestamp = now.toISOString().replace(/[-:]/g, "").slice(0, 15);
  const day = match.deadline.replaceAll("-", "");
  // The sample application window closes at 6 pm IST.
  return [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Campus Bridge//Sample reminders//EN",
    "BEGIN:VEVENT", `UID:${match.id}-${day}@campus.example`, `DTSTAMP:${timestamp}Z`,
    `DTSTART:${day}T123000Z`, `SUMMARY:Sample deadline - ${match.title}`,
    "BEGIN:VALARM", "TRIGGER:-P3D", "ACTION:DISPLAY",
    "DESCRIPTION:Sample application closes in three days", "END:VALARM",
    "END:VEVENT", "END:VCALENDAR", "",
  ].join("\r\n");
}
