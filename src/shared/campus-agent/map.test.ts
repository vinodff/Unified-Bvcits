import { describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { POST } from "@/app/api/assistant/route";
import { answerAssistant } from "@/shared/bridge/assistant";
import { places } from "@/frontend/campus-map/campus";
import { processQuery } from "./engine";
import { campusMapAnswer } from "./map";
import { EMPTY_CONTEXT } from "./types";
import { generateNaturalReply } from "@/backend/gemini";

vi.mock("@/backend/gemini", () => ({ isAssistantConfigured: () => true, generateNaturalReply: vi.fn() }));

describe("campus navigation", () => {
  it.each(places)("links to the mapped entrance for $name", place => {
    const question = "Where is the " + place.name + "?";
    const href = "/campus-map?to=" + place.id + "&from=gps";
    const { reply } = processQuery(question);
    expect(reply).toMatchObject({ topic: "location", mapHref: href });
    expect(reply.actionCards[0]).toMatchObject({ type: "website_navigator", payload: { href } });
    const answer = answerAssistant(question, "en", EMPTY_CONTEXT);
    expect(answer.mapHref).toBe(href);
    expect(answer.replyEnglish).toContain(place.name);
    expect(answer.replyEnglish).toContain("approximate");
    expect(answer.verified).toBe(false);
  });

  it.each([
    ["Where is CSC?", "cse", "gps"],
    ["How can I get to C.S.E.?", "cse", "gps"],
    ["where is computer science and engineering", "cse", "gps"],
    ["Where is CSE from my current location?", "cse", "gps"],
    ["CSE from our location", "cse", "gps"],
    ["CSEకి ఎలా వెళ్లాలి?", "cse", "gps"],
    ["CSE block ekkada", "cse", "gps"],
    ["సీఎస్‌ఈ బ్లాక్ ఎక్కడ?", "cse", "gps"],
    ["సీఎస్సీ ఎక్కడ ఉంది?", "cse", "gps"],
    ["CSE कहाँ है?", "cse", "gps"],
    ["सीएसई कहाँ है?", "cse", "gps"],
    ["CSE from main gate", "cse", "gate"],
    ["Show directions to CSE from the canteen", "cse", "cafe"],
    ["From parking to CSE", "cse", "parking"],
    ["Bus parking to student parking", "parking", "bus"],
    ["From here to the cafeteria", "cafe", "gps"],
    ["గేటు నుండి క్యాంటీన్ కి దారి", "cafe", "gate"],
    ["गेट से कैंटीन तक का रास्ता", "cafe", "gate"],
    ["Where is the bus stop?", "bus", "gps"],
    ["Where is the campus bus stand?", "bus", "gps"],
    ["Directions to CSE", "cse", "gps"],
    ["Take me to CSE", "cse", "gps"],
    ["How do I get to CSE?", "cse", "gps"],
    ["Please show me the shortest way to CSE", "cse", "gps"],
    ["Take me to the cricket ground", "grounds", "gps"],
    ["Find the admin building", "admin", "gps"],
  ])("understands “%s”", (input, to, from) => {
    expect(campusMapAnswer(input, EMPTY_CONTEXT)?.mapHref).toBe(`/campus-map?to=${to}&from=${from}`);
  });

  it.each(["show me the 3D campus map", "open the campus map", "show me the map", "క్యాంపస్ మ్యాప్", "कॉलेज का नक्शा"])(
    "opens the overview for %s",
    query => expect(campusMapAnswer(query, EMPTY_CONTEXT)?.mapHref).toBe("/campus-map"),
  );

  it.each([
    "Where is CSE lab 202?", "Where is CSE on the second floor?", "Route to library from CSE",
    "How do I get to CSE from XYZ?", "Where is ECE?", "Where are CSE and the cafeteria?",
    "How do I get to CSE from CSE?", "CSE నుంచి లైబ్రరీకి దారి చెప్పండి",
    "Directions: XYZ to CSE", "Route: engineering annex to CSE",
    "Directions from my location to the engineering annex", "Directions to the engineering annex",
  ])("keeps the chat open instead of guessing a route for %s", query => {
    const answer = campusMapAnswer(query, EMPTY_CONTEXT);
    expect(answer?.mapHref).toBeNull();
    expect(answer?.actionCards[0]).toMatchObject({ payload: { href: "/campus-map" } });
  });

  it.each([
    "Where is the CSE syllabus?", "Where can I find CSE results?", "Where is the college?",
    "Where can I find CSE faculty details?", "Where do I apply for CSE?", "Where is CSE fee information?",
    "Which stops are on the Rajahmundry bus route?", "Where can I pay the bus fare?",
    "CSE HOD", "CSE admissions", "CSE", "How much is a seat in CSC?", "Tell me about computer science",
    "Where can I find the admin login?", "Show me CSE details", "Find the CSE curriculum",
    "CSE ఫీజు ఎక్కడ కట్టాలి", "CSE में कितनी सीटें हैं?", "Where can I find physics?",
  ])("preserves informational intent for %s", query => {
    expect(campusMapAnswer(query, EMPTY_CONTEXT)).toBeUndefined();
  });

  it("does not send directions to a language model or include raw text in links", async () => {
    for (const [query, href] of [
      ["Where is CSC? #test", "/campus-map?to=cse&from=gps"],
      ["Where is CSE lab?", null],
      ["Directions from my location to the engineering annex", null],
    ]) {
      const response = await POST(new NextRequest("http://localhost/api/assistant", {
        method: "POST", body: JSON.stringify({ query, language: "te", context: { turnCount: 2 } }),
      }));
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({
        source: "grounded", mapHref: href, topic: "location", context: { turnCount: 3 },
      });
    }
    expect(generateNaturalReply).not.toHaveBeenCalled();
  });

  it.each([
    "Where is Kakinada RTC bus stand?", "Where is Rajahmundry Kotipalli bus stand?",
    "Where is Palakollu bus stand?", "Where is the Kakinada bus stop?", "Directions to the Yanam bus stop",
  ])("keeps off-campus stops with the transport engine for %s", query => {
    expect(campusMapAnswer(query, EMPTY_CONTEXT)).toBeUndefined();
    const answer = answerAssistant(query, "en", EMPTY_CONTEXT);
    expect(answer.citations.some(source => source.url === "/campus-records#transport")).toBe(true);
  });
});
