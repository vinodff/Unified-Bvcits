// Text generation for CampusBridge (circular drafting, Telugu/Hindi phrasing).
//
// Free tiers only: Gemini (GEMINI_API_KEY) first, Groq (GROQ_API_KEY) second.
// Every call has a hard time budget and returns null on ANY failure, so the
// caller's deterministic fallback always runs instead of the user waiting or
// seeing an error. The model never decides facts — callers pass grounded facts
// in and validate what comes back.

const GEMINI_ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models";
const GROQ_ENDPOINT = "https://api.groq.com/openai/v1/chat/completions";

export interface GenerateRequest {
  system: string;
  prompt: string;
  /** Hard budget for the whole call, across providers. */
  timeoutMs: number;
  json?: boolean;
  temperature?: number;
  maxTokens?: number;
}

export interface GenerateResult {
  text: string;
  provider: "gemini" | "groq";
  model: string;
}

export function llmConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY || process.env.GROQ_API_KEY);
}

function geminiModels(): string[] {
  const configured = process.env.CB_GEMINI_MODEL || process.env.GEMINI_MODEL;
  const list = configured ? configured.split(",").map((m) => m.trim()).filter(Boolean) : [];
  return list.length ? list : ["gemini-3.1-flash-lite", "gemini-3-flash-preview"];
}

async function withTimeout<T>(ms: number, run: (signal: AbortSignal) => Promise<T>): Promise<T | null> {
  if (ms <= 0) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await run(controller.signal);
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function callGemini(req: GenerateRequest, model: string, budget: number): Promise<GenerateResult | null> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return null;
  return withTimeout(budget, async (signal) => {
    const res = await fetch(`${GEMINI_ENDPOINT}/${model}:generateContent`, {
      method: "POST",
      signal,
      headers: { "Content-Type": "application/json", "X-goog-api-key": key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: req.system }] },
        contents: [{ role: "user", parts: [{ text: req.prompt }] }],
        generationConfig: {
          temperature: req.temperature ?? 0.4,
          maxOutputTokens: req.maxTokens ?? 1200,
          thinkingConfig: { thinkingBudget: 0 },
          ...(req.json ? { responseMimeType: "application/json" } : {}),
        },
      }),
    });
    if (!res.ok) return null;
    const payload = (await res.json()) as { candidates?: { finishReason?: string; content?: { parts?: { text?: string }[] } }[] };
    const cand = payload.candidates?.[0];
    if (cand?.finishReason === "MAX_TOKENS") return null;
    const text = (cand?.content?.parts ?? []).map((p) => p.text ?? "").join("").trim();
    return text ? { text, provider: "gemini" as const, model } : null;
  });
}

async function callGroq(req: GenerateRequest, budget: number): Promise<GenerateResult | null> {
  const key = process.env.GROQ_API_KEY;
  if (!key) return null;
  const model = process.env.CB_GROQ_MODEL || "llama-3.3-70b-versatile";
  return withTimeout(budget, async (signal) => {
    const res = await fetch(GROQ_ENDPOINT, {
      method: "POST",
      signal,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model,
        temperature: req.temperature ?? 0.4,
        max_tokens: req.maxTokens ?? 1200,
        messages: [
          { role: "system", content: req.system },
          { role: "user", content: req.prompt },
        ],
        ...(req.json ? { response_format: { type: "json_object" } } : {}),
      }),
    });
    if (!res.ok) return null;
    const payload = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    const text = payload.choices?.[0]?.message?.content?.trim() ?? "";
    return text ? { text, provider: "groq" as const, model } : null;
  });
}

/** Tries each configured provider inside one shared deadline. Never throws. */
export async function generate(req: GenerateRequest): Promise<GenerateResult | null> {
  const deadline = Date.now() + req.timeoutMs;
  for (const model of geminiModels()) {
    const remaining = deadline - Date.now();
    if (remaining < 800) return null;
    const result = await callGemini(req, model, remaining);
    if (result) return result;
    if (!process.env.GEMINI_API_KEY) break;
  }
  const remaining = deadline - Date.now();
  if (remaining < 800) return null;
  return callGroq(req, remaining);
}

/** Pulls the first JSON object out of a model reply (some models wrap it in ```json fences). */
export function parseJsonObject(text: string): Record<string, unknown> | null {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    const value = JSON.parse(text.slice(start, end + 1));
    return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
