"use client";

import { useRef, useState, type FormEvent } from "react";
import { ArrowUpRight, Check, CircleCheck, Copy, FileText, LoaderCircle, Sparkles } from "lucide-react";
import { ResumeFields } from "./resume-fields";
import { tri, type Lang } from "@/shared/bridge/shared";

type Status = "ready" | "busy" | "manual" | "unknown" | "submitted" | "unavailable" | "stale" | "unchecked";
type Action = "apply" | "confirm" | "reset";
type Props = {
  reviewKey: string;
  initialTracked: boolean;
  id: string;
  title: string;
  organization: string;
  url: string;
  formUrl: string;
  canAutomate: boolean;
  initialNote: string;
  method: "local" | "ollama";
  lang: Lang;
  initialStatus: Status;
};

const input = "mt-1.5 block min-h-11 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-base font-normal text-ink sm:text-sm";
const button = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2 text-center text-sm font-bold text-ink motion-safe:transition-colors disabled:opacity-60";
const primary = button + " bg-gold hover:bg-gold-500";
const secondary = button + " border border-stone-300 bg-white hover:bg-surface-grey";

export function ApplicationForm({ reviewKey, id, title, organization, url, formUrl, canAutomate, initialNote, method, lang, initialStatus, initialTracked }: Props) {
  const t = (en: string, te: string, hi: string) => tri(lang, en, te, hi);
  const [status, setStatus] = useState(initialStatus);
  const [pending, setPending] = useState<Action | null>(null);
  const [approved, setApproved] = useState(false);
  const [issue, setIssue] = useState("");
  const [tracked, setTracked] = useState(initialTracked);
  const [copied, setCopied] = useState(false);
  const [reading, setReading] = useState(false);
  const [hasFile, setHasFile] = useState(false);
  const [draftMethod, setDraftMethod] = useState(method);
  const [draft, setDraft] = useState(initialNote);
  const [edited, setEdited] = useState(false);
  const note = useRef<HTMLTextAreaElement>(null);
  const automatic = status === "ready" && canAutomate;
  const fallback = status === "unavailable" || (status === "ready" && !canAutomate);
  const handoff = status === "manual" || status === "unknown";
  const card = "space-y-4 rounded-2xl border border-surface-border bg-white p-4 text-sm leading-relaxed text-stone-700 shadow-sm sm:p-6";

  function updateAttachment(noteText?: string, noteMethod?: "local" | "ollama") {
    setHasFile(noteText !== undefined);
    setApproved(false);
    setDraft(noteText ?? initialNote);
    setDraftMethod(noteMethod ?? method);
    setEdited(false);
    setCopied(false);
  }

  async function copyNote() {
    if (!note.current) return;
    try {
      await navigator.clipboard.writeText(note.current.value);
      setCopied(true);
    } catch {
      note.current.select();
      setIssue(t("Copy the selected text manually.", "ఎంచుకున్న వచనాన్ని కాపీ చేయండి.", "चुने गए पाठ को कॉपी करें।"));
    }
  }

  async function send(action: Action, data = new FormData()) {
    if (pending) return;
    setPending(action);
    setIssue("");
    setApproved(false);
    for (const [key, value] of Object.entries({ action, id, url, title, organization, reviewKey })) data.set(key, value);
    try {
      const response = await fetch("/api/opportunities/apply", { method: "POST", body: data, redirect: "error" });
      const result = await response.json();
      if (response.status === 429) {
        setIssue(t("Too many requests. Try again in a minute.", "ఒక నిమిషం తర్వాత ప్రయత్నించండి.", "एक मिनट बाद फिर कोशिश करें।"));
      } else if (result.status === "invalid") {
        setIssue(t("Check your contact details and résumé, then try again.", "మీ వివరాలు, రెజ్యూమే తనిఖీ చేసి మళ్లీ ప్రయత్నించండి.", "संपर्क विवरण और रिज़्यूमे जाँचकर फिर कोशिश करें।"));
      } else if (["ready", "busy", "manual", "unknown", "submitted", "unavailable", "stale"].includes(result.status)) {
        if (action === "reset") updateAttachment();
        setTracked(result.tracked !== false);
        setStatus(result.status);
      } else {
        setStatus("unchecked");
      }
    } catch {
      // A lost response can follow a successful submission. Never resend automatically.
      setStatus("unchecked");
    } finally {
      setPending(null);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!automatic || !approved || pending || reading || !hasFile) return;
    const data = new FormData(event.currentTarget);
    const name = String(data.get("fullName")).trim();
    const email = String(data.get("email")).trim();
    if (!name || /^(demo\b|your name$)/i.test(name) || /^demo[.+@_-]|@(?:[\w-]+\.)*example\.(com|org|net)$|\.test$/i.test(email)) {
      setIssue(t("Replace the demo name and email with your own details.", "డెమో వివరాలకు బదులు మీ పేరు, ఈమెయిల్ ఇవ్వండి.", "डेमो की जगह अपना नाम और ईमेल भरें।"));
      return;
    }
    data.set("consent", "yes");
    void send("apply", data);
  }

  if (status === "submitted") return (
    <div role="status" className={card}>
      <h2 className="flex items-center gap-2 text-lg font-bold text-emerald-800">
        <CircleCheck aria-hidden size={22} />{t("Application marked as submitted", "దరఖాస్తు సమర్పించినట్లు నమోదైంది", "आवेदन जमा हुआ दर्ज किया गया")}
      </h2>
      {!tracked && <p>{t("Your tracker could not be updated. Do not apply again.", "ట్రాకర్‌ను నవీకరించలేకపోయాం. మళ్లీ దరఖాస్తు చేయవద్దు.", "ट्रैकर अपडेट नहीं हुआ। दोबारा आवेदन न करें।")}</p>}
      {!tracked && <button className={secondary} type="button" disabled={!!pending} onClick={() => void send("confirm")}>
        {t("Update tracker only", "ట్రాకర్‌ను మాత్రమే నవీకరించండి", "केवल ट्रैकर अपडेट करें")}
      </button>}
      {issue && <p role="alert" className="text-maroon">{issue}</p>}
    </div>
  );

  if (status === "busy" || status === "unchecked" || status === "stale") return (
    <div role="status" className={card}>
      <p>{status === "busy" ? t("An application is already in progress.", "దరఖాస్తు ప్రక్రియ కొనసాగుతోంది.", "आवेदन की प्रक्रिया चल रही है।")
        : status === "stale" ? t("This listing changed or closed. Check the latest listing.", "ఈ ప్రకటన మారింది లేదా ముగిసింది. కొత్త వివరాలు చూడండి.", "यह सूची बदल गई या बंद हो गई। नई जानकारी देखें।")
        : t("We could not verify the result. Reload to check before applying again.", "ఫలితం నిర్ధారించలేకపోయాం. మళ్లీ దరఖాస్తు చేసే ముందు పేజీ రీలోడ్ చేయండి.", "नतीजे की पुष्टि नहीं हुई। दोबारा आवेदन करने से पहले पेज रीफ़्रेश करें।")}</p>
      <button type="button" className={secondary} onClick={() => window.location.reload()}>{t("Reload", "రీలోడ్ చేయండి", "रीफ़्रेश करें")}</button>
    </div>
  );

  return (
    <form method="post" encType="multipart/form-data" onSubmit={submit} className={card} aria-busy={!!pending || reading}>
      {(automatic || fallback) && (
        <ResumeFields id={id} reviewKey={reviewKey} lang={lang} automatic={automatic}
          pending={!!pending} onReading={setReading}
          onChange={() => { setApproved(false); setIssue(""); }}
          onDraft={updateAttachment}
          onNameChange={(previous, next) => {
            if (edited) return;
            const suffix = "\n" + previous.trim();
            const body = previous.trim() && draft.endsWith(suffix) ? draft.slice(0, -suffix.length) : draft;
            setDraft(next.trim() ? body + "\n" + next.trim() : body);
            setCopied(false);
          }} />
      )}
      {!automatic && (
        <p role="status" className="rounded-xl bg-gold-50 p-3 text-stone-800">
          {status === "manual" ? t("Finish in the new Chrome window within 15 minutes. If it closes, check the employer’s site before restarting manually.", "కొత్త Chrome విండోలో 15 నిమిషాల్లో పూర్తి చేయండి. విండో మూసుకుంటే, మీరే మళ్లీ ప్రారంభించే ముందు సంస్థ సైట్‌ చూడండి.", "नई Chrome विंडो में 15 मिनट में पूरा करें। विंडो बंद होने पर खुद फिर से शुरू करने से पहले कंपनी की साइट देखें।")
            : status === "unknown" ? t("Submission is unconfirmed. Check the employer’s page and your email before trying again.", "దరఖాస్తు నిర్ధారణ కాలేదు. మళ్లీ ప్రయత్నించే ముందు సంస్థ పేజీ, మీ ఈమెయిల్ చూడండి.", "आवेदन की पुष्टि नहीं हुई। फिर प्रयास करने से पहले कंपनी का पेज और ईमेल देखें।")
            : t("Auto Apply is unavailable here. Copy your note and complete the employer’s form.", "ఇక్కడ ఆటో అప్లై అందుబాటులో లేదు. సందేశాన్ని కాపీ చేసి సంస్థ ఫారమ్ పూర్తి చేయండి.", "यहाँ ऑटो अप्लाई उपलब्ध नहीं है। संदेश कॉपी करके कंपनी का फ़ॉर्म भरें।")}
        </p>
      )}

      <div>
        <div className="flex flex-wrap items-center justify-between gap-x-3">
          <label htmlFor="application-note" className="inline-flex items-center gap-2 text-base font-bold text-ink">
            <Sparkles aria-hidden size={18} className="text-gold-800" />{t("Application note", "దరఖాస్తు సందేశం", "आवेदन संदेश")}
          </label>
          <button type="button" onClick={copyNote} disabled={reading} className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-ink hover:underline">
            {copied ? <Check aria-hidden size={16} /> : <Copy aria-hidden size={16} />}
            {copied ? t("Copied", "కాపీ అయింది", "कॉपी हुआ") : t("Copy note", "కాపీ చేయండి", "कॉपी करें")}
          </button>
        </div>
        <p className="text-xs text-stone-600">{draftMethod === "ollama" ? "Ollama · " : ""}
          {t("Drafted locally. Changing the PDF resets your note.", "స్థానికంగా తయారైంది. PDF మారిస్తే సందేశం మారుతుంది.", "ड्राफ़्ट इसी डिवाइस पर बना है। PDF बदलने पर नया ड्राफ़्ट बनेगा।")}
        </p>
        <textarea ref={note} id="application-note" name="note" lang="en" rows={6} maxLength={2000} value={draft} readOnly={!!pending || reading}
          onChange={event => { setEdited(true); setDraft(event.target.value); setCopied(false); setApproved(false); }} className={input + " leading-relaxed"} />
      </div>

      {issue && <p role="alert" className="font-medium text-maroon">{issue}</p>}
      {automatic ? (
        <div className="space-y-3 border-t border-surface-border pt-4">
          <p>{t("Chrome will fill the form and submit if complete. Handle extra questions or verification in the new window.", "Chrome ఫారమ్ నింపి పూర్తయితే సమర్పిస్తుంది. అదనపు ప్రశ్నలు లేదా ధృవీకరణ కొత్త విండోలో పూర్తి చేయండి.", "Chrome फ़ॉर्म भरेगा और पूरा होने पर जमा करेगा। अतिरिक्त सवाल या सत्यापन नई विंडो में पूरा करें।")}</p>
          <label className="flex cursor-pointer items-start gap-3 rounded-xl bg-gold-50 p-3 font-medium text-ink">
            <input type="checkbox" required checked={approved} onChange={event => setApproved(event.target.checked)} disabled={!!pending || reading || !hasFile} className="mt-0.5 size-5 shrink-0 accent-ink" />
            {t(`I authorize sharing these details, résumé and note with ${organization} and submitting only for ${title}.`,
              `${organization}తో ఈ వివరాలు, రెజ్యూమే, సందేశం పంచుకుని ${title} కోసం మాత్రమే దరఖాస్తు చేయడానికి అనుమతిస్తున్నాను.`,
              `मैं ${organization} के साथ ये विवरण, रिज़्यूमे और संदेश साझा करने और केवल ${title} के लिए आवेदन जमा करने की अनुमति देता हूँ।`)}
          </label>
          <button type="submit" disabled={!approved || !!pending || reading || !hasFile} className={primary + " w-full"}>
            {pending ? <LoaderCircle aria-hidden size={18} className="motion-safe:animate-spin" /> : <Sparkles aria-hidden size={18} />}
            {pending ? t("Applying in Chrome…", "Chromeలో దరఖాస్తు చేస్తోంది…", "Chrome में आवेदन हो रहा है…")
              : t("Auto apply for this role", "ఈ ఉద్యోగానికి ఆటో అప్లై చేయండి", "इस पद के लिए ऑटो अप्लाई करें")}
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {fallback && <a className={primary} href={formUrl} target="_blank" rel="noopener noreferrer">
            {t("Open employer form", "సంస్థ ఫారమ్ తెరవండి", "कंपनी का फ़ॉर्म खोलें")}<ArrowUpRight aria-hidden size={18} />
          </a>}
          <p>{t("Update your tracker only after the employer confirms submission.", "సంస్థ నిర్ధారణ తర్వాతే ట్రాకర్‌ను నవీకరించండి.", "कंपनी से पुष्टि मिलने पर ही ट्रैकर अपडेट करें।")}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={secondary} disabled={!!pending || reading} onClick={() => void send("confirm")}>
              <Check aria-hidden size={18} />{t("I submitted", "సమర్పించాను", "मैंने जमा किया")}
            </button>
            {handoff && <button type="button" className={secondary} disabled={!!pending} onClick={() => void send("reset")}>
              {t("I didn’t submit", "సమర్పించలేదు", "मैंने जमा नहीं किया")}
            </button>}
          </div>
        </div>
      )}
    </form>
  );
}
