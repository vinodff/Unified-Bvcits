import "server-only";

import { openAIText } from "../openai";
import { generateJson as generateGeminiJson, type JsonRequest, type JsonResult } from "./gemini";

/** Keep extraction, review and gap filling on the same provider for a run. */
export async function generateJson<T>(request: JsonRequest): Promise<JsonResult<T>> {
  if (!process.env.OPENAI_API_KEY?.trim()) return generateGeminiJson<T>(request);

  try {
    const { text, model } = await openAIText({
      instructions: request.systemInstruction,
      input: request.prompt,
      schema: request.schema,
      timeoutMs: 90_000,
      maxTokens: 16_000,
    });
    if (!text.trim()) return { data: null, rejection: "empty", model };
    try {
      return { data: JSON.parse(text) as T, model };
    } catch {
      return { data: null, rejection: "invalid-json", model };
    }
  } catch (error) {
    // The caller has a local fallback. Don't forward the material to a second provider.
    console.warn("[placement-ai] OpenAI request failed:", error instanceof Error ? error.message : error);
    const timeout = error instanceof Error && (error.name === "AbortError" || error.name === "TimeoutError");
    return { data: null, rejection: timeout ? "timeout" : "http-error" };
  }
}
