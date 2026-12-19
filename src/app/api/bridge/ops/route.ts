import { bridgeApi, BridgeError } from "@/backend/bridge/server";
import { getServiceClient } from "@/backend/auth/server";
import { audit, withinLimit } from "@/backend/bridge/db";
import { botReply } from "@/backend/bridge/telegram";
import { runQueue, syncReminders } from "@/backend/bridge/jobs";
import { appUrl, deliverMail, queueMail, renderMail } from "@/backend/bridge/email";
import { syncStudentMail } from "@/backend/bridge/notify";

export async function POST(request: Request) {
  return bridgeApi(request, ["admin"], async (actor, body) => {
    if (body.action === "preview") return { reply: botReply(body.query) };
    if (body.action === "testmail") {
      if (!withinLimit("testmail/"+actor.id,2)) throw new BridgeError(429,"Wait before sending another test.");
      const { data } = await getServiceClient().auth.admin.getUserById(actor.id);
      const to = data.user?.email;
      if (!to) throw new BridgeError(400,"Your account has no email address.");
      const now = new Date();
      const mail = renderMail({
        heading: "CampusBridge email is working",
        intro: ["This test was sent from the Telegram & scheduler page.",
          "Announcements, circulars, matched opportunities and deadline reminders use this same route."],
        action: { label: "Open CampusBridge", url: appUrl("/dashboard/channels") },
        footer: "Sent because an administrator pressed Send test email.",
      });
      const key = `test:${actor.id}:${now.getTime()}`;
      queueMail({ key, kind: "test", to, subject: "CampusBridge test email", ...mail }, now);
      audit(actor,"email.test","admin");
      const mailed = await deliverMail(now, undefined, key);
      return { mailed, queuedMail: 1 };
    }
    if (body.action !== "tick") throw new BridgeError(400,"Unknown action.");
    if (!withinLimit("queue/"+actor.id,4)) throw new BridgeError(429,"Wait before running again.");
    audit(actor,"scheduler.run","queue");
    const client = getServiceClient();
    const alerts = await syncReminders(client);
    const studentMail = await syncStudentMail(client);
    const queue = await runQueue(new Date(), client);
    return {...queue, alerts, queuedMail: queue.queuedMail + studentMail};
  });
}
