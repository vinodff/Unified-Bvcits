import Link from "next/link";
import { notFound } from "next/navigation";
import { Listen } from "@/components/bridge/Listen";
import { bridgeLang, requireBridgePage } from "@/lib/bridge/server";
import { BridgeError, tri, type BridgeRole, type Lang } from "@/lib/bridge/shared";
import { circularHistory, listCirculars, listPublished, type Circular, type Stage } from "@/lib/bridge/circulars";
import { CircularControls } from "./controls";

type View = "published" | "request" | "review" | "history" | "schedule";
const access: Record<View, BridgeRole[]> = {
  published: ["student", "staff", "hod", "admin"],
  request: ["staff"], review: ["hod"], schedule: ["admin"],
  history: ["staff", "hod", "admin"],
};

const root = "/dashboard/circulars";
const historyLink = (id: string) => root + "/history?id=" + id;
const card = "min-w-0 space-y-4 rounded-2xl border border-surface-border bg-white p-4 shadow-card [overflow-wrap:anywhere] sm:p-6";

function formatDate(value: string, lang: Lang) {
  return new Intl.DateTimeFormat(lang + "-IN", {
    dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata",
  }).format(new Date(value)) + " IST";
}

function StageLabel({ stage, lang }: { stage: Stage; lang: Lang }) {
  const names = {
    pending: tri(lang, "Awaiting HOD", "ఆమోదం కోసం", "अनुमोदन की प्रतीक्षा"),
    approved: tri(lang, "Approved", "ఆమోదించారు", "अनुमोदित"),
    rejected: tri(lang, "Rejected", "తిరస్కరించారు", "अस्वीकृत"),
    scheduled: tri(lang, "Scheduled", "సమయం నిర్ణయించారు", "समय तय है"),
    published: tri(lang, "Published", "ప్రచురితమైంది", "प्रकाशित"),
  };
  const tone = stage === "rejected" ? "bg-red-50 text-red-800"
    : stage === "pending" ? "bg-amber-50 text-amber-900"
    : stage === "scheduled" ? "bg-blue-50 text-blue-800" : "bg-emerald-50 text-emerald-800";
  return <span className={`rounded-full px-3 py-1 text-xs font-semibold ${tone}`}>{names[stage]}</span>;
}

