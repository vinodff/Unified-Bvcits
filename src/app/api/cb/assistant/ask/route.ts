import { apiRoute } from "@/backend/campusbridge/api";
import { answerQuestion } from "@/backend/campusbridge/assistant/answer";
import { askSchema } from "@/backend/campusbridge/validation";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Public (prospective students ask too), so it is rate-limited per IP: 20/min. */
export const POST = apiRoute({ access: "public", rateLimit: "assistant", body: askSchema }, async ({ db, body }) => ({
  answer: await answerQuestion(db, body.question, { lang: body.lang, budgetMs: 4_000 }),
}));
