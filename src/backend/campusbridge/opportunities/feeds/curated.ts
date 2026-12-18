// Feed 4 — the placement cell's curated sheet.
//
// A CSV, either the bundled file data/campusbridge/curated-opportunities.csv or
// a Google Sheet published as CSV (File → Share → Publish to web → CSV) via
//   CB_CURATED_SHEET_URL=https://docs.google.com/spreadsheets/d/e/.../pub?output=csv
// Staff maintain it in a spreadsheet they already know; no admin UI needed.
//
// Columns: id,title,organization,kind,skills,years,branches,deadline,deadline_in_days,
//          mode,location,apply_url,eligibility,description,sample
//   lists (skills/years/branches) are ';'-separated
//   deadline_in_days lets the SAMPLE sheet stay current — rows using it are samples.

import { promises as fs } from "node:fs";
import path from "node:path";
import { CB_OPP_KINDS, type CbOppKind, type FeedAdapter, type FeedItem } from "../types";
import { fetchWithTimeout, toIsoDate } from "./common";

/** RFC-4180-ish CSV: quoted fields, escaped quotes, commas/newlines inside quotes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else field += ch;
      continue;
    }
    if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(field);
      field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += ch;
  }
  if (field.length || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== "") && !r[0].trim().startsWith("#"));
}

function list(value: string | undefined): string[] {
  return (value ?? "").split(";").map((s) => s.trim()).filter(Boolean);
}

function addDays(now: Date, days: number): string {
  const d = new Date(now.getTime() + days * 86_400_000);
  return toIsoDate(d) as string;
}

export function parseCuratedCsv(text: string, now: Date): FeedItem[] {
  const rows = parseCsv(text);
  if (rows.length < 2) return [];
  const header = rows[0].map((h) => h.trim().toLowerCase());
  const col = (r: string[], name: string) => {
    const i = header.indexOf(name);
    return i >= 0 ? (r[i] ?? "").trim() : "";
  };

  const items: FeedItem[] = [];
  for (const r of rows.slice(1)) {
    const id = col(r, "id");
    const title = col(r, "title");
    const url = col(r, "apply_url");
    if (!id || !title || !/^https?:\/\//.test(url)) continue;
    const kindRaw = col(r, "kind").toLowerCase();
    const kind: CbOppKind = (CB_OPP_KINDS as readonly string[]).includes(kindRaw) ? (kindRaw as CbOppKind) : "competition";
    const rel = col(r, "deadline_in_days");
    const deadline = col(r, "deadline") ? toIsoDate(col(r, "deadline")) : rel && Number.isFinite(Number(rel)) ? addDays(now, Number(rel)) : null;
    const modeRaw = col(r, "mode").toLowerCase();
    items.push({
      source: "curated",
      externalId: id,
      title,
      organization: col(r, "organization") || "Placement Cell",
      kind,
      description: col(r, "description"),
      skills: list(col(r, "skills")).map((s) => s.toLowerCase()),
      location: col(r, "location") || null,
      mode: modeRaw === "online" || modeRaw === "offline" || modeRaw === "hybrid" ? modeRaw : null,
      eligibility: col(r, "eligibility") || null,
      years: list(col(r, "years")).map(Number).filter((n) => n >= 1 && n <= 5),
      branches: list(col(r, "branches")).map((b) => b.toUpperCase()),
      deadline,
      applyUrl: url,
      isSample: /^(yes|true|1)$/i.test(col(r, "sample")) || Boolean(rel && !col(r, "deadline")),
    });
  }
  return items;
}

export const CURATED_FILE = path.join("data", "campusbridge", "curated-opportunities.csv");

export const curatedFeed: FeedAdapter = {
  id: "curated",
  label: "Placement cell curated sheet",
  enabled: () => true,
  async pull({ fetch, now }) {
    const url = process.env.CB_CURATED_SHEET_URL;
    if (url) {
      const res = await fetchWithTimeout(fetch, url);
      if (!res.ok) throw new Error(`Curated sheet: HTTP ${res.status}`);
      return parseCuratedCsv(await res.text(), now);
    }
    const text = await fs.readFile(path.join(process.cwd(), CURATED_FILE), "utf8");
    return parseCuratedCsv(text, now);
  },
};
