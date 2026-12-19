// Bilingual campus assistant (R3): retrieve → answer from the passage → cite → or hand off.
//
//   question (en / te / hi)
//     → English retrieval terms (Telugu/Hindi words mapped through glossary.ts)
//     → BM25 over campus passages (+ boost for a department named in the question)
//     → confident?  yes → the passage itself, in the asker's language, with citations
//                   no  → hand over to the right office with its contact details
//
// The answer is the passage text — extractive, not generated — so it cannot invent
// a fee or a name. An optional model pass only re-phrases, and is discarded if it
// drops or changes any number from the passage.

import type { Db } from "../db";
import { generate, llmConfigured } from "../llm";
import { stem } from "../opportunities/text";
import { circularPassage, knowledgeBasePassages, markdownPassages, type Passage } from "./corpus";
import { detectLanguage, indicContentWords, translateWord, type QueryLang } from "./glossary";
import { routeToOffice, type Office } from "./offices";
import { directoryAnswer, isPrivateCampusQuestion } from "@/shared/bridge/directory-answer";

export interface Citation {
  n: number;
  title: string;
  section: string;
  origin: string;
  href: string | null;
  docId?: string;
}

export interface AssistantAnswer {
  question: string;
  lang: QueryLang;
  answer: string;
  /** Plain text for text-to-speech: no URLs, no markdown. */
  spoken: string;
  citations: Citation[];
  confidence: number;
  handoff: null | {
    office: Office["id"];
    officeName: string;
    phone: string;
    phoneHref: string;
    email: string;
    hours: string;
    viaReception: boolean;
  };
  mode: "extractive" | "llm-polished" | "handoff";
  latencyMs: number;
}

// --- index ---------------------------------------------------------------------

const STOP = new Set(
  "a an the is are was were be of to in on at for and or what whats who whom which how much many does do did can i my me you your it its this that there from with about tell please give college bvcits get".split(" "),
);

export function terms(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/b\.?\s?tech/g, "btech")
    .replace(/₹/g, " ")
    .replace(/(\d),(\d)/g, "$1$2")
    .split(/[^a-z0-9]+/)
    .filter((w) => w && !STOP.has(w) && (w.length > 1 || /\d/.test(w)))
    .map(stem);
}

interface IndexedPassage {
  p: Passage;
  tf: Map<string, number>;
  len: number;
}

interface Index {
  passages: IndexedPassage[];
  df: Map<string, number>;
  avgLen: number;
  key: string;
}

function buildIndex(passages: Passage[], key: string): Index {
  const indexed = passages.map((p) => {
    const tokens = terms([p.text.en, p.section, p.section, p.title.en, p.keywords.join(" "), p.keywords.join(" ")].join(" "));
    const tf = new Map<string, number>();
    for (const t of tokens) tf.set(t, (tf.get(t) ?? 0) + 1);
    return { p, tf, len: tokens.length };
  });
  const df = new Map<string, number>();
  for (const ip of indexed) for (const t of ip.tf.keys()) df.set(t, (df.get(t) ?? 0) + 1);
  const avgLen = indexed.reduce((s, i) => s + i.len, 0) / Math.max(indexed.length, 1);
  return { passages: indexed, df, avgLen, key };
}

interface IndexGlobal {
  __cbAssistantIndex?: Index;
}
const g = globalThis as unknown as IndexGlobal;

/** Rebuilt only when the set of published circulars changes. */
export async function getIndex(db: Db | null): Promise<Index> {
  let circulars: Passage[] = [];
  let key = "kb";
  if (db) {
    const rows = await db.query<{ id: string; ref_no: string | null; subject: string; body: string; department: string; published_at: Date | string | null }>(
      "select id, ref_no, subject, body, department, published_at from cb_circulars where status = 'PUBLISHED' order by published_at desc limit 300",
    );
    key = `kb:${rows.length}:${rows[0]?.id ?? ""}`;
    circulars = rows.map((r) =>
      circularPassage({ id: r.id, refNo: r.ref_no, subject: r.subject, body: r.body, department: r.department, publishedAt: r.published_at ? new Date(r.published_at).toISOString() : null }),
    );
  }
  if (g.__cbAssistantIndex?.key === key) return g.__cbAssistantIndex;
  const passages = [...knowledgeBasePassages(), ...(await markdownPassages()), ...circulars];
  g.__cbAssistantIndex = buildIndex(passages, key);
  return g.__cbAssistantIndex;
}

