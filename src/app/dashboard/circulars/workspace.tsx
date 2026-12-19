import Link from "next/link";
import { BookOpen, ClipboardCheck, History, Plus, CalendarClock } from "lucide-react";
import { notFound } from "next/navigation";
import { Listen } from "@/frontend/components/bridge/Listen";
import { bridgeLang, requireBridgePage } from "@/backend/bridge/server";
import { collegeRoster } from "@/backend/bridge/college";
import { emailLive } from "@/backend/bridge/email";
import { telegramLive } from "@/backend/bridge/telegram";
import { BridgeError, tri, type BridgeRole, type Lang } from "@/shared/bridge/shared";
import { circularDeliveries, circularHistory, circularRevision, listCirculars, listPublished, type Circular } from "@/backend/bridge/circulars";
import { CircularControls } from "./controls";
import { CircularRefresh } from "./refresh";
import { formatDate, historyLink, root, StageLabel, TelegramStatus } from "./summary";
import { HistoryList } from "./history/list";

type View = "published" | "request" | "create" | "review" | "history" | "schedule";
const access: Record<View, BridgeRole[]> = {
  published: ["student", "staff", "hod", "admin"],
  review: ["hod"], schedule: ["admin"],
  history: ["staff", "hod", "admin"],
  request: ["staff"], create: ["hod"],
};

const card = "min-w-0 space-y-4 rounded-2xl border border-surface-border bg-white p-4 shadow-card [overflow-wrap:anywhere] sm:p-6";

function Timeline({ rows, lang }: { rows: Circular[]; lang: Lang }) {
  const t = (en: string, te: string, hi: string) => tri(lang, en, te, hi);
  const events = {
    create: t("Created by HOD and sent to admin", "విభాగాధిపతి రాసి నిర్వాహకులకు పంపారు", "विभागाध्यक्ष ने बनाकर प्रशासक को भेजा"),
    request: t("Draft submitted", "ముసాయిదా సమర్పించారు", "मसौदा भेजा"),
    edit: t("Edited", "సవరించారు", "संपादित"),
    resubmit: t("Resubmitted", "మళ్లీ సమర్పించారు", "दोबारा भेजा"),
    approve: t("Approved", "ఆమోదించారు", "अनुमोदित"),
    reject: t("Rejected", "తిరస్కరించారు", "अस्वीकृत"),
    schedule: t("Scheduled", "సమయం నిర్ణయించారు", "समय तय किया"),
    publish: t("Published", "ప్రచురించారు", "प्रकाशित"),
  };
  return (
    <section className={card}>
      <h2 className="text-lg font-bold text-navy">{t("Revision history", "మార్పుల చరిత్ర", "संशोधन इतिहास")}</h2>
      <ol className="divide-y divide-stone-200">
        {rows.map(row => (
          <li key={row.version} className="space-y-2 py-3 first:pt-0">
            <p className="text-sm font-semibold text-ink">
              <span className="mr-2 inline-block rounded bg-amber-50 px-2 py-1 text-amber-900">#{row.version}</span>
              {events[row.action]} · {row.actorName === "scheduler" ? t("Scheduler", "షెడ్యూలర్", "समय सेवा") : row.actorName}
            </p>
            <p className="text-xs text-ink-soft">{formatDate(row.updatedAt, lang)}</p>
            {row.action === "schedule" && row.publishAt && <p className="text-sm">
              {t("Publish on", "ప్రచురణ సమయం", "प्रकाशन का समय")} · {formatDate(row.publishAt, lang)}
            </p>}
            {row.action === "reject" && <p className="text-sm text-red-800">{row.note}</p>}
            <details className="text-sm text-ink">
              <summary className="cursor-pointer font-medium underline underline-offset-4">{t("View copy", "ప్రతిని చూడండి", "प्रति देखें")}</summary>
              {row.action === "request" && <p className="mt-3 whitespace-pre-line bg-stone-50 p-3">
                <strong>{t("Request", "అభ్యర్థన", "अनुरोध")}</strong> · {row.note}
              </p>}
              <h3 className="my-2 font-semibold">{row.title}</h3>
              <p className="whitespace-pre-wrap">{row.body}</p>
            </details>
          </li>
        ))}
      </ol>
    </section>
  );
}

