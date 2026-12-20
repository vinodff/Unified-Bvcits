import { describe, expect, it, vi } from "vitest";
import { reviewAnswer, reviewDecision, type Decision } from "../../../integrations/mock-interview/src/aiInterview";
import { conversationRequest, needsTranscriptReview } from "../../../integrations/mock-interview/src/dialogue";
import type { AnswerReview, InterviewContext, Turn } from "../../../integrations/mock-interview/src/interview";
import { requestReview } from "../../../integrations/mock-interview/src/api";

vi.mock("../../../integrations/mock-interview/src/api", () => ({ requestReview: vi.fn() }));
vi.mock("../../../integrations/mock-interview/src/hosting", () => ({ hosted: true }));

const context: InterviewContext = { name: "", role: "Software Engineer", resume: "", job: "Infosys" };
const review: AnswerReview = {
  verdict: "uncertain", communication: 2, technical: null, coding: null,
  rationale: "You described what changed.", improvement: "Explain how you checked the result.",
};
const generic: Decision = {
  review, question: "I see. Could you tell me more about that?", area: "technical", topic: "latency",
  followUp: true, closing: false,
};

function turn(answer: string, question = "What changed on that project?"): Turn {
  return { question, answer, plan: { id: "ai-2", area: "technical", topic: "latency", followUp: false } };
}

describe("interview follow-ups", () => {
  it("replaces a vague probe with one question about the candidate’s actual result", () => {
    const answer = turn("Our dashboard loaded twenty five percent faster.");
    const decision = reviewDecision([answer], generic);
    expect(decision.next?.text).toBe("How did you measure that twenty five percent change?");
    expect(decision.next?.plan.followUp).toBe(true);
    expect(decision.updated[0]).toMatchObject({ answer: answer.answer, review });
  });

  it("uses the corrected claim and avoids treating a negated result as an achievement", () => {
    const answer = turn("We made it 40% faster. I mean, it didn't get faster. We built a React dashboard.");
    expect(reviewDecision([answer], generic).next?.text).toBe("What part of the dashboard did you handle yourself?");
  });

  it("keeps a specific model question and skips metrics the student already explained", () => {
    const answer = turn("My dashboard loaded 25% faster. I measured it by comparing load times over a week.");
    const question = "What did you change in the dashboard to make it faster?";
    expect(reviewDecision([answer], { ...generic, question }).next?.text).toBe(question);
    expect(reviewDecision([answer], generic).next?.text).not.toContain("measure that 25%");
  });

  it("changes direction if the model repeats a clarified question with no new evidence", () => {
    const answer = { ...turn("It worked."), clarification: "What did you change?" };
    const decision = reviewDecision([answer], { ...generic, question: "I see. What did you change?" });
    expect(decision.next?.text).not.toContain("What did you change?");
    expect(decision.next?.plan.followUp).toBe(false);
  });

  it("does not assume a skill the student explicitly said they did not use", () => {
    const answer = turn("I didn't use Redis. We built a React dashboard.");
    const decision = reviewDecision([answer], { ...generic, question: "How did you use Redis?" });
    expect(decision.next?.text).toBe("What part of the dashboard did you handle yourself?");
    const updated = reviewDecision([turn("I haven't used React. I mean, I used React in a class project.")],
      { ...generic, question: "How did you use React?" });
    expect(updated.next?.text).toBe("How did you use React?");
  });

  it("keeps the evaluation but discards speech for wording that was replaced", async () => {
    vi.mocked(requestReview).mockResolvedValueOnce({ result: generic, audio: Promise.resolve(null) });
    const decision = await reviewAnswer(context, [turn("My dashboard loaded 25% faster.")], new AbortController().signal, true);
    expect(decision).toMatchObject({ next: { text: "How did you measure that 25% change?" }, audio: undefined });
  });
});

describe("candidate speech", () => {
  it("recognizes a request for plain English without intercepting a substantive answer", () => {
    expect(conversationRequest("Could you ask that question in plain English?")).toBe("clarify");
    expect(conversationRequest("The tester asked that question in plain English and I fixed the issue.")).toBeNull();
  });

  it("holds cut-off speech for review while accepting short and uncertain answers", () => {
    expect(needsTranscriptReview("I chose Python because.")).toBe(true);
    expect(needsTranscriptReview("I checked the logs, and then…")).toBe(true);
    expect(needsTranscriptReview("Python.")).toBe(false);
    expect(needsTranscriptReview("I don't know.")).toBe(false);
    expect(needsTranscriptReview("I used Python, for example.")).toBe(false);
  });
});