const DEPT_PATTERNS: [string, RegExp][] = [
  ["AIML", /\baiml\b|ai\s*&?\s*ml|ఏఐఎంఎల్/i],
  ["AIDS", /\baids\b|ai\s*&?\s*ds|data science/i],
  ["CSE", /\bcse\b|computer science|సీఎస్ఈ|సిఎస్ఈ/i],
  ["ECE", /\bece\b|electronics|ఈసీఈ|ఇసిఇ/i],
  ["EEE", /\beee\b|electrical|ఈఈఈ/i],
  ["MECH", /\bmech\b|mechanical|మెకానికల్|मैकेनिकल/i],
  ["CIVIL", /\bcivil\b|సివిల్|सिविल/i],
  ["MBA", /\bmba\b|ఎంబీఏ|एमबीए/i],
  ["MCA", /\bmca\b|ఎంసీఏ|एमसीए/i],
];

export function departmentsIn(question: string): string[] {
  return DEPT_PATTERNS.filter(([, re]) => re.test(question)).map(([d]) => d);
}

const K1 = 1.2;
const B = 0.6;

export interface Scored {
  passage: Passage;
  score: number;
  coverage: number;
}

export function search(index: Index, question: string, k = 5): Scored[] {
  // Coverage counts EVERY content word of the question — English tokens and each
  // Telugu/Hindi word — so "When does the library close on Sundays?" is not treated
  // as fully answered by a passage that only mentions the library.
  const latin = [...new Set(terms(question))];
  const indic = indicContentWords(question).map((w) => [...new Set(translateWord(w).map(stem))]);
  const q = [...new Set([...latin, ...indic.flat()])];
  if (!q.length) return [];
  const N = index.passages.length;
  const depts = departmentsIn(question);
  const idf = (t: string) => Math.log(1 + (N - (index.df.get(t) ?? 0) + 0.5) / ((index.df.get(t) ?? 0) + 0.5));
  const unknownIdf = idf("\u0000");
  const totalWeight =
    latin.reduce((sum, t) => sum + idf(t), 0) + indic.reduce((sum, ts) => sum + (ts.length ? Math.max(...ts.map(idf)) : unknownIdf), 0);

  return index.passages
    .map(({ p, tf, len }) => {
      let s = 0;
      for (const t of q) {
        const f = tf.get(t);
        if (!f) continue;
        s += idf(t) * ((f * (K1 + 1)) / (f + K1 * (1 - B + (B * len) / index.avgLen)));
      }
      if (depts.length && p.departments.some((d) => depts.includes(d))) s *= 1.6;
      if (depts.length && p.departments.length && !p.departments.some((d) => depts.includes(d)) && p.docId === "hods") s *= 0.4;
      // idf-weighted: missing a rare, specific word ("dress") costs more than missing a common one.
      let have = 0;
      for (const t of latin) if (tf.has(t)) have += idf(t);
      for (const ts of indic) if (ts.some((t) => tf.has(t))) have += Math.max(...ts.map(idf));
      return { passage: p, score: s, coverage: totalWeight ? have / totalWeight : 0 };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, k);
}

/** Below these, the assistant says it is unsure and hands over to an office. */
export const MIN_SCORE = 2.2;
// Chosen on the dev questions in eval-data.ts + a held-out sanity list: every answerable
// question covered ≥ 0.69 of its (idf-weighted) meaning; unanswerable ones ≤ 0.56.
export const MIN_COVERAGE = 0.6;

const UNSURE: Record<QueryLang, (o: Office) => string> = {
  en: (o) => `I couldn't find this in the campus documents, so I don't want to guess. Please contact the ${o.name.en}: ${o.phone} · ${o.email} (${o.hours}).${o.viaReception ? " Calls go to the college reception, who will connect you." : ""}`,
  te: (o) => `ఈ ప్రశ్నకు సమాధానం కాలేజీ పత్రాల్లో దొరకలేదు — ఊహించి చెప్పను. దయచేసి ${o.name.te} ను సంప్రదించండి: ${o.phone} · ${o.email} (${o.hours}).${o.viaReception ? " కాల్ కాలేజీ రిసెప్షన్‌కు వెళ్తుంది, వారు మిమ్మల్ని కనెక్ట్ చేస్తారు." : ""}`,
  hi: (o) => `यह जानकारी कॉलेज दस्तावेज़ों में नहीं मिली, इसलिए मैं अनुमान नहीं लगाऊँगा। कृपया ${o.name.hi} से संपर्क करें: ${o.phone} · ${o.email} (${o.hours}).${o.viaReception ? " कॉल कॉलेज रिसेप्शन पर जाएगी, वे आपको जोड़ देंगे।" : ""}`,
};
const ONLY_ENGLISH: Record<QueryLang, string> = {
  en: "",
  te: "(ఈ పత్రం ఆంగ్లంలో మాత్రమే ఉంది) ",
  hi: "(यह दस्तावेज़ केवल अंग्रेज़ी में है) ",
};

function passageText(p: Passage, lang: QueryLang): { text: string; translated: boolean } {
  const t = p.text[lang];
  return t ? { text: t, translated: true } : { text: p.text.en, translated: lang === "en" };
}

export function toSpoken(text: string): string {
  return text
    .replace(/https?:\/\/\S+/g, "")
    .replace(/\/[a-z][a-z/-]+/g, "")
    .replace(/[*_#`>]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function numbersIn(s: string): string[] {
  return (s.match(/\d[\d,]*(?:\.\d+)?/g) ?? []).map((n) => n.replace(/,/g, ""));
}

async function polish(answer: string, question: string, lang: QueryLang, budgetMs: number): Promise<string | null> {
  if (!llmConfigured() || process.env.CB_ASSISTANT_LLM === "off" || budgetMs < 1200) return null;
  const language = lang === "te" ? "Telugu" : lang === "hi" ? "Hindi" : "English";
  const res = await generate({
    system: `You rephrase a campus office answer for a student, in ${language}. Use ONLY the facts in ANSWER. Keep every number, amount, name and code exactly. Two sentences maximum. No markdown, no URLs.`,
    prompt: `QUESTION: ${question}\nANSWER: ${answer}`,
    timeoutMs: budgetMs,
    temperature: 0.3,
    maxTokens: 220,
  });
  if (!res) return null;
  const keep = numbersIn(answer);
  const got = new Set(numbersIn(res.text));
  // Any number lost or changed → discard the rephrasing; the grounded text wins.
  return keep.every((n) => got.has(n)) ? res.text.trim() : null;
}

export async function answerQuestion(
  db: Db | null,
  question: string,
  opts: { lang?: QueryLang; budgetMs?: number; usePolish?: boolean } = {},
): Promise<AssistantAnswer> {
  const started = Date.now();
  const q = question.trim().slice(0, 500);
  const lang = opts.lang ?? detectLanguage(q);
  const directory = directoryAnswer(q, lang);
  if (directory) {
    return {
      question: q, lang, answer: directory.answer, spoken: toSpoken(directory.answer),
      citations: directory.citations.map((source, i) => ({
        n: i + 1, title: source.title, section: "BVCITS directory", origin: "Official college website", href: source.url,
      })),
      confidence: 1, handoff: null, mode: "extractive", latencyMs: Date.now() - started,
    };
  }
  const hits = isPrivateCampusQuestion(q) ? [] : search(await getIndex(db), q, 5);
  const top = hits[0];

  const confident = Boolean(top && top.score >= MIN_SCORE && top.coverage >= MIN_COVERAGE);
  if (!confident) {
    const office = routeToOffice(q);
    const text = UNSURE[lang](office);
    return {
      question: q,
      lang,
      answer: text,
      spoken: toSpoken(text),
      citations: [],
      confidence: top ? Math.min(1, top.score / 10) : 0,
      handoff: { office: office.id, officeName: office.name[lang], phone: office.phone, phoneHref: office.phoneHref, email: office.email, hours: office.hours, viaReception: office.viaReception },
      mode: "handoff",
      latencyMs: Date.now() - started,
    };
  }

  // Use the top passage, plus the runner-up when it is from the same document and nearly as strong
  // (e.g. "B.Tech fee?" → convenor AND management quota rows).
  const used = [top];
  const second = hits[1];
  if (second && second.passage.docId === top.passage.docId && second.score >= top.score * 0.85) used.push(second);

  const parts = used.map((h) => passageText(h.passage, lang));
  let answer = parts.map((p, i) => `${p.translated ? "" : ONLY_ENGLISH[lang]}${p.text} [${i + 1}]`).join("\n\n");
  let mode: AssistantAnswer["mode"] = "extractive";

  if (opts.usePolish !== false) {
    const budget = (opts.budgetMs ?? 4_000) - (Date.now() - started) - 300;
    const polished = await polish(parts.map((p) => p.text).join(" "), q, lang, Math.min(budget, 3_000));
    if (polished) {
      answer = `${polished} ${used.map((_, i) => `[${i + 1}]`).join("")}`;
      mode = "llm-polished";
    }
  }

  return {
    question: q,
    lang,
    answer,
    spoken: toSpoken(answer.replace(/\[\d+\]/g, "")),
    citations: used.map((h, i) => ({ n: i + 1, title: h.passage.title[lang], section: h.passage.section, origin: h.passage.origin, href: h.passage.href, docId: h.passage.docId })),
    confidence: Math.min(1, top.score / 10),
    handoff: null,
    mode,
    latencyMs: Date.now() - started,
  };
}
