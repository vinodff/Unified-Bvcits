import { describe, expect, it } from "vitest";
import { processQuery } from "@/shared/campus-agent/engine";
import type { ConversationContext } from "@/shared/campus-agent/types";
import { isCampusLink, readAnswer } from "./answers";

function ask(question: string, previous?: ConversationContext) {
  const { reply, context } = processQuery(question, previous);
  return { ...reply, context };
}

describe("CampusBridge assistant", () => {
  it("uses the department from a previous turn and keeps both languages", () => {
    const fees = ask("ఫీజు ఎంత?", ask("MBA faculty").context);
    for (const language of ["en", "te"] as const) {
      const answer = readAnswer(fees, language);
      expect(answer.body).toContain("MBA");
      expect(answer.links.has("/admissions")).toBe(true);
      expect(answer.speech).toContain("MBA");
    }
  });

  it("uses the exact source answer if the model rephrases it", () => {
    const fees = ask("MBA fees");
    const answer = readAnswer({
      ...fees,
      detailEnglish: fees.replyEnglish,
      replyEnglish: "Unverified prose",
      spokenEnglish: "Unverified prose",
    }, "en");
    expect(answer.body).toContain("MBA");
    expect(answer.speech).not.toContain("Unverified");
  });

  it("extracts examination links from navigation cards", () => {
    const { links } = readAnswer(ask("Exam results"), "en");
    expect(links.has("https://bvcits.edu.in/examinations/autonomous/")).toBe(true);
    expect(links.has("https://bvcits.edu.in/examinations/jntuk/")).toBe(true);
  });

  it.each(["qwertyasdf", "book appointment"])("directs %s to the office", (query) => {
    const answer = readAnswer(ask(query), "en");
    expect(answer.body).toContain("office");
    expect(answer.links.has("/contact-us")).toBe(true);
    expect(answer.speech).not.toContain("book it");
  });

  it.each(["//another.site", "javascript:alert(1)", "/departments/../../admin", "https://bvcits.edu.in.evil.test/", "tel:12345"])
    ("blocks off-catalog destinations such as %s", (url) => expect(isCampusLink(url)).toBe(false));
});
