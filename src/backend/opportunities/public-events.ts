import { extractSkillsFromText } from "../../shared/resume/skills";
import { judge, readHtml, visibleText } from "./liveness";
import { regionVerdict } from "./region";
import type { OpportunityCandidate, OpportunityKind, WorkMode } from "../../shared/opportunities/types";
import { verifyCandidate } from "./verify";

// Each query is independent. Bound both page checks and elapsed time so an
// outage on one host cannot consume the discovery run's entire budget.
const FEEDS = [
  { name: "internships", limit: 8, search: "software" },
  { name: "hackathons", limit: 5 },
  { name: "codechef", limit: 4 },
  { name: "scholarships", limit: 3 },
  { name: "competitions", limit: 3 },
  { name: "workshops", limit: 3 },
] as const;
type Feed = (typeof FEEDS)[number];

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? value as Record<string, unknown> : {};
}

function rows(value: unknown) {
  return Array.isArray(value) ? value.map(record) : [];
}

function text(value: unknown): string {
  return typeof value === "string"
    ? visibleText(value).replace(/&amp;/gi, "&").replace(/&nbsp;|&#160;/gi, " ")
      .replace(/&quot;/gi, '"').replace(/&#(?:39|x27);|&apos;/gi, "'").replace(/\s+/g, " ").trim()
    : "";
}

// The portal stores a calendar date. Midnight cutoffs belong to the previous
// day because registration is no longer possible at the cutoff instant.
function lastDay(cutoff: number): string {
  return new Date(cutoff - 1 + 330 * 60_000).toISOString().slice(0, 10);
}

const MODES = new Map<string, WorkMode>([
  ["wfh", "remote"], ["online", "remote"], ["hybrid", "hybrid"],
  ["in_office", "onsite"], ["on_field", "onsite"], ["offline", "onsite"],
]);

function unstopListing(item: Record<string, unknown>, feed: Feed, now: Date): OpportunityCandidate | null {
  // Unstop's landing page is an app shell, even for some stale links. Require
  // a live public listing with active, free registration in the feed itself.
  const registration = record(item.regnRequirements);
  const opens = Date.parse(text(registration.start_regn_dt));
  const closes = Date.parse(text(registration.end_regn_dt));
  if (
    item.status !== "LIVE" || item.visibility !== "public" || item.isPaid !== false ||
    item.regn_open !== 1 || registration.reg_status !== "STARTED" ||
    registration.show_deadline !== 1 || !(opens <= now.getTime() && now.getTime() < closes)
  ) return null;

  // Construct URLs from a constrained path, never from a publisher's external
  // registration URL. Only accept the numeric ID of this exact source record.
  const path = item.public_url;
  if (
    typeof path !== "string" || !/^[a-z-]+\/[a-z0-9-]+-\d+$/.test(path) ||
    !Number.isSafeInteger(item.id) || !path.endsWith(`-${item.id}`)
  ) return null;
  const category = path.split("/")[0];
  const title = text(item.title);
  const description = text(item.details);
  const organization = text(record(item.organisation).name);
  if (!title || !organization || !description || /\b(?:invite|invitation)[ -]only\b/i.test(title + " " + description)) return null;

  let kind: OpportunityKind;
  if (feed.name === "internships" && category === "internships" && /\bintern(?:ship)?\b/i.test(title)) kind = "internship";
  else if (feed.name === "hackathons" && category === "hackathons") kind = "hackathon";
  else if (feed.name === "competitions" && ["competitions", "quiz"].includes(category)) kind = "competition";
  else if (feed.name === "workshops" && category === "workshops-webinars") kind = /\bwebinar\b/i.test(title) ? "webinar" : "workshop";
  else if (feed.name === "scholarships" && category === "scholarships" && /\bscholarships?\b/i.test(title)) kind = "scholarship";
  else return null;

  const eligible = rows(item.filters).filter(f => f.type === "eligible").map(f => text(f.name));
  if (!eligible.some(name => /^(All|Engineering Students|Undergraduate|Fresher)$/i.test(name))) return null;
  const place = rows(item.locations)[0] ?? record(item.address_with_country_logo);
  const country = text(place.country) || text(record(place.country).name);
  const location = [...new Set([text(place.city), text(place.state), country].filter(Boolean))].join(", ");
  const workMode = MODES.get(text(kind === "internship" ? record(item.jobDetail).type : item.region));
  if (country && country !== "India") return null;
  const skills = rows(item.required_skills)
    .map(skill => text(skill.skill_name) || text(skill.skill))
    .filter(Boolean);
  const applyUrl = `https://unstop.com/${path}`;
  return {
    title, organization, kind, applyUrl, sourceUrl: applyUrl,
    workMode, location: location || (workMode === "remote" ? "Online" : null),
    eligibility: eligible.join(", "),
    skills: (skills.length ? skills : extractSkillsFromText(description)).slice(0, 12),
    description, deadline: lastDay(closes), closesAt: new Date(closes).toISOString(),
  };
}

function codeChefContest(item: Record<string, unknown>, now: Date): OpportunityCandidate | null {
  const code = item.contest_code;
  const title = text(item.contest_name);
  const starts = Date.parse(text(item.contest_start_date_iso));
  const ends = Date.parse(text(item.contest_end_date_iso));
  if (typeof code !== "string" || !/^[A-Z0-9]+$/.test(code) || !title ||
      !(starts > now.getTime() && ends > starts)) return null;
  const applyUrl = `https://www.codechef.com/${code}`;
  const format = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
  return {
    title, organization: "CodeChef", kind: "competition", applyUrl, sourceUrl: applyUrl,
    location: "Online", workMode: "remote", skills: ["Competitive Programming"],
    description: `Online coding contest from ${format.format(starts)} to ${format.format(ends)} IST. The deadline is the end of the contest.`,
    deadline: lastDay(ends), closesAt: new Date(ends).toISOString(),
  };
}

async function request(url: string, deadline: number) {
  const remaining = deadline - Date.now();
  if (remaining <= 0) throw new Error("Discovery deadline reached");
  const response = await fetch(url, {
    redirect: "error", cache: "no-store",
    signal: AbortSignal.timeout(Math.min(6_000, remaining)),
    headers: { "User-Agent": "BVCITS-OpportunityBot/1.0 (+https://bvcits.edu.in)" },
  });
  if (!response.ok) throw new Error(`Opportunity source HTTP ${response.status}`);
  return response;
}

async function query(feed: Feed, now: Date, deadline: number) {
  const url = feed.name === "codechef"
    ? "https://www.codechef.com/api/list/contests/all"
    : `https://unstop.com/api/public/opportunity/search-result?opportunity=${feed.name}&page=1&per_page=20&oppstatus=open` +
      ("search" in feed ? `&searchTerm=${feed.search}` : "");
  const json = record(await (await request(url, deadline)).json());
  const listings = feed.name === "codechef" ? json.future_contests : record(json.data).data;
  if (!Array.isArray(listings)) throw new Error("Invalid opportunity feed");
  const candidates: OpportunityCandidate[] = [];
  for (const item of rows(listings)) {
    if (candidates.length >= feed.limit || Date.now() >= deadline) break;
    const candidate = feed.name === "codechef" ? codeChefContest(item, now) : unstopListing(item, feed, now);
    if (!candidate || regionVerdict(candidate).needsReview || verifyCandidate(candidate, { now }).status === "rejected") continue;
    try {
      const page = await request(candidate.applyUrl, deadline);
      const html = await readHtml(page);
      if (!html.trim() || judge({ status: page.status, html, hostSoft404s: null }, now).verdict !== "ok") continue;
      // Always check the entire listing for scams before shortening card copy.
      const description = candidate.description ?? "";
      if (description.length > 480) candidate.description = description.slice(0, 479).trimEnd() + "…";
      if (verifyCandidate(candidate, { now, reachability: "ok" }).status === "verified") candidates.push(candidate);
    } catch {
      // A bad application link should not hide other listings in this feed.
    }
  }
  return candidates;
}

export async function discoverPublicEvents(options: { now?: Date; deadline?: number } = {}) {
  const now = options.now ?? new Date();
  const deadline = Math.min(options.deadline ?? Infinity, Date.now() + 45_000);
  const candidates: OpportunityCandidate[] = [];
  let succeeded = 0;
  let failed = 0;
  const queue = [...FEEDS];
  async function run() {
    while (Date.now() < deadline) {
      const feed = queue.shift();
      if (!feed) return;
      try {
        candidates.push(...await query(feed, now, deadline));
        succeeded++;
      } catch {
        failed++;
      }
    }
  }
  await Promise.all([run(), run(), run()]);
  return { candidates, succeeded, failed };
}
