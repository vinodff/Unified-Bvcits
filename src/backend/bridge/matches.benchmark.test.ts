import { expect, test } from "vitest";
import { parsePreferences } from "../opportunities/preferences";
import { rankOpportunities } from "../opportunities/score";
import type { OpportunityKind, OpportunityRecord } from "../../shared/opportunities/types";

// Fixed synthetic benchmark. The last column on each profile is a human
// judgment of which opportunities are in scope for that student's interests.
// IDs and labels never enter the ranker. No live listings or student data.
const catalog: [string, string, OpportunityKind, string[]][] = [
  ["web", "Frontend developer", "internship", ["React", "JavaScript", "CSS"]],
  ["access", "Accessible web challenge", "hackathon", ["HTML", "CSS", "JavaScript"]],
  ["app", "Campus mobile app sprint", "hackathon", ["React", "TypeScript", "Git"]],
  ["stack", "Full stack software intern", "internship", ["Node.js", "JavaScript", "SQL"]],
  ["api", "Backend API engineer", "job", ["Python", "SQL", "Git"]],
  ["cloud", "Cloud deployment workshop", "workshop", ["Linux", "Git", "Docker"]],
  ["data", "Data analyst", "internship", ["SQL", "Excel", "Python"]],
  ["ml", "Machine learning intern", "internship", ["Python", "Pandas", "Statistics"]],
  ["nlp", "NLP chatbot build", "hackathon", ["Python", "NLP", "Machine learning"]],
  ["chart", "Data visualization contest", "competition", ["SQL", "Excel", "Statistics"]],
  ["vision", "Computer vision for robots", "hackathon", ["Python", "OpenCV", "C++"]],
  ["research", "AI research assistant", "fellowship", ["Python", "Machine learning", "Statistics"]],
  ["robot", "Robotics hardware sprint", "hackathon", ["Arduino", "C++", "Sensors"]],
  ["chip", "VLSI verification", "internship", ["Verilog", "Electronics", "C++"]],
  ["sensor", "Embedded firmware", "internship", ["C", "Arduino", "Electronics"]],
  ["iot", "IoT home automation", "workshop", ["IoT", "Arduino", "Python"]],
  ["grid", "Grid load forecasting", "competition", ["Power", "MATLAB", "Python"]],
  ["ev", "Electric vehicle challenge", "hackathon", ["Power", "Electronics", "MATLAB"]],
  ["solar", "Solar energy audit", "internship", ["Electrical", "Excel", "Energy"]],
  ["pv", "Renewable energy systems", "workshop", ["Power", "Energy", "MATLAB"]],
  ["plant", "Plant automation intern", "internship", ["Electrical", "PLC", "Sensors"]],
  ["cad", "Mechanical CAD", "internship", ["AutoCAD", "SolidWorks", "CAD"]],
  ["motor", "Thermal analysis", "internship", ["ANSYS", "MATLAB", "Thermal"]],
  ["frame", "Design engineer", "job", ["SolidWorks", "CAD", "Manufacturing"]],
  ["print", "3D printing workshop", "workshop", ["CAD", "Manufacturing", "AutoCAD"]],
  ["drone", "Drone chassis design", "competition", ["CAD", "ANSYS", "C++"]],
  ["bridge", "Bridge engineering intern", "internship", ["AutoCAD", "Structural", "Surveying"]],
  ["site", "Construction planning", "job", ["AutoCAD", "Excel", "Estimation"]],
  ["land", "Surveying field school", "workshop", ["Surveying", "GIS", "AutoCAD"]],
  ["flood", "Flood map challenge", "hackathon", ["GIS", "Python", "Surveying"]],
  ["plan", "Civil estimation contest", "competition", ["Construction", "Estimation", "Excel"]],
  ["sales", "Marketing intern", "internship", ["Sales", "Marketing", "Excel"]],
  ["brand", "Brand strategy contest", "competition", ["Strategy", "Marketing", "Writing"]],
  ["growth", "Growth business analyst", "job", ["Marketing", "SQL", "Excel"]],
  ["money", "Corporate finance intern", "internship", ["Finance", "Excel", "Accounting"]],
  ["planbiz", "Entrepreneurship pitch", "competition", ["Sales", "Strategy", "Finance"]],
  ["audit", "Accounting bootcamp", "workshop", ["Accounting", "Finance", "Excel"]],
];

