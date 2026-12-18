// Feed 3 — any RSS 2.0 / Atom feed of opportunities (Internshala-style listings,
// a college placement blog, a department newsletter...). Configure with
//   CB_RSS_FEEDS=https://example.org/feed.xml,https://other.org/rss
// No XML dependency: a small, tolerant regex parser for the handful of tags we use.

import type { FeedAdapter, FeedItem } from "../types";
import { fetchWithTimeout, inferBranches, inferKind, inferYears, parseHumanDate, skillsFrom, stripHtml, truncate } from "./common";

function tag(block: string, name: string): string {
  const m = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "i").exec(block);
  return m ? stripHtml(m[1]) : "";
}

function atomLink(block: string): string {
  const m = /<link[^>]*href="([^"]+)"[^>]*\/?>/i.exec(block);
  return m ? m[1] : "";
}

/** "Apply by 20 Dec 2026", "Deadline: Dec 20, 2026", "Last date: 20-12-2026" */
export function deadlineFromText(text: string): string | null {
  const m = /(?:apply by|deadline|last date(?: to apply)?|closes on|apply before)\s*[:\-]?\s*([A-Za-z0-9 ,./-]{6,20}\d{4})/i.exec(text);
  return m ? parseHumanDate(m[1].trim()) : null;
}

function simpleHash(s: string): string {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

export function parseRss(xml: string, feedUrl = ""): FeedItem[] {
  const blocks = [...xml.matchAll(/<(item|entry)\b[\s\S]*?<\/\1>/gi)].map((m) => m[0]);
  const items: FeedItem[] = [];
  for (const b of blocks) {
    const title = tag(b, "title");
    const link = tag(b, "link") || atomLink(b);
    if (!title || !/^https?:\/\//.test(link)) continue;
    const description = truncate(tag(b, "description") || tag(b, "summary") || tag(b, "content"), 700);
    const category = tag(b, "category");
    const guid = tag(b, "guid") || tag(b, "id") || link;
    const at = / at ([^|–-]+)$/i.exec(title) ?? / by ([^|–-]+)$/i.exec(title);
    const host = (() => {
      try {
        return new URL(link).hostname.replace(/^www\./, "");
      } catch {
        return "RSS";
      }
    })();
    items.push({
      source: "rss",
      externalId: `${simpleHash(feedUrl)}:${simpleHash(guid)}`,
      title,
      organization: at ? at[1].trim() : host,
      kind: inferKind(`${title} ${category}`),
      description,
      skills: skillsFrom(title, description, category),
      location: /work from home|remote|online/i.test(`${title} ${description}`) ? "Online" : null,
      mode: /work from home|remote|online/i.test(`${title} ${description}`) ? "online" : null,
      eligibility: null,
      years: inferYears(description),
      branches: inferBranches(description),
      deadline: deadlineFromText(`${title} ${description}`) ?? null,
      applyUrl: link,
      isSample: false,
    });
  }
  return items;
}

export function rssUrls(): string[] {
  return (process.env.CB_RSS_FEEDS ?? "")
    .split(",")
    .map((u) => u.trim())
    .filter((u) => /^https?:\/\//.test(u));
}

export const rssFeed: FeedAdapter = {
  id: "rss",
  label: "RSS feeds (CB_RSS_FEEDS)",
  enabled: () => rssUrls().length > 0,
  async pull({ fetch }) {
    const all: FeedItem[] = [];
    for (const url of rssUrls()) {
      const res = await fetchWithTimeout(fetch, url);
      if (!res.ok) throw new Error(`RSS ${new URL(url).hostname}: HTTP ${res.status}`);
      all.push(...parseRss(await res.text(), url));
    }
    return all;
  },
};