export async function CircularWorkspace({ view, id }: { view: View; id?: string }) {
  const actor = await requireBridgePage(access[view]);
  const lang = await bridgeLang();
  const t = (en: string, te: string, hi: string) => tri(lang, en, te, hi);
  const titles = {
    published: t("Published circulars", "ప్రచురించిన సర్క్యులర్లు", "प्रकाशित परिपत्र"),
    request: t("Request a circular", "సర్క్యులర్ కోరండి", "परिपत्र का अनुरोध"),
    create: t("Create circular", "సర్క్యులర్ రాయండి", "परिपत्र बनाएँ"),
    review: t("Review staff requests", "సిబ్బంది అభ్యర్థనల సమీక్ష", "कर्मचारियों के अनुरोध जाँचें"),
    schedule: t("Schedule publication", "ప్రచురణ సమయం", "प्रकाशन तय करें"),
    history: t("Circular history", "సర్క్యులర్ చరిత్ర", "परिपत्र इतिहास"),
  };
  const hints = {
    published: t("Read or listen to the notices students can see, newest first.", "విద్యార్థులకు అందిన నోటీసులను చదవండి లేదా వినండి. తాజావి ముందుగా ఉంటాయి.", "विद्यार्थियों के लिए प्रकाशित सूचनाएँ पढ़ें या सुनें। नई सूचनाएँ पहले दिखती हैं।"),
    create: t("Write a notice for your department. Preview the final copy and send it directly to the admin for publication.", "విభాగానికి నోటీసు రాయండి. తుది ప్రతిని చూసి ప్రచురణకు నేరుగా నిర్వాహకులకు పంపండి.", "विभाग की सूचना लिखें। अंतिम प्रति जाँचकर सीधे प्रशासक को प्रकाशन के लिए भेजें।"),
    request: t("Describe the notice. The draft will use the college format and go to your HOD for review.", "నోటీసు వివరాలు రాయండి. కళాశాల నమూనాలో ముసాయిదా మీ విభాగాధిపతికి వెళ్తుంది.", "विवरण लिखें। कॉलेज के प्रारूप में मसौदा समीक्षा के लिए आपके विभागाध्यक्ष को जाएगा।"),
    review: t("Edit pending staff drafts, approve them for admin publication or return them with a reason.", "పెండింగ్‌లో ఉన్న సిబ్బంది ముసాయిదాలను సవరించి ప్రచురణకు ఆమోదించండి లేదా కారణంతో తిరిగి పంపండి.", "लंबित मसौदे संपादित करें, प्रकाशन के लिए मंज़ूर करें या कारण सहित लौटाएँ।"),
    schedule: t("Publish HOD-approved notices now or schedule them. Publication queues Telegram and student email delivery.", "ఆమోదించిన సర్క్యులర్లను ఇప్పుడే ప్రచురించండి లేదా సమయం నిర్ణయించండి. ప్రచురణతో టెలిగ్రామ్, ఈమెయిల్ పంపిణీ మొదలవుతుంది.", "स्वीकृत सूचनाएँ अभी प्रकाशित करें या समय तय करें। प्रकाशन के बाद टेलीग्राम और ईमेल भेजे जाते हैं।"),
    history: t("Track each circular from the first draft to publication. Open a record to see who changed it and when.", "ముసాయిదా నుంచి ప్రచురణ వరకు స్థితిని, ఎవరు ఎప్పుడు మార్చారో చూడండి.", "मसौदे से प्रकाशन तक की स्थिति देखें। किसने कब बदलाव किया, जानने के लिए रिकॉर्ड खोलें।"),
  };
  const composing = view === "create" || view === "request";
  const tools = {
    published: { icon: BookOpen, label: t("Published", "ప్రచురించినవి", "प्रकाशित") },
    review: { icon: ClipboardCheck, label: t("Staff requests", "అభ్యర్థనలు", "कर्मचारी अनुरोध") },
    history: { icon: History, label: t("History", "చరిత్ర", "इतिहास") },
    schedule: { icon: CalendarClock, label: t("Publish & schedule", "ప్రచురణ", "प्रकाशन") },
    request: { icon: Plus, label: titles.request },
    create: { icon: Plus, label: titles.create },
  };
  const revision = circularRevision(actor);
  let history: Circular[] = [];
  if (id) {
    try {
      history = circularHistory(actor, id);
    } catch (error) {
      if (error instanceof BridgeError) notFound();
      throw error;
    }
  }
  const published = view === "published" ? listPublished(actor) : [];
  const drafts = id ? history.slice(0, 1)
    : composing || view === "published" ? []
    : listCirculars(actor, view);
  const detail = !!id || view !== "history";
  const roster = actor.role === "admin" && emailLive() && telegramLive() ? collegeRoster() : [];
  const deliveries = circularDeliveries(actor, [
    ...published.map(row => row.id),
    ...drafts.filter(row => row.stage === "published").map(row => row.id),
  ]);
  return (
    <div className="mx-auto max-w-5xl space-y-6" data-circular-view={view}>
      {!composing && <CircularRefresh revision={revision} />}
      {actor.role !== "student" && (
        <nav aria-label={t("Circular tools", "సర్క్యులర్ సాధనాలు", "परिपत्र उपकरण")} className="circular-tools">
          {(Object.keys(access) as View[]).filter(key => access[key].includes(actor.role)).map(key => {
            const { icon: Icon, label } = tools[key];
            return <Link key={key} href={key === "published" ? root : root + "/" + key}
              aria-current={key === view ? "page" : undefined} className={key === "request" || key === "create" ? "circular-new" : undefined}>
              <Icon aria-hidden size={17} />{label}
            </Link>;
          })}
        </nav>
      )}
      <div className="space-y-2">
        <h1 className="text-2xl font-bold text-navy">{titles[view]}</h1>
        {!id && <p className="text-sm text-ink-soft">{hints[view]}</p>}
        {id && <Link href={root + "/history"} className="inline-block text-sm font-semibold underline underline-offset-4">
          ← {t("All records","అన్ని రికార్డులు","सभी रिकॉर्ड")}
        </Link>}
      </div>
      {composing && <section className={card}>
        {actor.department ? (
          <>
            <p className="text-sm font-semibold text-ink">{t("Department", "విభాగం", "विभाग")} · {actor.department}</p>
            <CircularControls lang={lang} role={actor.role} />
          </>
        ) : <p>{t("Ask an administrator to assign your department.", "మీ విభాగాన్ని కేటాయించమని నిర్వాహకులను అడగండి.", "प्रशासक से अपना विभाग तय करवाएँ।")}</p>}
      </section>}
      {!composing && !drafts.length && !published.length && (
        <p className="rounded-2xl border border-dashed border-stone-300 bg-white p-6 text-sm text-ink-soft">
          {view === "review" ? t("No drafts awaiting review. New requests from your department’s staff will appear here.", "సిబ్బంది కొత్త అభ్యర్థనలు ఇక్కడ కనిపిస్తాయి. ప్రస్తుతం ఏవీ లేవు.", "अभी कोई लंबित मसौदा नहीं है। विभाग के नए अनुरोध यहाँ दिखेंगे।")
            : view === "schedule" ? t("No approved circulars waiting for publication.", "ప్రచురణ కోసం ఆమోదించిన సర్క్యులర్లు లేవు.", "प्रकाशन के लिए कोई स्वीकृत परिपत्र लंबित नहीं है।")
            : view === "published" ? t("No published circulars yet.", "ఇంకా సర్క్యులర్లు ప్రచురించలేదు.", "अभी कोई परिपत्र प्रकाशित नहीं हुआ है।")
            : t("No circulars to show yet.", "ఇంకా సర్క్యులర్లు లేవు.", "अभी कोई परिपत्र नहीं है।")}
        </p>
      )}
      {published.map(row => (
        <article key={row.id} id={row.id} className={card + " scroll-mt-4 target:border-amber-500"}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-ink-soft">{row.department} · {formatDate(row.updatedAt, lang)}</p>
            <TelegramStatus status={deliveries.get(row.id)} lang={lang} />
          </div>
          <h2 className="text-lg font-bold text-navy">{row.title}</h2>
          <p className="whitespace-pre-wrap text-sm leading-6 text-ink">{row.body}</p>
          <Listen lang={lang} text={row.title + ". " + row.body} hosted />
        </article>
      ))}
      {!detail && drafts.length > 0 && <HistoryList lang={lang} rows={drafts.map(row => ({
        id: row.id, title: row.title, department: row.department, version: row.version, stage: row.stage,
        date: formatDate(row.updatedAt, lang), actorName: row.actorName, status: deliveries.get(row.id),
      }))} />}
      {detail && drafts.map(row => (
        <article key={row.id + row.version} id={row.id} className={card + " scroll-mt-4 target:border-amber-500"}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-sm text-ink-soft">{row.department} · {formatDate(row.updatedAt, lang)}</span>
            <StageLabel stage={row.stage} lang={lang} />
          </div>
          <h2 className="text-lg font-bold text-navy"><Link className="hover:underline" href={historyLink(row.id)}>{row.title}</Link></h2>
          <TelegramStatus status={deliveries.get(row.id)} lang={lang} />
          <div className="space-y-4">
              {row.action === "create" && <p className="text-sm font-medium text-ink-soft">{row.actorName} · {t("Sent to admin for publication","నిర్వాహకులకు ప్రచురణ కోసం పంపారు","प्रकाशन के लिए प्रशासक को भेजा")}</p>}
              {row.action === "request" && <details className="rounded-lg bg-stone-50 p-3 text-sm">
                <summary className="cursor-pointer font-semibold">
                  {t("Original request", "అసలు అభ్యర్థన", "मूल अनुरोध")} · {row.method === "gemini" ? t("AI draft · Gemini", "AI ముసాయిదా · Gemini", "AI मसौदा · Gemini")
                    : row.method === "ollama" ? t("AI draft · Ollama", "AI ముసాయిదా · Ollama", "AI मसौदा · Ollama")
                    : t("Template draft", "నమూనా ముసాయిదా", "टेम्पलेट मसौदा")}
                </summary>
                <p className="mt-2 whitespace-pre-wrap">{row.note}</p>
              </details>}
              <p className="whitespace-pre-wrap border-l-2 border-gold pl-4 text-sm leading-6 text-ink">{row.body}</p>
              {row.stage === "rejected" && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800">
                {t("Reason for rejection", "తిరస్కరణకు కారణం", "अस्वीकृति का कारण")} · {row.note}
              </p>}
              {row.stage === "scheduled" && row.publishAt && <p className="text-sm font-semibold text-blue-900">
                {t("Scheduled for", "నిర్ణయించిన సమయం", "प्रकाशन का समय")} · {formatDate(row.publishAt, lang)}
              </p>}
              <Listen lang={lang} text={row.title + ". " + row.body + (row.stage === "rejected" ? ". " + row.note : "")} />
              {(view !== "history" || actor.role === "staff") && !(actor.role === "hod" && row.author === actor.id) &&
                <CircularControls lang={lang} role={actor.role}
                collegeCount={roster.filter(person => person.department === row.department).length} row={{
                id: row.id, title: row.title, body: row.body, version: row.version, stage: row.stage, publishAt: row.publishAt,
              }} />}
              {view === "history" && actor.role === "hod" && row.stage === "pending" && row.author !== actor.id &&
                <Link className="btn btn-primary" href={root + "/review#" + row.id}>{titles.review} →</Link>}
              {view === "history" && actor.role === "admin" && (row.stage === "approved" || row.stage === "scheduled") &&
                <Link className="btn btn-primary" href={root + "/schedule#" + row.id}>{tools.schedule.label} →</Link>}
          </div>
          {!id && <Link href={historyLink(row.id)} className="inline-block text-sm font-semibold text-ink underline underline-offset-4">
            {t("View history", "చరిత్ర చూడండి", "इतिहास देखें")} →
          </Link>}
        </article>
      ))}
      {id && <Timeline rows={history} lang={lang} />}
    </div>
  );
}