function Timeline({ rows, lang }: { rows: Circular[]; lang: Lang }) {
  const t = (en: string, te: string, hi: string) => tri(lang, en, te, hi);
  const events = {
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
    review: t("Review circulars", "సర్క్యులర్ల సమీక్ష", "परिपत्र समीक्षा"),
    schedule: t("Schedule publication", "ప్రచురణ సమయం", "प्रकाशन तय करें"),
    history: t("Circular history", "సర్క్యులర్ చరిత్ర", "परिपत्र इतिहास"),
  };
  const hints = {
    published: t("Official notices approved by the head of department.", "విభాగాధిపతి ఆమోదించిన అధికారిక నోటీసులు.", "विभागाध्यक्ष द्वारा अनुमोदित आधिकारिक सूचनाएँ।"),
    request: t("Describe the notice. The draft will use the college format and go to your HOD for review.", "నోటీసు వివరాలు రాయండి. కళాశాల నమూనాలో ముసాయిదా మీ విభాగాధిపతికి వెళ్తుంది.", "विवरण लिखें। कॉलेज के प्रारूप में मसौदा समीक्षा के लिए आपके विभागाध्यक्ष को जाएगा।"),
    review: t("Check the original request, edit the wording and approve the final copy or return it with a reason.", "అసలు అభ్యర్థన చూసి సవరించండి. తుది ప్రతిని ఆమోదించండి లేదా కారణంతో తిరస్కరించండి.", "मूल अनुरोध जाँचें। अंतिम प्रति संपादित करके मंज़ूर करें या कारण सहित लौटाएँ।"),
    schedule: t("Only approved copies can be published. Publication also adds a message to the Telegram queue.", "ఆమోదించిన ప్రతులు మాత్రమే ప్రచురించవచ్చు. టెలిగ్రామ్ పంపిణీ వరుసకు కూడా సందేశం చేరుతుంది.", "केवल स्वीकृत प्रतियाँ प्रकाशित होती हैं। संदेश टेलीग्राम कतार में भी जाता है।"),
    history: t("Open a circular to see every revision and decision.", "ప్రతి మార్పు, నిర్ణయం చూడటానికి సర్క్యులర్ తెరవండి.", "हर बदलाव और निर्णय देखने के लिए परिपत्र खोलें।"),
  };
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
    : view === "request" || view === "published" ? []
    : listCirculars(actor, view);
  const detail = !!id || view !== "history";
  return (
    <div className="max-w-4xl space-y-5">
      <div className="space-y-2">
        <h1 className="text-2xl font-bold text-navy">{titles[view]}</h1>
        {!id && <p className="text-sm text-ink-soft">{hints[view]}</p>}
      </div>
      {actor.role !== "student" && (
        <nav aria-label={t("Circular tools", "సర్క్యులర్ సాధనాలు", "परिपत्र उपकरण")} className="flex flex-wrap gap-2">
          {(Object.keys(access) as View[]).filter(key => access[key].includes(actor.role)).map(key => (
            <Link key={key} href={key === "published" ? root : root + "/" + key}
              aria-current={!id && key === view ? "page" : undefined}
              className="rounded-full border border-surface-border bg-white px-3 py-2 text-sm font-semibold hover:border-amber-500 aria-[current=page]:bg-ink aria-[current=page]:text-white">
              {titles[key]}
            </Link>
          ))}
        </nav>
      )}
      {view === "request" && <section className={card}>
        {actor.department ? (
          <>
            <p className="text-sm font-semibold text-ink">{t("Department", "విభాగం", "विभाग")} · {actor.department}</p>
            <CircularControls lang={lang} role={actor.role} />
          </>
        ) : <p>{t("Ask an administrator to assign your department.", "మీ విభాగాన్ని కేటాయించమని నిర్వాహకులను అడగండి.", "प्रशासक से अपना विभाग तय करवाएँ।")}</p>}
      </section>}
      {view !== "request" && !drafts.length && !published.length && (
        <p className="rounded-2xl border border-dashed border-stone-300 bg-white p-6 text-sm text-ink-soft">
          {view === "review" ? t("No drafts awaiting review.", "సమీక్ష కోసం ముసాయిదాలు లేవు.", "कोई मसौदा समीक्षा के लिए नहीं है।")
            : view === "schedule" ? t("No approved circulars waiting for publication.", "ప్రచురణ కోసం ఆమోదించిన సర్క్యులర్లు లేవు.", "प्रकाशन के लिए कोई स्वीकृत परिपत्र लंबित नहीं है।")
            : t("No circulars to show yet.", "ఇంకా సర్క్యులర్లు లేవు.", "अभी कोई परिपत्र नहीं है।")}
        </p>
      )}
      {published.map(row => (
        <article key={row.id} className={card}>
          <p className="text-sm text-ink-soft">{row.department} · {formatDate(row.updatedAt, lang)}</p>
          <h2 className="text-lg font-bold text-navy">{row.title}</h2>
          <p className="whitespace-pre-wrap text-sm leading-6 text-ink">{row.body}</p>
          <Listen lang={lang} text={row.title + ". " + row.body} />
        </article>
      ))}
      {drafts.map(row => (
        <article key={row.id + row.version} className={card}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-sm text-ink-soft">{row.department} · {formatDate(row.updatedAt, lang)}</span>
            <StageLabel stage={row.stage} lang={lang} />
          </div>
          <h2 className="text-lg font-bold text-navy"><Link className="hover:underline" href={historyLink(row.id)}>{row.title}</Link></h2>
          {detail && (
            <>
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
              <CircularControls lang={lang} role={actor.role} row={{
                id: row.id, title: row.title, body: row.body, version: row.version, stage: row.stage, publishAt: row.publishAt,
              }} />
            </>
          )}
          {!id && <Link href={historyLink(row.id)} className="inline-block text-sm font-semibold text-ink underline underline-offset-4">
            {t("View history", "చరిత్ర చూడండి", "इतिहास देखें")} →
          </Link>}
        </article>
      ))}
      {id && <Timeline rows={history} lang={lang} />}
    </div>
  );
}
