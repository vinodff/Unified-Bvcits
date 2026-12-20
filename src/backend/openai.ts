import "server-only";

type Schema = Record<string, unknown>;

// Responses strict mode requires closed objects with every field present.
// Existing optional fields use null to distinguish missing evidence from a guess.
function strictSchema(schema: Schema): Schema {
  if (schema.type === "array") return { ...schema, items: strictSchema(schema.items as Schema) };
  if (schema.type !== "object") return schema;
  const fields = schema.properties as Record<string, Schema>;
  const required = new Set((schema.required ?? []) as string[]);
  const properties = Object.fromEntries(Object.entries(fields).map(([name, value]) => {
    const field = strictSchema(value);
    return [name, required.has(name) ? field : { anyOf: [field, { type: "null" }] }];
  }));
  return { ...schema, properties, required: Object.keys(fields), additionalProperties: false };
}

export const openAIModel = () => process.env.OPENAI_MODEL || "gpt-4.1-mini";

export async function openAIRequest(
  endpoint: "responses" | "images/generations" | "images/edits" | "audio/speech",
  body: Record<string, unknown> | FormData,
  timeoutMs: number,
): Promise<Response> {
  const key = process.env.OPENAI_API_KEY;
  if (!key) throw new Error("OpenAI is not configured");
  const base = (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/+$/, "");
  const multipart = body instanceof FormData;
  const response = await fetch(`${base}/${endpoint}`, {
    method: "POST",
    cache: "no-store",
    redirect: "error",
    headers: { Authorization: `Bearer ${key}`, ...(!multipart && { "Content-Type": "application/json" }) },
    body: multipart ? body : JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) {
    // Provider error bodies can contain fragments of credentials or private input.
    await response.body?.cancel();
    throw new Error(`OpenAI ${endpoint} returned HTTP ${response.status}`);
  }
  return response;
}

interface TextRequest {
  instructions?: string;
  input: string;
  schema?: Schema;
  webSearch?: boolean;
  timeoutMs?: number;
  maxTokens?: number;
}

interface OutputPart {
  type: string;
  text?: string;
  annotations?: { type: string; url?: string; title?: string }[];
}

export async function openAIText(options: TextRequest) {
  const model = openAIModel();
  const response = await openAIRequest("responses", {
    model,
    store: false,
    instructions: options.instructions,
    input: options.input,
    max_output_tokens: options.maxTokens ?? 1200,
    ...(options.webSearch && {
      tools: [{ type: "web_search", search_context_size: "low" }],
      tool_choice: "required", max_tool_calls: 1,
    }),
    ...(options.schema && {
      text: { format: { type: "json_schema", name: "result", schema: strictSchema(options.schema), strict: true } },
    }),
  }, options.timeoutMs ?? 25_000);
  const data = await response.json() as {
    status: string;
    output?: { type: string; content?: OutputPart[] }[];
  };
  if (data.status !== "completed") throw new Error("OpenAI response incomplete");
  const parts = (data.output ?? []).flatMap(item => item.type === "message" ? item.content ?? [] : [])
    .filter(part => part.type === "output_text");
  const text = parts.map(part => part.text).join("").trim();
  if (!text) throw new Error("No usable OpenAI response");
  // A generated URL in prose is never a search result.
  const citations = new Map<string, string>();
  for (const part of parts) {
    for (const annotation of part.annotations ?? []) {
      const { url, title, type } = annotation;
      if (type !== "url_citation" || !url || !URL.canParse(url)) continue;
      const parsed = new URL(url);
      if (parsed.protocol !== "https:" || parsed.username || parsed.password || parsed.port) continue;
      parsed.searchParams.delete("utm_source");
      citations.set(parsed.href, title || parsed.hostname);
    }
  }
  const sources = [...citations].map(([url, title]) => ({ url, title }));
  return { text, model, sources };
}