const profiles: [string, string[], string[], OpportunityKind[], string][] = [
  ["CSE", ["React.js", "HTML", "CSS", "JavaScript"], ["Web"], ["hackathon", "internship"], "web access app stack api"],
  ["MCA", ["Node.js", "JS", "SQL", "Git"], ["API", "Cloud"], ["job", "internship"], "stack api cloud web app data"],
  ["CSE", ["Python", "Linux", "Git", "SQL"], ["Backend", "Cloud"], ["job", "workshop"], "cloud api stack data ml"],
  ["AI & DS", ["SQL", "Excel", "Pandas", "Statistics"], ["Data"], ["competition", "internship"], "data chart ml growth research"],
  ["CSE (AI & ML)", ["Python", "NLP", "Machine learning"], ["Research", "AI"], ["hackathon", "fellowship"], "ml nlp vision research data"],
  ["AI & DS", ["Python", "OpenCV", "C++", "Statistics"], ["Vision", "Robots"], ["hackathon"], "vision robot research ml nlp iot"],
  ["ECE", ["C", "Arduino", "IoT", "Electronics"], ["Embedded", "IoT"], ["internship"], "sensor iot robot chip ev plant"],
  ["ECE", ["Verilog", "Electronics", "C++"], ["VLSI", "Hardware"], ["internship", "hackathon"], "chip robot sensor ev vision"],
  ["EEE", ["Electrical", "PLC", "Sensors", "Arduino"], ["Automation"], ["internship"], "plant sensor iot robot solar ev"],
  ["EEE", ["Power", "MATLAB", "Energy"], ["Solar", "Grid"], ["workshop", "competition"], "solar grid pv ev plant"],
  ["EEE", ["Python", "MATLAB", "Power", "Electronics"], ["Vehicle"], ["hackathon"], "ev grid pv solar robot sensor"],
  ["Mechanical", ["CAD", "SolidWorks", "AutoCAD"], ["Design"], ["internship", "job"], "cad print frame drone motor"],
  ["Mechanical", ["ANSYS", "MATLAB", "CAD"], ["Thermal", "Drone"], ["competition"], "motor drone frame cad print ev"],
  ["Civil", ["Structural", "Estimation", "Excel", "AutoCAD"], ["Construction"], ["internship", "job"], "site plan bridge land cad"],
  ["Civil", ["Surveying", "AutoCAD", "GIS", "Python"], ["Surveying", "Map"], ["workshop", "hackathon"], "land flood bridge site plan"],
  ["MBA", ["Sales", "Excel", "Marketing"], ["Strategy"], ["internship", "competition"], "sales brand growth planbiz money"],
  ["MBA", ["Finance", "Excel", "Accounting"], ["Accounting"], ["internship", "workshop"], "money audit planbiz growth data"],
  ["MBA", ["Strategy", "SQL", "Excel", "Marketing"], ["Business analyst"], ["job"], "growth sales brand data chart planbiz"],
  ["MCA", ["TypeScript", "JavaScript", "Git", "React"], ["Mobile", "Software"], ["hackathon"], "web app stack api access"],
  ["CSE", ["Python", "Arduino", "C++", "IoT"], ["Robotics", "Hardware"], ["hackathon", "workshop"], "vision iot robot sensor chip drone"],
];

test("mean precision@5 is at least 0.6 on 20 hand-labeled synthetic student profiles", () => {
  const now = new Date("2026-12-01T12:00:00Z");
  const listings: OpportunityRecord[] = catalog.map(([id, title, kind, skills]) => ({
    id, title, kind, skills, organization: "Example", applyUrl: "https://example.org/" + id,
    status: "verified", sourceTier: "official", deadline: null, signals: [],
    lastCheckedAt: null, discoveredAt: now.toISOString(), corroborations: 1,
  }));
  const ids = new Set(listings.map(row => row.id));
  expect(ids.size).toBe(catalog.length);
  expect(profiles.length).toBe(20);
  const hits = profiles.map(([department, skills, interests, preferredKinds, labels]) => {
    const relevant = new Set(labels.split(" "));
    expect([...relevant].every(id => ids.has(id))).toBe(true);
    expect(relevant.size).toBeGreaterThanOrEqual(5);
    const preferences = parsePreferences({ skills, interests, preferredKinds });
    const top = rankOpportunities(listings, { department, preferences }, now, "fit").slice(0, 5);
    return top.filter(row => relevant.has(row.opportunity.id)).length;
  });
  const precision = hits.reduce((sum, n) => sum + n, 0) / (5 * profiles.length);
  console.log(`Precision@5 = ${precision.toFixed(2)} on ${profiles.length} profiles and ${listings.length} listings. Hits per profile: ${hits.join(", ")}`);
  expect(precision).toBeGreaterThanOrEqual(0.6);
});
