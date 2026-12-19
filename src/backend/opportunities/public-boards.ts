// Public employer feeds. No student data or API keys leave the application.
import { extractSkillsFromText } from "../../shared/resume/skills";
import { extractValidThrough, judge, readHtml, visibleText } from "./liveness";
import { classifyRegion } from "./region";
import type { OpportunityCandidate, WorkMode } from "../../shared/opportunities/types";
import { verifyCandidate } from "./verify";

type Board = readonly [provider: "greenhouse" | "lever" | "ashby", slug: string, employer: string];

export const BOARDS: readonly Board[] = [
  ["greenhouse", "enterpret", "Enterpret"],
  ["lever", "Wayground", "Wayground"],
  ["ashby", "airbound", "Airbound"],
  ["lever", "hevodata", "Hevo Data"],
  ["lever", "trackmind", "Trackmind"],
  ["greenhouse", "instawork", "Instawork"],
  ["ashby", "aiprise", "AiPrise"],
  ["lever", "merklescience", "Merkle Science"],
  ["greenhouse", "karya", "Karya"],
  ["greenhouse", "greenlandinvestmentmanagement", "Greenland Investment Management"],
  ["lever", "meesho", "Meesho"],
  ["ashby", "span", "SPAN"],
];

function feedUrl([provider, slug]: Board): string {
  switch (provider) {
    case "greenhouse": return `https://boards-api.greenhouse.io/v1/boards/${slug}/jobs?content=true`;
    case "lever": return `https://api.lever.co/v0/postings/${slug}?mode=json`;
    case "ashby": return `https://api.ashbyhq.com/posting-api/job-board/${slug}`;
  }
}

