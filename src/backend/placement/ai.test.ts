import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { openAIText } from "../openai";
import { generateJson } from "./ai";
import { extractMaterial } from "./extract";
import { generatePaper, generatePracticePaper } from "./generator";
import { reviewExam } from "./reviewer";
import { collectExamMaterial } from "./search";

vi.mock("server-only", () => ({}));
vi.mock("../openai", () => ({ openAIText: vi.fn() }));

const openAI = vi.mocked(openAIText);
const request = { systemInstruction: "Review", prompt: "Question", schema: { type: "object" } };
const result = (value: unknown) => ({ text: JSON.stringify(value), model: "mock", sources: [] });

beforeEach(() => {
  vi.stubEnv("OPENAI_API_KEY", "openai-test");
  vi.stubEnv("GEMINI_API_KEY", "gemini-test");
  vi.stubEnv("SERPER_API_KEY", "serper-test");
  vi.stubGlobal("fetch", vi.fn());
});

afterEach(() => {
  openAI.mockReset();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

test("a generic placement exam name does not match an unrelated company corpus", async () => {
  vi.stubEnv("OPENAI_API_KEY", "");
  vi.stubEnv("GEMINI_API_KEY", "");
  vi.stubEnv("SERPER_API_KEY", "");
  const material = await collectExamMaterial("Example Company placement aptitude");
  expect(material.sources.map(({ kind }) => kind)).toEqual(["fallback"]);
  await expect(extractMaterial("Example Company placement aptitude", material, true)).rejects.toThrow(/company syllabus/);
});

test("a practice paper preserves section membership and reports the size of an offline set", async () => {
  vi.stubEnv("OPENAI_API_KEY", "");
  vi.stubEnv("GEMINI_API_KEY", "");
  const sections = [
    { name: "Math", topics: ["Arithmetic"], questionCount: 3, marksPerQuestion: 2 },
    { name: "English", topics: ["Grammar"], questionCount: 3, marksPerQuestion: 1 },
  ];
  const paper = await generatePracticePaper("Infosys", { sections, totalQuestions: 6, durationMinutes: 60 }, [
    { topic: "Verbal", questionText: "Choose the correct word.", options: ["a", "b"], answer: 0, difficulty: "easy", sourceType: "seed" },
    { topic: "Arithmetic", questionText: "What is 2 + 3?", options: ["4", "5"], answer: 1, difficulty: "easy", sourceType: "seed" },
  ]);
  expect(paper.sections.map(({ questionCount }) => questionCount)).toEqual([1, 1]);
  expect(paper.items.map(({ question, marks }) => [question.topic, marks])).toEqual([["Arithmetic", 2], ["Verbal", 1]]);
  expect(paper).toMatchObject({ durationMinutes: 20, totalMarks: 3, usedAiFill: false, description: expect.stringContaining("Short practice paper") });
});

test("uses OpenAI citations, extraction, review and gap filling even with other providers configured", async () => {
  const citation = { title: "Sample paper", url: "https://example.org/exam" };
  const section = { name: "Maths", topics: ["Arithmetic"], questionCount: 2, marksPerQuestion: 1 };
  const blueprint = { sections: [section], durationMinutes: 20, totalQuestions: 2 };
  const question = { topic: "Arithmetic", questionText: "What is 2 + 2?", options: ["3", "4"], answerIndex: 1 };
  openAI
    .mockResolvedValueOnce({ text: "Sample material", model: "mock", sources: [citation] })
    .mockResolvedValueOnce(result({ ...blueprint, questions: [{ ...question, difficulty: "easy" }] }))
    .mockResolvedValueOnce(result({ summary: "Review complete", blueprint }))
    .mockResolvedValueOnce(result({ questions: [{ ...question, questionText: "What is 2 × 2?" }] }));

  const material = await collectExamMaterial("Sample");
  expect(material).toEqual({ sources: [{ ...citation, kind: "web" }], passages: ["Sample material"], usedCorpus: false });
  const { pattern, questions } = await extractMaterial("Sample", material);
  expect(questions[0]).toMatchObject({ questionText: question.questionText, answer: 1, sourceType: "pyq" });
  const review = await reviewExam("Sample", pattern, questions);
  expect(review.insights.summary).toBe("Review complete");
  const paper = await generatePaper("Sample", review.blueprint, questions);
  expect(paper.items.map(({ question }) => question.sourceType)).toEqual(["pyq", "ai"]);
  expect(openAI).toHaveBeenCalledTimes(4);
  expect(openAI.mock.calls[0][0]).toMatchObject({ webSearch: true, input: expect.stringContaining("Sample") });
  for (const [call] of openAI.mock.calls.slice(1)) {
    expect(call.schema).toMatchObject({ type: "object" });
    expect(call.webSearch).toBeFalsy();
  }
  expect(fetch).not.toHaveBeenCalled();
});

test("falls back locally on uncited search, malformed output or OpenAI errors", async () => {
  openAI
    .mockResolvedValueOnce({ text: "Unverified", model: "mock", sources: [] })
    .mockResolvedValueOnce({ text: "invalid", model: "mock", sources: [] })
    .mockRejectedValueOnce(new Error("offline"));
  const material = await collectExamMaterial("TCS NQT");
  expect(material.usedCorpus).toBe(true);
  const { pattern, questions } = await extractMaterial("TCS NQT", material);
  const review = await reviewExam("TCS NQT", pattern, questions);
  expect(review.insights.summary).toContain("Heuristic review");
  expect(await generateJson(request)).toEqual({ data: null, rejection: "http-error" });
  expect(fetch).not.toHaveBeenCalled();
});

test("retains Gemini without an OpenAI key and the offline path without any provider", async () => {
  vi.stubEnv("OPENAI_API_KEY", undefined);
  vi.mocked(fetch).mockResolvedValueOnce(Response.json({
    candidates: [{ content: { parts: [{ text: '{"ok":true}' }] } }],
  }));
  expect((await generateJson(request)).data).toEqual({ ok: true });
  vi.stubEnv("GEMINI_API_KEY", undefined);
  vi.stubEnv("SERPER_API_KEY", undefined);
  expect(await generateJson(request)).toEqual({ data: null, rejection: "disabled" });
  expect((await collectExamMaterial("TCS NQT")).usedCorpus).toBe(true);
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(openAI).not.toHaveBeenCalled();
});
