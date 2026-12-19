"use client";

import { useState } from "react";
import { useHydrated } from "@/frontend/components/bridge/useHydrated";
import { Listen } from "@/frontend/components/bridge/Listen";
import { resumeFeedback, sampleResume } from "@/backend/bridge/matches-feedback";
import { tri, type Lang } from "@/shared/bridge/shared";
import { parsePastedResume } from "@/shared/resume/parse-paste";
import { sanitizeSections } from "@/shared/resume/types";

type Report = ReturnType<typeof resumeFeedback>;

export function FeedbackForm({ lang, saved }: { lang: Lang; saved: Report | null }) {
  const ready = useHydrated();
  const [input, setInput] = useState("");
  const [reviewed, setReviewed] = useState<string | null>(null);
  const t = (en: string, te: string, hi: string) => tri(lang, en, te, hi);
  const result = reviewed === null ? saved : reviewed && reviewed === input
    ? resumeFeedback(sanitizeSections(parsePastedResume(reviewed)), lang) : null;
  const source = reviewed === null ? t("Latest saved résumé", "తాజాగా సేవ్ చేసిన రెజ్యూమే", "अंतिम सहेजा गया रिज़्यूमे")
    : reviewed === sampleResume ? t("Sample résumé", "నమూనా రెజ్యూమే", "नमूना रिज़्यूमे")
      : t("Pasted résumé", "అతికించిన రెజ్యూమే", "चिपकाया गया रिज़्यूमे");
  const secondary = "rounded-lg border border-surface-border px-4 py-2.5 text-sm font-semibold hover:border-gold";
  return (
    <div className="grid items-start gap-5 md:grid-cols-2">
      <form className="space-y-3 rounded-xl border border-surface-border bg-white p-5" onSubmit={e => {
        e.preventDefault();
        if (input.trim()) setReviewed(input);
      }}>
        <label htmlFor="resume-text" className="block font-semibold">{t("Paste an English résumé", "ఆంగ్ల రెజ్యూమే అతికించండి", "अंग्रेज़ी रिज़्यूमे चिपकाएँ")}</label>
        <textarea disabled={!ready} id="resume-text" className="w-full rounded-lg border border-surface-border p-3 text-sm" rows={12}
          placeholder={"Summary\n\nEducation\n\nSkills\n\nProjects\n- …"} maxLength={12000} required
          autoComplete="off" spellCheck={false} value={input} onChange={e => { setInput(e.target.value); setReviewed(""); }} />
        <div className="flex flex-wrap gap-2">
          <button className="btn-primary disabled:opacity-50" disabled={!input.trim()}>{t("Review résumé", "సలహాలు పొందండి", "समीक्षा करें")}</button>
          {!input && <button disabled={!ready} type="button" className={secondary} onClick={() => { setInput(sampleResume); setReviewed(sampleResume); }}>
            {t("Try a sample", "నమూనా చూడండి", "नमूना देखें")}
          </button>}
          {input && <button type="button" className={secondary} onClick={() => { setInput(""); setReviewed(null); }}>
            {saved ? t("Return to saved", "సేవ్ చేసినది చూడండి", "सहेजे गए पर लौटें") : t("Clear", "తొలగించండి", "हटाएँ")}
          </button>}
        </div>
      </form>
      <section aria-live="polite" className="space-y-4 rounded-xl border border-surface-border bg-white p-5 shadow-card">
        {result && <>
          <h2 className="font-semibold">{source}</h2>
          <div className="flex items-center gap-4">
            <strong className="text-3xl">{result.score}<span className="text-base text-ink-soft">/100</span></strong>
            <div className="h-2 flex-1 rounded-full bg-surface-form" aria-hidden>
              <div className="h-full rounded-full bg-gold" style={{ width: result.score + "%" }} />
            </div>
          </div>
          <p className="text-sm">{t("Structure", "నిర్మాణం", "संरचना")} {result.structure}/100 · {t("Impact", "ప్రభావం", "प्रभाव")} {result.impact}/100</p>
          <h3 className="font-semibold">{t("Three improvements", "మూడు మెరుగుదలలు", "तीन सुधार")}</h3>
          <ol className="list-decimal space-y-2 pl-5">{result.suggestions.map(s => <li key={s}>{s}</li>)}</ol>
          <Listen lang={lang} text={[source, result.score + "/100", ...result.suggestions].join(". ")} />
        </>}
        <p className="text-sm leading-relaxed text-ink-soft">{t(
          "The checklist gives 70% weight to structure and completeness, and 30% to action verbs and measurable results in project or work bullets.",
          "నిర్మాణం, పూర్తి వివరాలకు 70%. ప్రాజెక్టు లేదా పని వివరాల్లో చర్యలు, కొలవగల ఫలితాలకు 30%.",
          "संरचना और पूरी जानकारी का भार 70% है। काम या प्रोजेक्ट के बिंदुओं में क्रिया और मापने योग्य परिणामों का भार 30% है।")}</p>
      </section>
    </div>
  );
}
