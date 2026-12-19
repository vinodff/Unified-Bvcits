import { processQuery } from "@/shared/campus-agent/engine";
import type { ActionCard, ConversationContext, QuickReply, Topic } from "@/shared/campus-agent/types";
import { answerCampus, type CampusAnswer } from "./ask";
import type { Lang } from "./shared";
import { findCampusRecords, followUpCampusRecord, isPrivateCampusQuestion, readCampusRecords } from "./directory-answer";

/**
 * One answer for the campus chat assistant (web) — the same records the Telegram bot uses.
 *
 * The verified engine (answerCampus) decides what is true: it answers only from the
 * college records, cites the record, and hands off to the right office when it cannot
 * verify something. The conversational engine supplies what makes the chat pleasant —
 * call buttons, fee and bus cards, follow-up chips — but only when it is about the same
 * thing as the verified answer, so a card can never contradict the answer above it.
 */
export interface AssistantAnswer {
  topic: Topic;
  /** Only the campus map resolver can supply a navigation instruction. */
  mapHref?: string | null;
  replyTelugu: string;
  replyEnglish: string;
  replyHindi: string;
  /** The conversational engine's richer reply (links, phone buttons) when it agrees. */
  detailTelugu?: string;
  detailEnglish?: string;
  spokenTelugu: string;
  spokenEnglish: string;
  spokenHindi: string;
  actionCards: ActionCard[];
  quickReplies: QuickReply[];
  isFallback: boolean;
  citations: { title: string; url: string }[];
  handoff?: { office: string; phone: string; email: string };
  context: ConversationContext;
  /** True when the college records answered the question directly. */
  verified: boolean;
}

const SECTION_TOPICS: Record<string, Topic[]> = {
  fees: ["fees", "hostel"],
  transport: ["transport"],
  placements: ["placements"],
  departments: ["intake", "faculty", "hod_contact", "syllabus", "courses"],
  college: ["contact", "admissions", "location", "accreditation"],
};

function section(answer: CampusAnswer) {
  return answer.citations[0]?.url.split("#")[1] ?? "";
}

function feeShown(cards: ActionCard[]) {
  const card = cards.find(item => item.type === "fee_breakdown");
  const fee = card ? String((card.payload as { convenorFee?: unknown }).convenorFee ?? "") : "";
  return fee.split(" /")[0].trim();
}

export function answerAssistant(query: string, language: Lang, context: ConversationContext): AssistantAnswer {
  const directoryIds = findCampusRecords(query);
  const followUp = directoryIds.length ? undefined : followUpCampusRecord(query, context.lastDirectoryRecord);
  if (followUp) directoryIds.push(followUp);
  const directory = readCampusRecords(directoryIds);
  if (directory) {
    const { en, te, hi, citations } = directory;
    return {
      topic: "contact",
      replyEnglish: en, replyTelugu: te, replyHindi: hi,
      spokenEnglish: en, spokenTelugu: te, spokenHindi: hi,
      actionCards: [], quickReplies: [],
      isFallback: false, verified: true,
      citations,
      context: { turnCount: context.turnCount + 1, lastDirectoryRecord: directoryIds.length === 1 ? directoryIds[0] : undefined },
    };
  }
  const { reply, context: next } = processQuery(query, context);
  delete next.lastDirectoryRecord;
  if ("mapHref" in reply) {
    return { ...reply, verified: false, citations: [{ title: "BVCITS Campus Map", url: reply.mapHref ?? "/campus-map" }] };
  }
  const te = answerCampus(query, "te"), en = answerCampus(query, "en"), hi = answerCampus(query, "hi");
  const chosen = language === "te" ? te : language === "hi" ? hi : en;

  if (!chosen.handoff) {
    // A fee card names one programme, so it must be the programme the records answered.
    const fee = feeShown(reply.actionCards);
    const agrees = (SECTION_TOPICS[section(chosen)] ?? []).includes(reply.topic) &&
      (reply.topic !== "fees" || (Boolean(fee) && en.answer.includes(fee)));
    return {
      topic: reply.topic,
      replyTelugu: te.answer, replyEnglish: en.answer, replyHindi: hi.answer,
      detailTelugu: agrees ? reply.replyTelugu : undefined,
      detailEnglish: agrees ? reply.replyEnglish : undefined,
      spokenTelugu: te.answer, spokenEnglish: en.answer, spokenHindi: hi.answer,
      actionCards: agrees ? reply.actionCards : [],
      quickReplies: reply.quickReplies,
      isFallback: false,
      citations: chosen.citations,
      context: next,
      verified: true,
    };
  }

  // The records could not verify an answer. Keep the conversational reply when it has
  // one (for example, where results are published), and always offer the right office.
  const useAgent = !reply.isFallback && !isPrivateCampusQuestion(query);
  return {
    topic: reply.topic,
    replyTelugu: useAgent ? reply.replyTelugu : te.answer,
    replyEnglish: useAgent ? reply.replyEnglish : en.answer,
    replyHindi: hi.answer,
    spokenTelugu: useAgent ? reply.spokenTelugu : te.answer,
    spokenEnglish: useAgent ? reply.spokenEnglish : en.answer,
    spokenHindi: hi.answer,
    actionCards: useAgent ? reply.actionCards : [],
    quickReplies: reply.quickReplies,
    isFallback: !useAgent,
    citations: chosen.citations,
    handoff: chosen.handoff,
    context: next,
    verified: false,
  };
}

/** The text shown for one language. */
export function shownReply(answer: AssistantAnswer, language: Lang) {
  return language === "te" ? answer.replyTelugu : language === "hi" ? answer.replyHindi : answer.replyEnglish;
}
