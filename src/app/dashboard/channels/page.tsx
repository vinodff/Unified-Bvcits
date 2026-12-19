import { bridgeDb } from "@/backend/bridge/db";
import { collegeRoster } from "@/backend/bridge/college";
import { circularRevision } from "@/backend/bridge/circulars";
import { CircularRefresh } from "../circulars/refresh";
import { telegramLive } from "@/backend/bridge/telegram";
import { requireBridgePage, bridgeLang } from "@/backend/bridge/server";
import { tri, locale } from "@/shared/bridge/shared";
import { Console } from "./Console";
import { emailLive, mailCounts, recentMail } from "@/backend/bridge/email";

export default async function ChannelPage() {
  const actor = await requireBridgePage(["admin"]);
  const lang = await bridgeLang();
  const revision = circularRevision(actor);
  const t = (en:string,te:string,hi:string) => tri(lang,en,te,hi);
  const jobs = bridgeDb().prepare("SELECT * FROM bridge_jobs ORDER BY job").all();
  const outbox = bridgeDb().prepare("SELECT * FROM bridge_outbox ORDER BY created DESC LIMIT 50").all();
  const roster = collegeRoster();
  const direct = roster.length > 0 && emailLive() && telegramLive();
  const date = new Intl.DateTimeFormat(locale(lang),{timeZone:"Asia/Kolkata",dateStyle:"medium",timeStyle:"medium"});
  const jobLabels: Record<string,string> = {
    alerts:t("Deadline alerts","గడువు హెచ్చరికలు","अंतिम तिथि अलर्ट"),
    mail:t("Student emails","విద్యార్థి ఈమెయిళ్లు","विद्यार्थी ईमेल"),
    "publication-mail": t("Circular & announcement emails","సర్క్యులర్, ప్రకటన ఈమెయిళ్లు","परिपत्र और घोषणा ईमेल"),
    queue:t("Publication queue","ప్రచురణ క్యూ","प्रकाशन कतार"),
    feeds:t("Opportunity feeds","అవకాశాల మూలాలు","अवसर स्रोत"),
  };
  const sandbox = t("Sandbox","పరీక్ష","परीक्षण");
  const mail = recentMail(20);
  const counts = mailCounts();
  const kinds: Record<string,string> = {
    announcement:t("Announcement","ప్రకటన","घोषणा"), circular:t("Circular","సర్క్యులర్","परिपत्र"),
    match:t("New matches","కొత్త అవకాశాలు","नए मिलान"), deadline:t("Deadline reminder","గడువు గుర్తు","अंतिम तिथि अनुस्मारक"),
    test:t("Test","పరీక్ష","परीक्षण"),
  };
  return <div className="max-w-4xl space-y-5">
    <CircularRefresh revision={revision} />
    <h1 className="text-2xl font-bold">{t("Telegram, email & scheduler","టెలిగ్రామ్, ఈమెయిల్, షెడ్యూలర్","टेलीग्राम, ईमेल और शेड्यूलर")}</h1>
    <p>{telegramLive() ? t("Live delivery to configured department channels.","ఎంచుకున్న విభాగాలకు ప్రత్యక్ష ప్రసారం.","निर्धारित विभाग चैनलों में लाइव वितरण।") :
      t("Sandbox mode. Scheduled circulars appear here without sending messages to Telegram.",
      "పరీక్ష మోడ్. ప్రచురించిన సర్క్యులర్లు ఇక్కడ కనిపిస్తాయి. టెలిగ్రామ్‌కు పంపబడవు.",
      "परीक्षण मोड। परिपत्र यहाँ दिखते हैं। टेलीग्राम पर नहीं भेजे जाते।")}</p>
    <section className="grid gap-3 sm:grid-cols-3">
      {jobs.map(job => <div key={String(job.job)} className="space-y-2 rounded-xl border border-surface-border bg-white p-4">
        <h2 className="font-bold">{jobLabels[String(job.job)]}</h2>
        <div className="text-sm text-ink-soft">{date.format(new Date(String(job.ran_at)))} IST</div>
        {job.summary === "error" && <p className="text-red-800">{t("Check failed","తనిఖీ విఫలమైంది","जाँच विफल")}</p>}
        {(job.job==="alerts" || job.job==="mail") && job.summary !== "error" && <strong>{String(job.summary)}</strong>}
      </div>)}
      {!jobs.length && <p>{t("No checks yet.","ఇంకా తనిఖీలు లేవు.","अभी तक कोई जाँच नहीं।")}</p>}
    </section>
    <Console key={lang} lang={lang} />
    <section aria-labelledby="email-heading" className="space-y-3 rounded-2xl border border-surface-border bg-white p-5 shadow-card">
      <h2 id="email-heading" className="text-lg font-bold">{t("Email (Resend)","ఈమెయిల్ (Resend)","ईमेल (Resend)")}</h2>
      <p className="text-sm">{emailLive() ? (process.env.RESEND_API_KEY ? t("Live: announcements, circulars, matched opportunities and deadline reminders are emailed.",
        "ప్రత్యక్షం: ప్రకటనలు, సర్క్యులర్లు, సరిపోయే అవకాశాలు, గడువు గుర్తులు ఈమెయిల్‌లో పంపబడతాయి.",
        "लाइव: घोषणाएँ, परिपत्र, मेल खाते अवसर और अंतिम तिथि अनुस्मारक ईमेल किए जाते हैं।")
        : t("Live mode is on but RESEND_API_KEY is empty, so emails wait in the queue.",
          "ప్రత్యక్ష మోడ్ ఆన్‌లో ఉంది కానీ RESEND_API_KEY ఖాళీగా ఉంది, కాబట్టి ఈమెయిళ్లు క్యూలో ఉంటాయి.",
          "लाइव मोड चालू है पर RESEND_API_KEY खाली है, इसलिए ईमेल कतार में हैं।"))
        : t("Sandbox mode. Emails are recorded here and not sent.","పరీక్ష మోడ్. ఈమెయిళ్లు ఇక్కడ నమోదవుతాయి, పంపబడవు.","परीक्षण मोड। ईमेल यहाँ दर्ज होते हैं, भेजे नहीं जाते।")}
        {process.env.CAMPUS_EMAIL_REDIRECT ? " " + t("Demo emails go to one test inbox.",
          "డెమో ఈమెయిళ్లు ఒకే పరీక్ష ఇన్‌బాక్స్‌కు వెళ్తాయి.",
          "डेमो ईमेल एक परीक्षण इनबॉक्स में जाते हैं।") : ""}</p>
      {direct && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-950">
        {t("College recipients", "కళాశాల గ్రహీతలు", "कॉलेज प्राप्तकर्ता")} · {roster.length}
        {" · "}{[...new Set(roster.map(person => person.department))].join(", ")}.{" "}
        {t("Live department circulars go directly to each eligible college inbox, even with demo redirect on.",
          "డెమో దారి మళ్లింపు ఉన్నా, విభాగ సర్క్యులర్లు అర్హులైన వారి కళాశాల ఈమెయిళ్లకు నేరుగా వెళ్తాయి.",
          "डेमो रीडायरेक्ट चालू होने पर भी विभाग के प्रकाशित परिपत्र पात्र विद्यार्थियों के कॉलेज ईमेल पर सीधे जाते हैं।")}
      </p>}
      <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        {[[t("Sent","పంపినవి","भेजे गए"),counts.sent],[t("Queued","క్యూలో","कतार में"),counts.queued],
          [t("Failed","విఫలమైనవి","विफल"),counts.failed],[sandbox,counts.sandbox]].map(([label,value]) =>
          <div key={String(label)} className="rounded-lg border border-surface-border p-3"><dt className="text-ink-soft">{label}</dt><dd className="text-xl font-bold">{value}</dd></div>)}
      </dl>
      {!mail.length && <p className="text-sm">{t("No emails yet.","ఇంకా ఈమెయిళ్లు లేవు.","अभी कोई ईमेल नहीं।")}</p>}
      {mail.length > 0 && <ul className="divide-y divide-surface-border text-sm">
        {mail.map(row => <li key={row.key} className="py-2">
          <span className="font-semibold">{row.failed ? t("Failed","విఫలమైంది","विफल") : row.delivered ? (row.channel === "sandbox" ? sandbox : t("Sent","పంపబడింది","भेजा गया")) :
            row.attempts ? t("Retry pending","మళ్లీ ప్రయత్నించాలి","पुनः प्रयास लंबित") : t("Queued","వేచి ఉంది","कतार में")}</span>
          {" · "}{kinds[row.kind] ?? row.kind}
          {row.channel === "college" && " · " + t("Direct", "నేరుగా", "सीधे")}
          {" · "}{row.to}{" · "}{date.format(new Date(row.delivered || row.created))} IST
          <div className="break-words text-ink-soft">{row.subject}</div>
        </li>)}
      </ul>}
    </section>
    <h2 className="text-lg font-bold">{t("Recent deliveries","ఇటీవలి సందేశాలు","हाल के संदेश")}</h2>
    {!outbox.length && <p>{t("No publications in the queue yet.","ఇంకా ప్రచురణలు లేవు.","कतार खाली है।")}</p>}
    {outbox.map(row=><details key={String(row.key)} className="rounded-xl border border-surface-border bg-white p-4">
      <summary className="cursor-pointer font-semibold">
        {row.channel === "sandbox" ? sandbox : row.delivered ? "Telegram" : Number(row.attempts) ?
          t("Delivery pending","పంపిణీ పెండింగ్‌లో ఉంది","वितरण लंबित") : t("Queued","వేచి ఉంది","कतार में")}
        {" · "}{date.format(new Date(String(row.delivered || row.created)))} IST · {String(row.message).split("\n")[0]}
      </summary>
      <p className="mt-3 whitespace-pre-line text-sm">{String(row.message)}</p>
    </details>)}
  </div>;
}
