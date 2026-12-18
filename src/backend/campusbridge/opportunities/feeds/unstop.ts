// Feed 1 — Unstop (India's student-opportunity platform, formerly Dare2Compete).
//
// Reads the public JSON listing API that unstop.com's own pages load
// (/api/public/opportunity/search-result). There is no official developer API,
// so the parser is defensive: every field is optional and a listing without a
// title or a link is dropped rather than guessed. If Unstop changes its shape,
// the feed reports 0 items in the Feed Health panel instead of crashing.

import type { CbOppKind, FeedAdapter, FeedItem } from "../types";
import { fetchWithTimeout, inferBranches, inferKind, inferYears, skillsFrom, stripHtml, toIsoDate, truncate } from "./common";

const BOARDS: { type: string; kind: CbOppKind }[] = [
  { type: "hackathons", kind: "hackathon" },
  { type: "internships", kind: "internship" },
  { type: "competitions", kind: "competition" },
];

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v && typeof v === "object" ? (v as Obj) : {});
const str = (v: unknown): string => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "");

export function parseUnstop(payload: unknown, kindHint: CbOppKind): FeedItem[] {
  const root = obj(payload);
  const inner = obj(root.data);
  const list = Array.isArray(inner.data) ? inner.data : Array.isArray(root.data) ? root.data : [];
  const items: FeedItem[] = [];

  for (const raw of list as unknown[]) {
    const it = obj(raw);
    const id = str(it.id);
    const title = str(it.title).trim();
    const publicUrl = str(it.public_url);
    const url = str(it.seo_url) || (publicUrl ? `https://unstop.com/${publicUrl.replace(/^\//, "")}` : "");
    if (!id || !title || !/^https:\/\/unstop\.com\//.test(url)) continue;

    const org = str(obj(it.organisation).name) || str(it.organisation_name) || "Unstop listing";
    const regn = obj(it.regnRequirements);
    const deadline = toIsoDate(str(regn.end_regn_dt) || str(it.end_date) || null);
    const filters = Array.isArray(it.filters) ? (it.filters as unknown[]).map((f) => str(obj(f).name)).filter(Boolean) : [];
    const skillNames = [
      ...(Array.isArray(it.required_skills) ? (it.required_skills as unknown[]).map((s) => str(obj(s).skill_name) || str(obj(s).skill) || str(obj(s).name)) : []),
      ...(Array.isArray(it.skills) ? (it.skills as unknown[]).map((s) => (typeof s === "string" ? s : str(obj(s).skill_name) || str(obj(s).name))) : []),
    ].filter(Boolean);
    const description = truncate(stripHtml(str(it.details) || str(it.short_description) || ""), 700);
    const eligibility = filters.join(", ") || null;
    const region = str(it.region).toLowerCase();
    const city = str(obj(it.address_with_country_logo).city) || null;

    items.push({
      source: "unstop",
      externalId: id,
      title,
      organization: org,
      kind: inferKind(`${title} ${str(it.type)} ${str(it.subtype)}`, kindHint),
      description,
      skills: skillNames.length ? skillNames.map((s) => s.toLowerCase()).slice(0, 12) : skillsFrom(title, description, filters.join(" ")),
      location: region === "online" ? "Online" : city,
      mode: region === "online" ? "online" : region === "offline" ? "offline" : null,
      eligibility,
      years: inferYears(`${eligibility ?? ""} ${description}`),
      branches: inferBranches(eligibility ?? ""),
      deadline,
      applyUrl: url,
      isSample: false,
    });
  }
  return items;
}

export const unstopFeed: FeedAdapter = {
  id: "unstop",
  label: "Unstop (hackathons, internships, competitions)",
  enabled: () => process.env.CB_FEED_UNSTOP !== "off",
  async pull({ fetch }) {
    const all: FeedItem[] = [];
    for (const board of BOARDS) {
      const url = `https://unstop.com/api/public/opportunity/search-result?opportunity=${board.type}&page=1&per_page=30&oppstatus=open`;
      const res = await fetchWithTimeout(fetch, url);
      if (!res.ok) throw new Error(`Unstop ${board.type}: HTTP ${res.status}`);
      all.push(...parseUnstop(await res.json(), board.kind));
    }
    return all;
  },
};
