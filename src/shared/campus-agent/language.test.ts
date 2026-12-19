import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/assistant/route";
import { GET } from "@/app/api/speech/telugu/route";
import { generateNaturalReply } from "@/backend/gemini";
import { generateEdgeTTS } from "@/backend/edge-tts-native";
import { assistantCookieLanguage, DEFAULT_VOICE_LANGUAGE } from "./language";
import { welcomeReply } from "./engine";

vi.mock("@/backend/gemini", () => ({
  isAssistantConfigured: () => true,
  generateNaturalReply: vi.fn(async () => ({ text: "Hello!" })),
}));
vi.mock("@/backend/edge-tts-native", () => ({ generateEdgeTTS: vi.fn(async () => Buffer.alloc(1024)) }));
vi.mock("@/backend/openai", () => ({ openAIRequest: vi.fn() }));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe("assistant language", () => {
  it.each(["", "other=te", "campus_lang=", "campus_lang=telugu", "other_campus_lang=hi", "campus_lang=en"])(
    "starts in English for cookie string %j", cookies => {
      expect(assistantCookieLanguage(cookies)).toBe("en");
    },
  );

  it.each(["te", "hi"])("respects a portal selection of %s", code => {
    expect(assistantCookieLanguage("other=1; campus_lang=" + code + "; theme=dark")).toBe(code);
  });

  it("greets and listens in English by default", () => {
    expect(welcomeReply().replyEnglish).toMatch(/^Hello!/);
    expect(welcomeReply().spokenEnglish).toMatch(/^Hello!/);
    expect(DEFAULT_VOICE_LANGUAGE).toBe("en-IN");
  });

  it.each([[undefined, "English"], ["invalid", "English"], ["te", "Telugu"], ["hi", "Hindi"]] as const)(
    "returns sourced text and speech for %s", async (language, expected) => {
      const response = await POST(new NextRequest("http://localhost/api/assistant", {
        method: "POST", body: JSON.stringify({ query: "B.Tech fees", language }),
      }));
      expect(response.status).toBe(200);
      const answer = await response.json();
      expect(answer.source).toBe("grounded");
      expect(answer["reply" + expected]).toContain("₹43,000");
      expect(answer["spoken" + expected]).toEqual(answer["reply" + expected]);
      expect(answer.citations[0].url).toBe("/campus-records#fees");
      expect(generateNaturalReply).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["", "en-IN", "rupees 100"],
    ["&lang=te-IN", "te-IN", "రూపాయలు 100"],
    ["&lang=hi", "hi-IN", "रुपये 100"],
  ])("uses matching speech and words with %s", async (params, locale, expected) => {
    vi.stubEnv("OPENAI_API_KEY", "");
    const response = await GET(new NextRequest("http://localhost/api/speech/telugu?text=₹100" + params));
    expect(response.status).toBe(200);
    expect(generateEdgeTTS).toHaveBeenCalledWith(expected, expect.stringContaining(locale), locale);
  });
});
