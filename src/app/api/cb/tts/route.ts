import { generateEdgeTTS } from "@/backend/edge-tts-native";
import { checkRateLimit } from "@/backend/campusbridge/rate-limit";
import { clientIp, jsonResponse } from "@/backend/campusbridge/api";
import { cleanForSpeech } from "@/shared/speech-limits";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const VOICES: Record<string, { voice: string; lang: string }> = {
  te: { voice: "te-IN-ShrutiNeural", lang: "te-IN" },
  hi: { voice: "hi-IN-SwaraNeural", lang: "hi-IN" },
  en: { voice: "en-IN-NeerjaNeural", lang: "en-IN" },
};

/**
 * Server-side text-to-speech fallback (R5.2). Browsers on Windows/Android often
 * have no Telugu voice for the Web Speech API; this returns an MP3 instead.
 * GET /api/cb/tts?lang=te&text=...
 */
export async function GET(req: Request): Promise<Response> {
  const limit = checkRateLimit(`tts:${clientIp(req) ?? "anon"}`, { limit: 30, windowMs: 60_000 });
  if (!limit.ok) return jsonResponse({ error: "rate_limited" }, 429, { "Retry-After": String(limit.retryAfterSeconds) });
  const url = new URL(req.url);
  const v = VOICES[url.searchParams.get("lang") ?? "en"] ?? VOICES.en;
  const text = cleanForSpeech(url.searchParams.get("text") ?? "").slice(0, 600);
  if (!text) return jsonResponse({ error: "bad_request", message: "text is required" }, 400);
  try {
    const audio = await generateEdgeTTS(text, v.voice, v.lang);
    if (audio.length < 500) throw new Error("empty audio");
    return new Response(new Uint8Array(audio), { status: 200, headers: { "Content-Type": "audio/mpeg", "Cache-Control": "public, max-age=86400" } });
  } catch {
    return jsonResponse({ error: "tts_unavailable", message: "Speech service unavailable; the browser voice will be used." }, 502);
  }
}
