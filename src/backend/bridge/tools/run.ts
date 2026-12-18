"use server";

import { extractFactsFromMessage, detectMissingFields, buildQuestions } from "@/backend/marketing/agents/context-agent";
import { factsToRecord, fallbackStrategy } from "@/backend/marketing/agents/strategy-agent";
import { fallbackOutline } from "@/backend/marketing/blog/agents/outline-agent";
import { adminTopic } from "@/backend/marketing/blog/agents/topic-scout";
import { PREFERRED_INTERNAL_LINKS, relevantInternalLinks } from "@/backend/marketing/blog/college-context";
import { findCorpusExam } from "@/backend/placement/corpus";
import { profiles, type Tool } from "@/shared/bridge/tools/model";
import { sampleMatches } from "./opportunities";

function editorialPlan(title: string) {
  const links = relevantInternalLinks(title, 2);
  const topic = adminTopic(title, { by: "Preview" });
  const focus = PREFERRED_INTERNAL_LINKS.find((item) => item.href === links[0].href);
  const angle = {
    "Placements Cell": "Show a practice interview, a project example and one question to ask a recruiter.",
    "Admissions": "Explain what to check before applying, where to find eligibility rules and which documents to gather.",
    "Departments": "Compare coursework, a typical lab assignment and a final project.",
    "For Students": "Walk through a realistic week and a common problem a student might face.",
    "For Parents": "List the questions families can ask and where the campus publishes its answers.",
  }[links[0].label];
  const onTopic = focus?.topics.some((item) => title.toLowerCase().includes(item));
  const outline = fallbackOutline({
    ...topic,
    primaryKeyword: title,
    angle: (onTopic && angle) || `Walk through one student's experience with “${title}”.`,
  }, links);
  return {
    title, links,
    sections: outline.sections.map(({ heading, brief, targetWords }) => ({
      heading, targetWords, brief: brief.replace("The substance of the article: ", ""),
    })),
  };
}

function campaignPlan(input: string) {
  const { facts } = extractFactsFromMessage(input, []);
  const fields = factsToRecord(facts);
  const strategy = fallbackStrategy({ ...fields, title: fields.title || input }, "event");
  const missing = buildQuestions(detectMissingFields(facts, "event"));
  return {
    title: strategy.primaryMessage,
    when: [fields.date, fields.venue].filter(Boolean).join(" · "),
    missing,
    channels: (["linkedin", "whatsapp", "instagram"] as const).map((name) => ({
      name, time: strategy.recommendedTimes[name],
    })),
  };
}

// No database access, web requests, or model calls. Nothing supplied here
// can reach the campaign publisher, grading records, or a live student feed.
export async function runPreview(agent: Exclude<Tool, "resume">, raw: string, profile: number) {
  if (typeof raw !== "string" || !raw.trim() || raw.length > 600) return null;
  const input = raw.trim();
  switch (agent) {
    case "opportunities": {
      if (!Number.isInteger(profile) || !profiles[profile]) return null;
      return { agent, matches: sampleMatches(profiles[profile].department, input, new Date()) } as const;
    }
    case "exams": {
      const exam = findCorpusExam(input);
      if (!exam) return null;
      // Only seed practice questions are returned. Official exam attempts
      // never expose answer keys to the browser.
      const questions = exam.questions.filter((q, i, bank) =>
        bank.findIndex((other) => other.topic === q.topic) === i
      ).slice(0, 3);
      return { agent, questions } as const;
    }
    case "blog":
      return { agent, ...editorialPlan(input) } as const;
    case "marketing":
      return { agent, ...campaignPlan(input) } as const;
    default:
      return null;
  }
}
