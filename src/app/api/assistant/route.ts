import { NextRequest, NextResponse } from "next/server";
import { HOD_DIRECTORY } from "@/shared/data/bvcits-bot-knowledge";
import { campusDirectory, type CampusRecordId } from "@/shared/data/campus-directory";
import { answerAssistant } from "@/shared/bridge/assistant";
import { assistantLanguage } from "@/shared/campus-agent/language";
import { EMPTY_CONTEXT, type ConversationContext } from "@/shared/campus-agent/types";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Long enough for any real question; short enough to bound prompt cost and abuse. */
const MAX_QUERY_LENGTH = 400;
// Per-instance request limit for the public assistant.
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 25;
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function isRateLimited(clientKey: string): boolean {
  const now = Date.now();
  const bucket = rateBuckets.get(clientKey);

  if (!bucket || now > bucket.resetAt) {
    rateBuckets.set(clientKey, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    // Opportunistic sweep so the map cannot grow without bound.
    if (rateBuckets.size > 5000) {
      for (const [key, value] of rateBuckets) {
        if (now > value.resetAt) rateBuckets.delete(key);
      }
    }
    return false;
  }

  bucket.count += 1;
  return bucket.count > RATE_LIMIT_MAX;
}

function clientKeyFor(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  return forwarded?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "unknown";
}

interface AssistantRequestBody {
  query?: unknown;
  language?: unknown;
  context?: unknown;
}

function parseContext(value: unknown): ConversationContext {
  if (!value || typeof value !== "object") return EMPTY_CONTEXT;
  const raw = value as Record<string, unknown>;
  return {
    lastTopic: typeof raw.lastTopic === "string" ? (raw.lastTopic as never) : undefined,
    lastDeptKey: typeof raw.lastDeptKey === "string" && Object.hasOwn(HOD_DIRECTORY, raw.lastDeptKey) ? raw.lastDeptKey : undefined,
    lastDirectoryRecord: typeof raw.lastDirectoryRecord === "string" && Object.hasOwn(campusDirectory, raw.lastDirectoryRecord)
      ? raw.lastDirectoryRecord as CampusRecordId : undefined,
    turnCount: typeof raw.turnCount === "number" && raw.turnCount >= 0 ? raw.turnCount : 0,
  };
}

export async function POST(req: NextRequest) {
  if (isRateLimited(clientKeyFor(req))) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  let body: AssistantRequestBody;
  try {
    const value: unknown = await req.json();
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Expected an object");
    body = value;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const query = typeof body?.query === "string" ? body.query.trim() : "";
  if (!query) {
    return NextResponse.json({ error: "query is required" }, { status: 400 });
  }
  if (query.length > MAX_QUERY_LENGTH) {
    return NextResponse.json({ error: "query is too long" }, { status: 400 });
  }

  const language = assistantLanguage(body.language);
  const context = parseContext(body.context);
  // Search published circulars only with the same role and department as the portal feed.
  const latestCircular = /\b(?:latest|newest|most recent) (?:published )?(?:circular|notice)(?:s)?\b/i.test(query)
    || /(?:తాజా|ఇటీవలి).*(?:సర్క్యులర్|ప్రకటన)|(?:नवीनतम|ताज़ा|ताजा).*(?:परिपत्र|सूचना)/u.test(query);
  if (latestCircular) {
    const [{ getSessionUser }, { bridgeActor }, { listPublished }] = await Promise.all([
      import("@/backend/auth/server"), import("@/backend/bridge/permissions"), import("@/backend/bridge/circulars"),
    ]);
    const user = await getSessionUser();
    const actor = user ? bridgeActor(user) : null;
    const row = actor ? listPublished(actor, 1)[0] : undefined;
    const en = row ? `Latest published circular · ${row.title}` : actor ? "There are no published circulars for your account." : "Sign in to view published circulars for your department.";
    const te = row ? `తాజా ప్రచురిత సర్క్యులర్ · ${row.title}` : actor ? "మీ ఖాతాకు ప్రచురించిన సర్క్యులర్లు లేవు." : "మీ విభాగం సర్క్యులర్లను చూడటానికి సైన్ ఇన్ చేయండి.";
    const hi = row ? `नवीनतम प्रकाशित परिपत्र · ${row.title}` : actor ? "आपके खाते के लिए कोई प्रकाशित परिपत्र नहीं है।" : "अपने विभाग के प्रकाशित परिपत्र देखने के लिए साइन इन करें।";
    const title = language === "te" ? "ప్రచురించిన సర్క్యులర్లు" : language === "hi" ? "प्रकाशित परिपत्र" : "Published circulars";
    return NextResponse.json({
      replyEnglish: en, replyTelugu: te, replyHindi: hi,
      spokenEnglish: en, spokenTelugu: te, spokenHindi: hi,
      context, source: "grounded", quickReplies: [], actionCards: [],
      citations: [{ title, url: "/dashboard/circulars" + (row ? "#" + row.id : "") }],
    }, { headers: { "Cache-Control": "private, no-store" } });
  }
  // Keep the cited record and the text sent to speech on the same answer path.
  const answer = answerAssistant(query, language, context);
  return NextResponse.json({ ...answer, source: "grounded" });
}
