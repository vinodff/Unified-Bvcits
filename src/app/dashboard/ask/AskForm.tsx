"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowUpRight, BookOpen, Mail, Phone, Send } from "lucide-react";
import { useHydrated } from "@/frontend/components/bridge/useHydrated";
import { Listen } from "@/frontend/components/bridge/Listen";
import type { CampusAnswer } from "@/shared/bridge/ask";
import { tri, type Lang } from "@/shared/bridge/shared";

export function AskForm({lang}: { lang: Lang }) {
  const t = (en: string, te: string, hi: string) => tri(lang, en, te, hi);
  const ready = useHydrated();
  const [query, setQuery] = useState("");
  const [result, setResult] = useState<CampusAnswer | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const examples = [
    t("How much is the hostel fee?", "హాస్టల్ ఫీజు ఎంత?", "छात्रावास की फीस कितनी है?"),
    t("How many CSE seats are there?", "CSEలో ఎన్ని సీట్లు ఉన్నాయి?", "CSE में कितनी सीटें हैं?"),
    t("What is the counselling code?", "కౌన్సెలింగ్ కోడ్ ఏమిటి?", "काउंसलिंग कोड क्या है?"),
  ];
  async function ask(question: string) {
    if (busy) return;
    setResult(null);
    setQuery(question);
    if (!/\p{L}/u.test(question)) {
      setError(t("Enter your question.", "మీ ప్రశ్న రాయండి.", "अपना प्रश्न लिखें।"));
      return;
    }
    setError("");
    setBusy(true);
    try {
      const response = await fetch("/api/bridge/ask", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({query: question.trim(), lang}),
      });
      if (response.status === 429) {
        setError(t("Try again in one minute.", "ఒక నిమిషం తర్వాత ప్రయత్నించండి.", "एक मिनट बाद दोबारा प्रयास करें।"));
        return;
      }
      if (!response.ok) throw new Error("Request failed");
      setResult(await response.json());
    } catch {
      setError(t("Couldn't load the answer. Check your connection and sign-in, then try again.",
        "సమాధానం రాలేదు. కనెక్షన్, లాగిన్ తనిఖీ చేసి మళ్లీ ప్రయత్నించండి.",
        "उत्तर नहीं मिला। कनेक्शन और साइन इन जाँचें और फिर प्रयास करें।"));
    } finally {
      setBusy(false);
    }
  }
  const link = "inline-flex min-h-11 items-center gap-2 rounded-lg border border-surface-border bg-white px-3 py-2 text-sm font-semibold hover:border-amber-600";
  return (
    <div lang={lang} className="max-w-3xl space-y-5 text-ink">
      <header>
        <h1 className="text-2xl font-bold">{t("Ask CampusBridge", "క్యాంపస్‌బ్రిడ్జ్‌ను అడగండి", "CampusBridge से पूछें")}</h1>
        <p className="mt-1 text-slate-600">{t("Ask about campus services in English, Telugu or Hindi. Each answer links to a college record.",
          "కళాశాల సేవల గురించి తెలుగు, ఇంగ్లీష్ లేదా హిందీలో అడగండి. ప్రతి సమాధానానికి ఆధారం చూడవచ్చు.",
          "कॉलेज की सेवाओं के बारे में हिंदी, अंग्रेज़ी या तेलुगु में पूछें। हर उत्तर के साथ स्रोत देखें।")}</p>
      </header>
      <form onSubmit={e => { e.preventDefault(); void ask(query); }} className="space-y-4 rounded-2xl border border-surface-border bg-white p-5 shadow-card">
        <label htmlFor="campus-question" className="block font-semibold">{t("Your question", "మీ ప్రశ్న", "आपका प्रश्न")}</label>
        <textarea id="campus-question" required rows={3} maxLength={400} value={query} readOnly={!ready || busy}
          aria-describedby="question-hint" placeholder={examples[0]}
          onChange={e => { setQuery(e.target.value); setError(""); setResult(null); }}
          className="w-full rounded-lg border border-slate-400 px-3 py-2 text-base focus:ring-2 focus:ring-amber-600"/>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p id="question-hint" className="text-sm text-slate-600">{t("Leave out personal details.", "వ్యక్తిగత వివరాలు రాయవద్దు.", "निजी जानकारी न लिखें।")} · {query.length}/400</p>
          <button disabled={!ready || busy} className="btn-primary inline-flex min-h-11 items-center gap-2 rounded-lg bg-gold px-5 py-2 font-semibold text-black">
            <Send aria-hidden size={17}/>{busy ? t("Searching…", "వెతుకుతున్నాం…", "खोज रहे हैं…") : t("Ask", "అడగండి", "पूछें")}
          </button>
        </div>
        {error && <p role="alert" className="text-red-800">{error}</p>}
      </form>
      <div aria-live="polite" aria-busy={busy}>
        {result && <section className="space-y-4 rounded-2xl border border-surface-border bg-white p-5 shadow-card">
          <h2 className="text-lg font-bold">{result.handoff?.office ?? t("Answer", "సమాధానం", "उत्तर")}</h2>
          <p className="break-words leading-7">{result.answer}</p>
          <div className="flex flex-wrap gap-2">
            <Listen lang={result.language} text={result.answer} />
            {result.handoff && <>
              <a className={link} href={"tel:" + result.handoff.phone.replace(/\s/g, "")}><Phone aria-hidden size={16}/>{t("Call reception", "రిసెప్షన్‌కు కాల్", "रिसेप्शन को कॉल करें")}</a>
              <a className={link} href={"mailto:" + result.handoff.email}><Mail aria-hidden size={16}/>{t("Email", "ఈమెయిల్", "ईमेल")}</a>
            </>}
          </div>
          <h3 className="border-t border-surface-border pt-4 font-semibold">{t("Sources", "ఆధారాలు", "स्रोत")}</h3>
          <ul>{result.citations.map(c => <li key={c.url}><a className="inline-flex min-h-11 items-center gap-1 text-amber-900 underline underline-offset-4" href={c.url} target="_blank" rel="noopener noreferrer">{c.title}<ArrowUpRight aria-hidden size={16}/></a></li>)}</ul>
        </section>}
      </div>
      <section>
        <h2 className="mb-3 font-semibold">{t("Try a question", "ఈ ప్రశ్నలను ప్రయత్నించండి", "ये प्रश्न आज़माएँ")}</h2>
        <div className="flex flex-wrap gap-2">{examples.map(q => <button key={q} disabled={!ready || busy} onClick={() => void ask(q)} className={link + " text-left"}>{q}</button>)}</div>
      </section>
      <Link href="/dashboard/ask/sources" className="inline-flex min-h-11 items-center gap-2 font-semibold underline underline-offset-4">
        <BookOpen aria-hidden size={17}/>{t("Browse college records", "కళాశాల రికార్డులు చూడండి", "कॉलेज के दस्तावेज़ देखें")}
      </Link>
    </div>
  );
}
