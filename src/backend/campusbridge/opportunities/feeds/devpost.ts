// Feed 2 — Devpost open hackathons (public JSON at devpost.com/api/hackathons).
// Global feed, so in-person events outside India are filtered out at ingest:
// a hackathon in Birmingham is not an opportunity for a student in Amalapuram.

import type { FeedAdapter, FeedItem } from "../types";
import { endOfDateRange, fetchWithTimeout, reachableFromIndia, skillsFrom, stripHtml, truncate } from "./common";

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v && typeof v === "object" ? (v as Obj) : {});
const str = (v: unknown): string => (typeof v === "string" ? v : typeof v === "number" ? String(v) : "");

export function parseDevpost(payload: unknown): FeedItem[] {
  const list = obj(payload).hackathons;
  if (!Array.isArray(list)) return [];
  const items: FeedItem[] = [];

  for (const raw of list) {
    const h = obj(raw);
    const id = str(h.id);
    const title = str(h.title).trim();
    const url = str(h.url);
    if (!id || !title || !/^https:\/\//.test(url)) continue;
    const open = str(h.open_state || h.isOpen).toLowerCase();
    if (open && open !== "open") continue;

    const loc = typeof h.displayed_location === "string" ? h.displayed_location : str(obj(h.displayed_location).location);
    const online = /online/i.test(loc);
    const mode = online ? "online" : "offline";
    if (!reachableFromIndia(mode, loc || null)) continue;

    const themes = Array.isArray(h.themes) ? (h.themes as unknown[]).map((t) => str(obj(t).name)).filter(Boolean) : [];
    const prize = stripHtml(str(h.prize_amount) || str(h.prizeText));
    const description = truncate(
      [themes.length ? `Themes: ${themes.join(", ")}.` : "", prize ? `Prizes: ${prize}.` : "", str(h.time_left_to_submission)].filter(Boolean).join(" "),
      500,
    );

    items.push({
      source: "devpost",
      externalId: id,
      title,
      organization: str(h.organization_name) || "Devpost",
      kind: "hackathon",
      description,
      skills: skillsFrom(title, themes.join(" ")).concat(themes.map((t) => t.toLowerCase())).slice(0, 12),
      location: loc || null,
      mode,
      eligibility: null,
      years: [],
      branches: [],
      deadline: endOfDateRange(str(h.submission_period_dates)),
      applyUrl: url,
      isSample: false,
    });
  }
  return items;
}

export const devpostFeed: FeedAdapter = {
  id: "devpost",
  label: "Devpost (open hackathons)",
  enabled: () => process.env.CB_FEED_DEVPOST !== "off",
  async pull({ fetch }) {
    const res = await fetchWithTimeout(fetch, "https://devpost.com/api/hackathons?status[]=open&page=1");
    if (!res.ok) throw new Error(`Devpost: HTTP ${res.status}`);
    return parseDevpost(await res.json());
  },
};
