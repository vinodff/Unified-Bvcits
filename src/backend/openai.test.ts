import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { readFile } from "node:fs/promises";
import sharp from "sharp";
import { openAIText } from "./openai";
import { DEFAULT_BRAND } from "./marketing/brand";
import { generateStudioArtwork } from "./marketing/providers/studio-image";

vi.mock("server-only", () => ({}));
const request = vi.fn();
beforeEach(() => {
  vi.stubEnv("OPENAI_API_KEY", "test-value");
  vi.stubEnv("OPENAI_BASE_URL", "https://api.openai.com/v1");
  vi.stubGlobal("fetch", request);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  request.mockReset();
});

function result(annotations: unknown[] = []) {
  return Response.json({
    status: "completed",
    output: [{ type: "message", content: [{ type: "output_text", text: "OK", annotations }] }],
  });
}

it("uses grounded HTTPS citations and caps web searches", async () => {
  request.mockResolvedValue(result([
    { type: "url_citation", url: "https://unstop.com/job?utm_source=test", title: "Internship" },
    { type: "url_citation", url: "javascript:bad" },
    { type: "url_citation", url: "https://user:pass@example.org" },
  ]));
  const response = await openAIText({ input: "search", webSearch: true });
  expect(response.sources).toEqual([{ url: "https://unstop.com/job", title: "Internship" }]);
  const [url, init] = request.mock.calls[0];
  expect(url).toBe("https://api.openai.com/v1/responses");
  expect(init.redirect).toBe("error");
  expect(JSON.parse(init.body)).toMatchObject({ store: false, max_tool_calls: 1 });
  expect(init.body).not.toContain("test-value");
});

it("turns optional fields in nested schemas into required nullable values", async () => {
  request.mockResolvedValue(result());
  await openAIText({ input: "extract", schema: {
    type: "object", required: ["items"], properties: { items: { type: "array", items: {
      type: "object", properties: { date: { type: "string" } },
    } } },
  } });
  const schema = JSON.parse(request.mock.calls[0][1].body).text.format.schema;
  expect(schema.properties.items.items).toEqual({
    type: "object", required: ["date"], additionalProperties: false,
    properties: { date: { anyOf: [{ type: "string" }, { type: "null" }] } },
  });
});

it("does not echo upstream errors or submit with a missing key", async () => {
  request.mockResolvedValue(new Response("sensitive error detail", { status: 401 }));
  await expect(openAIText({ input: "test" })).rejects.toThrow(/^OpenAI responses returned HTTP 401$/);
  vi.stubEnv("OPENAI_API_KEY", "");
  await expect(openAIText({ input: "test" })).rejects.toThrow("not configured");
  expect(request).toHaveBeenCalledTimes(1);
});

it("requests one blog background and decodes the returned bytes without publishing", async () => {
  const { generateImagenImage } = await import("./marketing/blog/agents/image-agent");
  const bytes = Buffer.from("sample image response");
  request.mockResolvedValue(Response.json({ data: [{ b64_json: bytes.toString("base64") }] }));
  expect(await generateImagenImage("An abstract background")).toEqual(bytes);
  expect(request.mock.calls[0][0]).toBe("https://api.openai.com/v1/images/generations");
  expect(JSON.parse(request.mock.calls[0][1].body)).toMatchObject({ n: 1, prompt: "An abstract background" });
});

it("sends the original crest, event photos and college palette to the OpenAI image editor", async () => {
  vi.stubEnv("MARKETING_IMAGE_MODEL", "gpt-image-2.6-flare");
  const photo = await sharp({ create: { width: 50, height: 50, channels: 3, background: "#125060" } }).jpeg().toBuffer();
  request.mockResolvedValue(Response.json({ data: [{ b64_json: photo.toString("base64") }] }));

  const result = await generateStudioArtwork([photo, photo], DEFAULT_BRAND.colors, "Example workshop");
  expect(result.model).toBe("gpt-image-2.6-flare");
  expect(await sharp(result.artwork).metadata()).toMatchObject({ format: "jpeg", width: 50 });
  expect(request).toHaveBeenCalledTimes(1);
  const [url, init] = request.mock.calls[0];
  expect(url).toBe("https://api.openai.com/v1/images/edits");
  expect(init.headers).not.toHaveProperty("Content-Type");
  const form = init.body as FormData;
  expect(form.get("prompt")).toContain(DEFAULT_BRAND.colors.gold);
  expect(form.get("prompt")).toContain(DEFAULT_BRAND.colors.ivory);
  const files = form.getAll("image[]") as File[];
  expect(files.map(file => [file.name, file.type])).toEqual([
    ["bvcits-crest.png", "image/png"], ["event-photo-1.jpg", "image/jpeg"], ["event-photo-2.jpg", "image/jpeg"],
  ]);
  expect(Buffer.from(await files[0].arrayBuffer())).toEqual(await readFile(`public${DEFAULT_BRAND.logoPath}`));
  expect(Buffer.from(await files[1].arrayBuffer())).toEqual(photo);
});
