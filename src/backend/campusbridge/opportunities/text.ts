// Text processing for opportunity matching: tokenisation, a light stemmer and
// a concept map that bridges vocabulary gaps ("React" and "frontend" and
// "websites" all mean the web concept). Plain data — inspectable, testable,
// and cheap enough to run on every request.

const STOPWORDS = new Set(
  "a an and are as at be by for from has have i in is it its of on or our that the this to was will with you your we they their them can not no do does into about over more most all any each other some such than then there these those via per who whom which what when where why how also using use used build building work working want like interested interest learn learning get good new open students student team teams based".split(
    " ",
  ),
);

const KEEP_SHORT = new Set(["ai", "ml", "ui", "ux", "go", "c", "r", "3d", "ev", "hr", "qa"]);

function canonical(text: string): string {
  return ` ${text.toLowerCase()} `
    .replace(/c\+\+/g, " cplusplus ")
    .replace(/c#/g, " csharp ")
    .replace(/\.net\b/g, " dotnet ")
    .replace(/node\.?js/g, " nodejs ")
    .replace(/next\.?js/g, " nextjs ")
    .replace(/react\.?js/g, " react ")
    .replace(/vue\.?js/g, " vue ")
    .replace(/[^a-z0-9]+/g, " ");
}

export function stem(word: string): string {
  if (word.length <= 4) return word;
  if (word.endsWith("ies")) return `${word.slice(0, -3)}y`;
  if (word.endsWith("ing") && word.length > 6) return word.slice(0, -3);
  if (word.endsWith("ers") && word.length > 5) return word.slice(0, -1);
  if (word.endsWith("s") && !/(ss|us|is|js|os)$/.test(word)) return word.slice(0, -1);
  return word;
}

export function tokenize(text: string): string[] {
  return canonical(text)
    .split(" ")
    .filter((w) => w && (w.length > 2 || KEEP_SHORT.has(w)) && !STOPWORDS.has(w))
    .map(stem);
}

/** Concept → phrases that signal it. Multi-word phrases are matched on word boundaries. */
export const CONCEPTS: Record<string, string[]> = {
  web: ["web", "website", "websites", "web development", "frontend", "front end", "backend", "back end", "full stack", "fullstack", "react", "angular", "vue", "html", "css", "javascript", "typescript", "nodejs", "nextjs", "django", "flask", "express", "mern", "rest api", "web app", "web apps", "php"],
  mobile: ["android", "ios", "flutter", "kotlin", "swift", "react native", "mobile app", "mobile apps", "app development"],
  ml: ["machine learning", "ml", "deep learning", "ai", "artificial intelligence", "neural network", "tensorflow", "pytorch", "nlp", "computer vision", "llm", "generative ai", "genai", "scikit learn", "model training"],
  data: ["data analysis", "data analyst", "data analytics", "analytics", "sql", "excel", "power bi", "tableau", "pandas", "statistics", "visualization", "visualisation", "dashboard", "dashboards", "data science", "business intelligence"],
  cp: ["competitive programming", "dsa", "data structures", "algorithms", "algorithmic", "coding contest", "programming contest", "codechef", "leetcode", "codeforces", "cplusplus", "problem solving", "icpc"],
  security: ["cybersecurity", "cyber security", "security", "ctf", "capture the flag", "ethical hacking", "penetration testing", "network security", "cryptography", "malware", "vulnerability"],
  cloud: ["cloud", "aws", "azure", "gcp", "devops", "docker", "kubernetes", "linux", "ci cd", "networking"],
  embedded: ["embedded", "embedded systems", "iot", "internet of things", "arduino", "raspberry pi", "microcontroller", "firmware", "vlsi", "verilog", "fpga", "pcb", "electronics", "robotics", "robot", "robots", "sensor", "sensors", "signal processing"],
  power: ["electrical", "power systems", "power", "renewable", "solar", "ev", "electric vehicle", "battery", "smart grid", "grid", "simulink", "plc", "scada", "energy"],
  mech: ["mechanical", "cad", "solidworks", "ansys", "manufacturing", "automobile", "automotive", "3d printing", "cfd", "thermal", "vehicle", "machine design"],
  civil: ["civil", "structural", "construction", "surveying", "staad", "revit", "autocad", "smart city", "building", "buildings", "concrete", "transportation planning", "sustainability"],
  business: ["marketing", "finance", "business", "case study", "management", "consulting", "product management", "sales", "hr", "human resources", "strategy", "entrepreneurship", "startup", "quiz"],
  design: ["ui", "ux", "figma", "graphic design", "user experience", "user interface", "prototyping"],
};

/** Branch → concepts a student of that branch is likely to care about (a weak prior). */
export const BRANCH_CONCEPTS: Record<string, string[]> = {
  CSE: ["web", "cp", "cloud"],
  AIML: ["ml", "data"],
  AIDS: ["data", "ml"],
  ECE: ["embedded"],
  EEE: ["power", "embedded"],
  MECH: ["mech"],
  CIVIL: ["civil"],
  MBA: ["business"],
  MCA: ["web", "cloud"],
};

const compiled: [string, RegExp][] = Object.entries(CONCEPTS).flatMap(([concept, phrases]) =>
  phrases.map((p) => [concept, new RegExp(` ${canonical(p).trim().replace(/\s+/g, " ")} `)] as [string, RegExp]),
);

/** Concept → number of distinct signalling phrases found. */
export function conceptsIn(text: string): Map<string, number> {
  const hay = canonical(text).replace(/\s+/g, " ");
  const found = new Map<string, number>();
  for (const [concept, re] of compiled) {
    if (re.test(hay)) found.set(concept, (found.get(concept) ?? 0) + 1);
  }
  return found;
}

export const CONCEPT_LABELS: Record<string, string> = {
  web: "web development",
  mobile: "mobile apps",
  ml: "AI / machine learning",
  data: "data analytics",
  cp: "competitive programming",
  security: "cybersecurity",
  cloud: "cloud & DevOps",
  embedded: "embedded / IoT / robotics",
  power: "electrical & energy",
  mech: "mechanical design",
  civil: "civil & construction",
  business: "business & management",
  design: "UI/UX design",
};
