import { answerCampus } from "@/shared/bridge/ask";
import { bridgeApi, bridgeLang } from "@/backend/bridge/server";
import { BridgeError } from "@/shared/bridge/shared";

export async function POST(request: Request) {
  return bridgeApi(request, null, async (_, body) => {
    if (typeof body.query !== "string" || body.query.length > 400 || !/\p{L}/u.test(body.query)) {
      throw new BridgeError(400, "Enter a question of up to 400 characters.");
    }
    // Answer in the script the question was written in. The page language only
    // decides for Latin-script questions, so "CSE HOD ఎవరు?" gets a Telugu reply.
    const scriptLang = /\p{Script=Telugu}/u.test(body.query) ? "te" : /\p{Script=Devanagari}/u.test(body.query) ? "hi" : null;
    const lang = scriptLang ?? body.lang ?? await bridgeLang();
    if (lang !== "te" && lang !== "hi" && lang !== "en") throw new BridgeError(400, "Unsupported language.");
    return answerCampus(body.query, lang);
  });
}