type Row = Record<string, unknown>;
function isRow(value: unknown): value is Row {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

// Only fetch a known employer's posting on its own ATS. Ignore tracking
// parameters and reject custom domains, mismatched IDs and off-board paths.
function postingUrl([provider, slug]: Board, row: Row): string | null {
  const id = typeof row.id === "number" ? String(row.id) : text(row.id);
  let expected: string;
  let supplied: string;
  if (provider === "greenhouse") {
    if (!/^\d+$/.test(id)) return null;
    expected = `https://job-boards.greenhouse.io/${slug}/jobs/${id}`;
    supplied = text(row.absolute_url);
  } else {
    if (!/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id)) return null;
    const host = provider === "lever" ? "jobs.lever.co" : "jobs.ashbyhq.com";
    expected = `https://${host}/${slug}/${id}`;
    supplied = text(provider === "lever" ? row.hostedUrl : row.jobUrl);
  }
  return supplied.split(/[?#]/, 1)[0] === expected ? expected : null;
}

function isoDay(value: unknown): string | null {
  const date = new Date(typeof value === "number" ? value : text(value));
  return Number.isFinite(date.getTime()) ? date.toISOString().slice(0, 10) : null;
}

function descriptionOf(row: Row): string {
  // Greenhouse sends HTML escaped once on top of the markup's own entities.
  // Lever places its qualifications and responsibilities in separate lists.
  const content = text(row.content).replace(/&lt;/g, "<").replace(/&gt;/g, ">");
  const sections = Array.isArray(row.lists)
    ? row.lists.filter(isRow).map((section) => text(section.text) + " " + text(section.content))
    : [];
  return visibleText([content, text(row.descriptionPlain), ...sections, text(row.additionalPlain)].join(" "))
    .replace(/&amp;(?:amp;)?/g, "&").replace(/&nbsp;/g, " ").replace(/&quot;/g, '"')
    .replace(/&#(?:39|x27);|&apos;/g, "'").replace(/\s+/g, " ").trim();
}

function excerpt(description: string): string {
  // Prefer the role itself over lengthy company histories.
  const start = description.search(/\b(?:about the role|the opportunity|your responsibilities|what you[’']ll (?:do|build)|what we[’']re looking for|role overview)\b/i);
  const passage = description.slice(Math.max(0, start));
  return passage.length <= 480 ? passage : passage.slice(0, 477).replace(/\s+\S*$/, "") + "…";
}

function workMode(value: string): WorkMode | null {
  if (/\bhybrid\b/i.test(value)) return "hybrid";
  if (/\bremote\b/i.test(value)) return "remote";
  if (/\bon[ -]?site\b/i.test(value)) return "onsite";
  return null;
}

const INTERN = /\b(?:intern|internship|apprentice|apprenticeship|co-?op)\b/i;
const GRADUATE = /\b(?:graduate|new grad|trainee|fresher|entry[ -]level|associate (?:software engineer|sde)|(?:software engineer|sde)[ -][i1]|junior)\b/i;

function parsePosting(board: Board, row: Row): OpportunityCandidate | null {
  const applyUrl = postingUrl(board, row);
  if (!applyUrl || row.isListed === false) return null;
  const categories = isRow(row.categories) ? row.categories : {};
  const title = text(row.title ?? row.text);
  const location = text(isRow(row.location) ? row.location.name : row.location ?? categories.location);
  // A foreign posting can still mention the employer's India offices in prose.
  if (classifyRegion({ location, title: "" }) !== "india" || title.length < 3 || title.length > 240) return null;
  const intern = INTERN.test(title) || INTERN.test(text(row.employmentType ?? categories.commitment));
  if (!intern && !GRADUATE.test(title)) return null;

  const description = descriptionOf(row);
  const eligibility = description.split(/(?<=[.!?])\s+/).find((sentence) =>
    sentence.length <= 350 && /\b(?:pursuing|enrolled|degree|bachelor|undergraduate|(?:final|[1-4](?:st|nd|rd|th))[ -]year)\b/i.test(sentence)
  );
  const skillText = `${title} ${description}`.replace(/[,;:()[\]•]|\.(?=\s|$)/g, " ");
  const skills = extractSkillsFromText(skillText).filter((skill) => skill !== "go" || /\bGo\b/.test(skillText));
  return {
    title, organization: board[2], kind: intern ? "internship" : "job",
    applyUrl, sourceUrl: applyUrl, location,
    workMode: workMode(text(row.workplaceType)) ?? workMode(`${title} ${location}`),
    description, eligibility: eligibility ?? null, skills,
    postedAt: isoDay(row.first_published ?? row.publishedAt ?? row.createdAt),
    deadline: isoDay(row.application_deadline),
  };
}

async function request(url: string, accept: string, deadline: number): Promise<Response> {
  const remaining = deadline - Date.now();
  if (remaining <= 0) throw new Error("Discovery time budget exhausted");
  const response = await fetch(url, {
    redirect: "error",
    cache: "no-store",
    headers: { Accept: accept, "User-Agent": "BVCITS-OpportunityBot/1.0 (+https://bvcits.edu.in)" },
    signal: AbortSignal.timeout(Math.min(9_000, remaining)),
  });
  if (!response.ok) throw new Error(`Board returned HTTP ${response.status}`);
  return response;
}

async function readBoard(board: Board, deadline: number, now: Date): Promise<OpportunityCandidate[]> {
  const response = await request(feedUrl(board), "application/json", deadline);
  const payload: unknown = await response.json();
  const rows = board[0] !== "lever" && isRow(payload) ? payload.jobs : payload;
  if (!Array.isArray(rows)) throw new Error("Missing jobs array");
  const unique = new Map<string, OpportunityCandidate>();
  for (const row of rows) {
    const item = isRow(row) && parsePosting(board, row);
    // Reject scams on the complete posting before shortening card text.
    if (item && verifyCandidate(item, { now }).status !== "rejected") unique.set(item.applyUrl, item);
  }
  return [...unique.values()].sort((a, b) => (b.postedAt ?? "").localeCompare(a.postedAt ?? "")).slice(0, 6);
}

/** Absolute deadline in wall-clock milliseconds, independent of the evaluation date. */
export async function discoverPublicBoards(options: { now?: Date; deadline?: number } = {}): Promise<{
  candidates: OpportunityCandidate[];
  succeeded: number;
  failed: number;
}> {
  const now = options.now ?? new Date();
  const deadline = Math.min(Date.now() + 48_000, options.deadline ?? Infinity);
  const candidates: OpportunityCandidate[] = [];
  const queue = [...BOARDS];
  const retried = new Set<Board>();
  let succeeded = 0;
  let failed = 0;

  // Keep requests bounded across providers, with one in flight per employer.
  async function worker() {
    while (Date.now() < deadline) {
      const board = queue.shift();
      if (!board) return;
      let postings: OpportunityCandidate[];
      try {
        postings = await readBoard(board, deadline, now);
        succeeded++;
      } catch (error) {
        // Give a slow board one more chance after the others have run.
        if (!retried.has(board) && Date.now() + 9_000 < deadline &&
            error instanceof Error && (error.name === "TimeoutError" || error instanceof TypeError)) {
          retried.add(board);
          queue.push(board);
          continue;
        }
        failed++;
        continue;
      }
      for (const item of postings) {
        if (Date.now() >= deadline) break;
        try {
          const page = await request(item.applyUrl, "text/html", deadline);
          const html = await readHtml(page);
          if (!html.trim() || judge({ status: page.status, html, hostSoft404s: null }, now).verdict !== "ok") continue;
          item.deadline ??= isoDay(extractValidThrough(html));
          if (verifyCandidate(item, { now, reachability: "ok" }).status === "verified") {
            candidates.push({ ...item, description: excerpt(item.description ?? "") });
          }
        } catch {
          // A failed application page is skipped without losing its siblings.
          continue;
        }
      }
    }
  }
  await Promise.all(Array.from({ length: 4 }, worker));
  return { candidates, succeeded, failed };
}
