import { authorizedBot, handleUpdate } from "@/lib/bridge/telegram";
import { BridgeError, readJson } from "@/lib/bridge/server";

export async function POST(req: Request) {
  if (!authorizedBot(req.headers.get("x-telegram-bot-api-secret-token"))) {
    return Response.json({}, {status:403});
  }
  try {
    return Response.json(handleUpdate(await readJson(req)));
  } catch (error) {
    // Acknowledge unsupported messages without asking Telegram to replay them.
    const status = error instanceof BridgeError ? (error.status === 429 ? 429 : 200) : 500;
    return Response.json({}, {status});
  }
}
