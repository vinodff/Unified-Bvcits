"use client";

import { useEffect, useRef, useState } from "react";
import { CheckCircle2, FileText, LoaderCircle, Pencil, X } from "lucide-react";
import { tri, type Lang } from "@/shared/bridge/shared";

type Contact = { fullName: string; email: string; phone: string; location: string };
const emptyContact: Contact = { fullName: "", email: "", phone: "", location: "" };
const missingFields = (contact: Contact) => (["fullName", "email"] as const).filter(key => !contact[key].trim());
type Props = {
  id: string;
  reviewKey: string;
  lang: Lang;
  automatic: boolean;
  pending: boolean;
  onChange: () => void;
  onReading: (busy: boolean) => void;
  onDraft: (note?: string, method?: "local" | "ollama") => void;
  onNameChange: (previous: string, next: string) => void;
};

export function ResumeFields({ id, reviewKey, lang, automatic, pending, onChange, onReading, onDraft, onNameChange }: Props) {
  const t = (en: string, te: string, hi: string) => tri(lang, en, te, hi);
  const input = useRef<HTMLInputElement>(null);
  const active = useRef<AbortController | null>(null);
  const [contact, setContact] = useState<Contact>(emptyContact);
  const [editing, setEditing] = useState(false);
  const [missingKeys, setMissingKeys] = useState<string[]>([]);
  const [state, setState] = useState<"empty" | "reading" | "done" | "scan" | "invalid" | "failed">("empty");
  const [failure, setFailure] = useState("");
  const fields = [
    ["fullName", t("Full name", "పూర్తి పేరు", "पूरा नाम"), "text", "name", 120],
    ["email", t("Email address", "ఈమెయిల్ చిరునామా", "ईमेल पता"), "email", "email", 254],
    ["phone", t("Phone", "ఫోన్", "फ़ोन"), "tel", "tel", 32],
    ["location", t("Location", "ప్రాంతం", "स्थान"), "text", "address-level2", 160],
  ] as const;
  const missing = missingFields(contact).length > 0;
  const loaded = state === "done" || state === "scan";
  useEffect(() => () => active.current?.abort(), []);

  function toggleEditing() {
    if (editing) {
      for (const field of input.current?.form?.querySelectorAll<HTMLInputElement>("fieldset input") ?? []) {
        if (!field.reportValidity()) return;
      }
      setMissingKeys(missingFields(contact));
    }
    setEditing(!editing);
    onChange();
  }

  function failed(status: number) {
    if (input.current) input.current.value = "";
    if (status === 400) return setState("invalid");
    setFailure(status === 403 || status === 409
      ? t("Reload to check your sign-in and the latest listing.", "లాగిన్ మరియు అవకాశాన్ని తనిఖీ చేయడానికి రీలోడ్ చేయండి.", "साइन-इन और नवीनतम जानकारी जाँचने के लिए रीफ़्रेश करें।")
      : status === 429
        ? t("Too many uploads. Try again in a minute.", "ఒక నిమిషం తర్వాత ప్రయత్నించండి.", "एक मिनट बाद फिर कोशिश करें।")
        : t("Couldn’t load your details. Select the PDF to retry.", "వివరాలు రాలేదు. మళ్లీ PDF ఎంచుకోండి.", "विवरण लोड नहीं हुए। फिर से PDF चुनें।"));
    setState("failed");
  }

  async function read(file: File | undefined) {
    active.current?.abort();
    onChange();
    setEditing(false);
    setContact(emptyContact);
    onReading(false);
    onDraft();
    if (!file) return setState("empty");
    if (file.type !== "application/pdf" || !file.size || file.size > 2 * 1024 * 1024) {
      if (input.current) input.current.value = "";
      return setState("invalid");
    }
    const request = new AbortController();
    active.current = request;
    setState("reading");
    onReading(true);
    const data = new FormData();
    data.set("id", id);
    data.set("reviewKey", reviewKey);
    data.set("resume", file);
    try {
      const response = await fetch("/api/opportunities/autofill", {
        method: "POST", body: data, redirect: "error", signal: request.signal,
      });
      if (request.signal.aborted) return;
      if (!response.ok && response.status !== 422) return failed(response.status);
      const result = await response.json();
      if (request.signal.aborted) return;
      // Keep the PDF separate from any saved profile or previous applicant.
      const person: Contact = result.contact;
      if (!person || typeof result.note !== "string" || fields.some(([key]) => typeof person[key] !== "string")) return failed(0);
      setContact(person);
      setMissingKeys(missingFields(person));
      onDraft(result.note, result.method);
      setState(response.status === 422 ? "scan" : "done");
    } catch {
      if (!request.signal.aborted) failed(0);
    } finally {
      if (!request.signal.aborted) onReading(false);
    }
  }

  return (
    <fieldset disabled={pending} className="min-w-0 space-y-3" onChange={onChange}>
      <legend className="flex items-center gap-2 text-base font-bold text-ink">
        <FileText aria-hidden size={18} />{t("Autofill from résumé", "రెజ్యూమే నుండి వివరాలు", "रिज़्यूमे से जानकारी भरें")}
      </legend>
      <p className="text-sm text-stone-600">
        {t("Choose your PDF to fill in your details and tailor your note. This won’t submit an application.",
          "మీ వివరాలు, సందేశం నింపడానికి PDF ఎంచుకోండి. దీనితో దరఖాస్తు పంపబడదు.",
          "विवरण और संदेश भरने के लिए PDF चुनें। इससे आवेदन जमा नहीं होगा।")}
      </p>
      <div className="flex items-center gap-2">
        <input type="file" ref={input} name="resume" required={automatic} accept=".pdf,application/pdf"
          aria-label={t("Résumé PDF, up to 2 MB", "రెజ్యూమే PDF, 2 MB వరకు", "रिज़्यूमे PDF, 2 MB तक")}
          className="min-h-12 w-full rounded-xl border border-dashed border-stone-300 bg-surface-subtle p-2 file:mr-2 file:cursor-pointer file:rounded-lg file:border-0 file:bg-stone-800 file:px-3 file:py-2 file:text-white"
          onChange={event => void read(event.currentTarget.files?.[0])} />
        {(loaded || state === "reading") && (
          <button type="button" aria-label={t("Remove résumé", "రెజ్యూమే తొలగించండి", "रिज़्यूमे हटाएँ")}
            className="grid size-11 shrink-0 place-items-center rounded-xl border border-stone-300 text-stone-700 hover:bg-stone-100"
            onClick={() => { if (input.current) input.current.value = ""; void read(undefined); }}>
            <X aria-hidden size={18} />
          </button>
        )}
      </div>
      <div role="status" className="text-xs text-stone-600">
        {state === "empty" && t("PDF up to 2 MB · Your profile stays unchanged.", "PDF 2 MB వరకు · మీ ప్రొఫైల్ మారదు.", "PDF 2 MB तक · आपकी प्रोफ़ाइल नहीं बदलेगी।")}
        {state === "reading" && <span className="flex items-center gap-2">
          <LoaderCircle size={15} aria-hidden className="motion-safe:animate-spin" />{t("Reading résumé…", "చదువుతోంది…", "रिज़्यूमे पढ़ रहे हैं…")}
        </span>}
        {state === "invalid" && t("Choose a valid PDF up to 2 MB.", "2 MB వరకు చెల్లుబాటు అయ్యే PDF ఎంచుకోండి.", "2 MB तक की मान्य PDF चुनें।")}
        {state === "failed" && failure}
        {state === "scan" && t("No selectable text. Enter your details below or choose a different PDF.", "టెక్స్ట్ లేదు. వివరాలు నింపండి లేదా మరో PDF ఎంచుకోండి.", "टेक्स्ट नहीं मिला। नीचे विवरण भरें या दूसरी PDF चुनें।")}
        {state === "done" && <span className="flex items-center gap-1.5 text-sm font-semibold text-emerald-800">
          <CheckCircle2 size={16} aria-hidden />
          {missing ? t("Complete the missing details below.", "లేని వివరాలు నింపండి.", "छूटी हुई जानकारी भरें।")
            : t("Details filled in. Check before sharing.", "వివరాలు నింపాం. పంపే ముందు తనిఖీ చేయండి.", "विवरण भर दिए हैं। भेजने से पहले जाँचें।")}
        </span>}
      </div>
      {loaded && <div className="space-y-2 rounded-xl border border-surface-border p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <strong className="text-ink">{t("Your details", "మీ వివరాలు", "आपकी जानकारी")}</strong>
          <button type="button" className="inline-flex min-h-10 items-center gap-1.5 font-semibold hover:underline"
            aria-expanded={editing} onClick={toggleEditing}>
            <Pencil size={14} aria-hidden />
            {editing ? t("Done", "పూర్తయింది", "हो गया") : t("Edit details", "సవరించండి", "बदलें")}
          </button>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          {fields.map(([key, label, type, autoComplete, maxLength]) => {
            const required = key === "fullName" || key === "email";
            if (!editing && !missingKeys.includes(key) && contact[key]) return <div key={key} className="min-w-0">
              <p className="text-xs text-stone-600">{label}</p>
              <p className="font-medium text-ink [overflow-wrap:anywhere]">{contact[key]}</p>
              <input type="hidden" name={key} value={contact[key]} />
            </div>;
            if (!editing && !required) return null;
            return <label key={key} className="min-w-0 font-medium">
              {label}{!required && t(" (optional)", " (ఐచ్ఛికం)", " (वैकल्पिक)")}
              <input className="mt-1 block min-h-11 w-full rounded-lg border border-stone-300 px-3 py-2 font-normal text-ink"
                name={key} type={type} autoComplete={autoComplete} maxLength={maxLength} required={required && automatic}
                pattern={key === "phone" ? "[+0-9\\(\\) .\\-]{6,32}" : key === "fullName" ? ".*\\S.*" : key === "email" ? ".+@.+\\..+" : undefined}
                value={contact[key]} onChange={event => {
                  const next = event.currentTarget.value;
                  if (key === "fullName") onNameChange(contact.fullName, next);
                  setContact({ ...contact, [key]: next });
                }} />
            </label>;
          })}
        </div>
      </div>}
    </fieldset>
  );
}
