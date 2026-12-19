"use client";

import { useState } from "react";
import { ResumeDocument } from "./resume-document";
import type { EvidenceItem, OptimizationResult, SkillGap, SubScores } from "@/shared/resume";
import { CheckCircle2, XCircle, AlertTriangle, TrendingUp, BadgeCheck, Info, Download } from "@/frontend/components/ui/icons";
import type { Lang } from "@/shared/bridge/shared";
import { LangProvider, useT } from "@/frontend/components/i18n/lang-context";

const SUB_SCORE_LABELS: Record<keyof SubScores, [string, string, string]> = {
  keywordMatch: ["Keyword Match", "కీలక పదాల సరిపోలిక", "कीवर्ड मेल"],
  atsCompatibility: ["ATS Compatibility", "ATS అనుకూలత", "ATS अनुकूलता"],
  impactLanguage: ["Impact Language", "ప్రభావవంతమైన భాష", "प्रभावी भाषा"],
  roleAlignment: ["Role Alignment", "పాత్రకు సరిపోలిక", "भूमिका से मेल"],
};

function barTone(value: number): string {
  if (value >= 75) return "bg-emerald-400";
  if (value >= 50) return "bg-gold";
  return "bg-red-400";
}

function scoreColor(value: number): string {
  if (value >= 75) return "text-emerald-400";
  if (value >= 50) return "text-gold";
  return "text-red-400";
}

const panel = "rounded-2xl border border-white/10 bg-brand-charcoal p-5 sm:p-6";

export function Results({ lang, result, originalText }: { lang: Lang; result: OptimizationResult; originalText: string }) {
  return (
    <LangProvider value={lang}>
      <ResultPanels result={result} originalText={originalText} />
    </LangProvider>
  );
}

function ResultPanels({ result, originalText }: { result: OptimizationResult; originalText: string }) {
  const t = useT();
  const delta = result.after.overall - result.before.overall;

  return (
    <div className="space-y-5">
      <ScoreAnalysis result={result} delta={delta} />
      <KeywordPanel result={result} />
      <TrustPanel trustScore={result.evidence.trustScore} items={result.evidence.items} />
      {result.skillGaps.length > 0 && <GapsPanel gaps={result.skillGaps} />}
      <ComparePanel result={result} originalText={originalText} delta={delta} />

      {result.usedFallback && (
        <p className="flex items-start gap-2 rounded-xl border border-gold/20 bg-gold/5 px-4 py-3 text-xs text-gold-200">
          <Info className="mt-0.5 h-4 w-4 shrink-0" />
          {t("The language model was unavailable, so this used the offline optimizer — skills were reprioritised and the summary rebuilt from your own facts, but bullets were left as you wrote them.",
            "భాషా మోడల్ అందుబాటులో లేదు, కాబట్టి ఆఫ్‌లైన్ సాధనం వాడాం — నైపుణ్యాల క్రమం మార్చి, మీ వాస్తవాలతోనే సారాంశం రాశాం; బుల్లెట్లు మీరు రాసినట్లే ఉన్నాయి.",
            "भाषा मॉडल उपलब्ध नहीं था, इसलिए ऑफ़लाइन सुधारक का उपयोग हुआ — कौशलों का क्रम बदला और सारांश आपकी जानकारी से बनाया गया, पर बिंदु वैसे ही रखे गए।")}
        </p>
      )}
    </div>
  );
}

function ScoreAnalysis({ result, delta }: { result: OptimizationResult; delta: number }) {
  const t = useT();
  return (
    <section className={panel}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-display text-base font-bold text-white">
          <TrendingUp className="h-4 w-4 text-gold" />
          {t("Resume Score Analysis", "రెజ్యూమే స్కోర్ విశ్లేషణ", "रिज़्यूमे स्कोर विश्लेषण")}
        </h2>
        <span className="rounded-full border border-emerald-400/30 bg-emerald-400/10 px-3 py-1 text-xs font-bold text-emerald-400">
          {delta >= 0 ? "+" : ""}
          {delta} {t("pts improvement", "పాయింట్ల మెరుగుదల", "अंकों का सुधार")}
        </span>
      </div>

      <p className="mt-6 text-center text-[10px] font-bold uppercase tracking-[0.2em] text-white/40">{t("Before / After", "ముందు / తర్వాత", "पहले / बाद में")}</p>

      <div className="mt-3 flex items-center justify-center gap-5 sm:gap-8">
        <ScoreBlock value={result.before.overall} label={t("Before", "ముందు", "पहले")} sub={t("Original", "అసలు", "मूल")} muted />
        <span aria-hidden className="text-2xl text-white/30">→</span>
        <ScoreBlock value={result.after.overall} label={t("After", "తర్వాత", "बाद में")} sub={t("Optimized", "మెరుగుపరిచినది", "सुधारा गया")} />
        <div className="text-center">
          <p className={`font-display text-2xl font-extrabold ${delta >= 0 ? "text-emerald-400" : "text-red-400"}`}>
            {delta >= 0 ? "+" : ""}
            {delta}
          </p>
          <p className="text-[10px] uppercase tracking-wider text-white/40">{t("pts", "పాయింట్లు", "अंक")}</p>
        </div>
      </div>

      <div className="mt-8 grid gap-x-8 gap-y-4 sm:grid-cols-2">
        {(Object.keys(SUB_SCORE_LABELS) as (keyof SubScores)[]).map((key) => (
          <div key={key}>
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <span className="text-white/70">{t(...SUB_SCORE_LABELS[key])}</span>
              <span className={`font-bold ${scoreColor(result.after.subScores[key])}`}>{result.after.subScores[key]}%</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className={`h-full rounded-full transition-all duration-700 ${barTone(result.after.subScores[key])}`}
                style={{ width: `${result.after.subScores[key]}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function ScoreBlock({ value, label, sub, muted = false }: { value: number; label: string; sub: string; muted?: boolean }) {
  return (
    <div
      className={`rounded-2xl border px-6 py-4 text-center sm:px-8 ${
        muted ? "border-white/10 bg-white/[0.03]" : "border-gold/40 bg-gold/[0.07] shadow-[0_0_30px_-10px_rgba(245,184,0,0.5)]"
      }`}
    >
      <p className={`font-display text-4xl font-extrabold sm:text-5xl ${muted ? "text-red-400" : "text-gold"}`}>{value}</p>
      <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-white/60">{label}</p>
      <p className="text-[10px] text-white/35">{sub}</p>
    </div>
  );
}

function KeywordPanel({ result }: { result: OptimizationResult }) {
  const t = useT();
  const { coveragePercent } = result.keywordCoverage;
  const label = coveragePercent >= 75 ? t("Strong coverage", "బలమైన కవరేజ్", "मज़बूत कवरेज")
    : coveragePercent >= 45 ? t("Partial coverage", "పాక్షిక కవరేజ్", "आंशिक कवरेज") : t("Low coverage", "తక్కువ కవరేజ్", "कम कवरेज");

  return (
    <section className={panel}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-base font-bold text-white">{t("Keyword Coverage", "కీలక పదాల కవరేజ్", "कीवर्ड कवरेज")}</h2>
        <span className={`text-xs font-semibold ${scoreColor(coveragePercent)}`}>{label}</span>
      </div>

      <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-white/10">
        <div className={`h-full rounded-full transition-all duration-700 ${barTone(coveragePercent)}`} style={{ width: `${coveragePercent}%` }} />
      </div>
      <div className="mt-1 flex justify-between text-[10px] text-white/35">
        {["0%", "25%", "50%", "75%", "100%"].map((mark) => (
          <span key={mark}>{mark}</span>
        ))}
      </div>

      <div className="mt-6 grid gap-6 sm:grid-cols-2">
        <div>
          <h3 className="mb-2.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-400">
            <CheckCircle2 className="h-3.5 w-3.5" />
            {t("Matched", "సరిపోలినవి", "मिले")} ({result.matchedSkills.length})
          </h3>
          {result.matchedSkills.length === 0 ? (
            <p className="text-xs text-white/40">{t("None yet.", "ఇంకా ఏవీ లేవు.", "अभी कोई नहीं।")}</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {result.matchedSkills.map((s) => (
                <span key={s} className="rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2.5 py-1 text-xs capitalize text-emerald-300">
                  {s}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="sm:border-l sm:border-white/10 sm:pl-6">
          <h3 className="mb-2.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-red-400">
            <XCircle className="h-3.5 w-3.5" />
            {t("Missing", "లేనివి", "छूटे")} ({result.missingSkills.length})
          </h3>
          {result.missingSkills.length === 0 ? (
            <p className="text-xs text-white/40">{t("Nothing missing — full coverage.", "ఏదీ తప్పిపోలేదు — పూర్తి కవరేజ్.", "कुछ नहीं छूटा — पूरा कवरेज।")}</p>
          ) : (
            <>
              <div className="flex flex-wrap gap-1.5">
                {result.missingSkills.map((s) => (
                  <span key={s} className="rounded-full border border-red-400/30 bg-red-400/10 px-2.5 py-1 text-xs capitalize text-red-300">
                    {s}
                  </span>
                ))}
              </div>
              <p className="mt-2.5 text-[11px] text-white/35">
                {t("Add these to your resume only where they are genuinely true.", "ఇవి నిజంగా మీకు ఉంటేనే రెజ్యూమేలో జోడించండి.", "इन्हें रिज़्यूमे में तभी जोड़ें जब ये सच में सही हों।")}
              </p>
            </>
          )}
        </div>
      </div>
    </section>
  );
}

const EVIDENCE_STYLES: Record<EvidenceItem["level"], { chip: string; label: [string, string, string]; icon: typeof CheckCircle2 }> = {
  verified: { chip: "border-emerald-400/30 bg-emerald-400/10 text-emerald-300", label: ["VERIFIED", "ధృవీకరించబడింది", "सत्यापित"], icon: CheckCircle2 },
  partial: { chip: "border-gold/30 bg-gold/10 text-gold-200", label: ["PARTIAL", "పాక్షికం", "आंशिक"], icon: Info },
  weak: { chip: "border-red-400/30 bg-red-400/10 text-red-300", label: ["WEAK", "బలహీనం", "कमज़ोर"], icon: AlertTriangle },
};

function TrustPanel({ trustScore, items }: { trustScore: number; items: EvidenceItem[] }) {
  const t = useT();
  const label = trustScore >= 75 ? t("High trust", "అధిక విశ్వసనీయత", "उच्च भरोसा")
    : trustScore >= 50 ? t("Medium trust", "మధ్యస్థ విశ్వసనీయత", "मध्यम भरोसा") : t("Low trust", "తక్కువ విశ్వసనీయత", "कम भरोसा");

  return (
    <section className={panel}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-display text-base font-bold text-white">
          <BadgeCheck className="h-4 w-4 text-gold" />
          {t("Trust & Evidence", "విశ్వసనీయత & ఆధారాలు", "भरोसा और प्रमाण")}
        </h2>
        <div className="flex items-center gap-2">
          <span className="text-xs text-white/50">{label}</span>
          <span className={`rounded-lg border border-white/10 bg-white/5 px-3 py-1 font-display text-lg font-bold ${scoreColor(trustScore)}`}>
            {trustScore}
            <span className="text-xs text-white/40">/100</span>
          </span>
        </div>
      </div>

      <p className="mt-2 text-xs text-white/45">
        {t("How well the optimized resume's claims are backed by your original. Higher = safer in interviews.", "మెరుగుపరిచిన రెజ్యూమేలోని విషయాలకు మీ అసలు రెజ్యూమే ఎంత ఆధారమో చూపుతుంది. ఎక్కువైతే ఇంటర్వ్యూలో సురక్షితం.", "सुधरे रिज़्यूमे के दावों को मूल रिज़्यूमे कितना समर्थन देता है। अधिक = इंटरव्यू में सुरक्षित।")}
      </p>

      {items.length > 0 && (
        <>
          <h3 className="mb-3 mt-6 text-[10px] font-bold uppercase tracking-wider text-white/40">{t("Skill evidence map", "నైపుణ్య ఆధారాల పటం", "कौशल प्रमाण मानचित्र")}</h3>
          <ul className="space-y-2">
            {items.map((item) => {
              const style = EVIDENCE_STYLES[item.level];
              const Icon = style.icon;
              return (
                <li key={item.claim} className="rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Icon className="h-4 w-4 shrink-0 text-white/50" />
                    <span className="font-semibold capitalize text-white">{item.claim}</span>
                    <span className={`rounded border px-1.5 py-0.5 text-[9px] font-bold tracking-wider ${style.chip}`}>{t(...style.label)}</span>
                  </div>
                  <p className="mt-1.5 pl-6 text-xs text-white/45">{item.detail}</p>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}

const SEVERITY_STYLES: Record<SkillGap["severity"], string> = {
  critical: "border-red-400/40 bg-red-400/10 text-red-300",
  high: "border-gold/40 bg-gold/10 text-gold-200",
  moderate: "border-white/15 bg-white/5 text-white/60",
};

const SEVERITY_NAMES: Record<SkillGap["severity"], [string, string, string]> = {
  critical: ["Critical", "కీలకం", "गंभीर"],
  high: ["High", "అధికం", "उच्च"],
  moderate: ["Moderate", "మధ్యస్థం", "मध्यम"],
};

function GapsPanel({ gaps }: { gaps: SkillGap[] }) {
  const t = useT();
  const counts = gaps.reduce<Record<string, number>>((acc, g) => ({ ...acc, [g.severity]: (acc[g.severity] ?? 0) + 1 }), {});

  return (
    <section className={panel}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-bold text-white">{t("Skill Gaps", "నైపుణ్య లోపాలు", "कौशल की कमियाँ")}</h2>
          <p className="mt-0.5 text-xs text-white/45">
            {t(`${gaps.length} gap${gaps.length === 1 ? "" : "s"} identified — address these to strengthen your application`,
              `${gaps.length} లోపాలు గుర్తించాం — మీ దరఖాస్తును బలపరచడానికి వీటిని సరిచేయండి`,
              `${gaps.length} कमियाँ मिलीं — आवेदन मज़बूत करने के लिए इन्हें दूर करें`)}
          </p>
        </div>
        <div className="flex gap-1.5">
          {counts.critical && (
            <span className="rounded-full border border-red-400/40 bg-red-400/10 px-2.5 py-1 text-[10px] font-bold text-red-300">
              {counts.critical} {t(...SEVERITY_NAMES.critical)}
            </span>
          )}
          {counts.high && (
            <span className="rounded-full border border-gold/40 bg-gold/10 px-2.5 py-1 text-[10px] font-bold text-gold-200">
              {counts.high} {t(...SEVERITY_NAMES.high)}
            </span>
          )}
        </div>
      </div>

      <ul className="mt-4 space-y-2">
        {gaps.map((gap) => (
          <li key={gap.skill} className="flex flex-wrap items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
            <span className="font-semibold capitalize text-white">{gap.skill}</span>
            <span className={`rounded border px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider ${SEVERITY_STYLES[gap.severity]}`}>
              {t(...SEVERITY_NAMES[gap.severity])}
            </span>
            <span className="w-full text-xs text-white/45">{gap.reason}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ComparePanel({ result, originalText, delta }: { result: OptimizationResult; originalText: string; delta: number }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  const [view, setView] = useState<"after" | "compare">("after");

  async function copy() {
    try {
      await navigator.clipboard.writeText(toPlainText(result));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <section className={panel}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex flex-wrap items-center gap-2 font-display text-base font-bold text-white">
          {t("Your Optimized Resume", "మీ మెరుగుపరిచిన రెజ్యూమే", "आपका सुधरा रिज़्यूमे")}
          <span className="rounded border border-red-400/30 bg-red-400/10 px-2 py-0.5 text-xs font-bold text-red-300">{result.before.overall}</span>
          <span className="text-white/30">→</span>
          <span className="rounded border border-emerald-400/30 bg-emerald-400/10 px-2 py-0.5 text-xs font-bold text-emerald-300">{result.after.overall}</span>
          <span className="text-xs font-semibold text-emerald-400">
            {delta >= 0 ? "+" : ""}
            {delta} {t("pts", "పాయింట్లు", "अंक")}
          </span>
        </h2>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-lg border border-white/15 p-0.5">
            {(["after", "compare"] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setView(mode)}
                className={`rounded-md px-3 py-1 text-xs font-semibold transition ${
                  view === mode ? "bg-gold text-brand-black" : "text-white/60 hover:text-white"
                }`}
              >
                {mode === "after" ? t("Final resume", "తుది రెజ్యూమే", "अंतिम रिज़्यूमे") : t("Compare", "పోల్చండి", "तुलना करें")}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={copy}
            className="rounded-lg border border-white/15 px-3 py-1.5 text-xs font-semibold text-white/70 transition hover:border-gold hover:text-gold"
          >
            {copied ? t("Copied ✓", "కాపీ అయింది ✓", "कॉपी हुआ ✓") : t("Copy text", "టెక్స్ట్ కాపీ", "टेक्स्ट कॉपी करें")}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="flex items-center gap-1.5 rounded-lg bg-gold px-3.5 py-1.5 text-xs font-bold text-brand-black transition hover:bg-gold-500"
          >
            <Download className="h-3.5 w-3.5" />
            {t("Download PDF", "PDF డౌన్‌లోడ్", "PDF डाउनलोड")}
          </button>
        </div>
      </div>

      {view === "after" ? (
        <div className="mt-4 overflow-x-auto rounded-xl bg-white/5 p-3 sm:p-5">
          <div className="shadow-[0_10px_40px_rgba(0,0,0,0.5)]">
            <ResumeDocument sections={result.optimizedSections} />
          </div>
        </div>
      ) : (
        <div className="mt-4 grid gap-4 lg:grid-cols-2">
          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-white/40">{t("Before — your original", "ముందు — మీ అసలు", "पहले — आपका मूल")}</span>
              <span className="rounded border border-red-400/30 bg-red-400/10 px-2 py-0.5 text-[10px] font-bold text-red-300">
                {t("Score", "స్కోర్", "स्कोर")}: {result.before.overall}
              </span>
            </div>
            <pre className="h-[520px] overflow-auto whitespace-pre-wrap rounded-xl border border-white/10 bg-white p-5 font-sans text-[10px] leading-relaxed text-neutral-700">
              {originalText}
            </pre>
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-white/40">{t("After — optimized", "తర్వాత — మెరుగుపరిచినది", "बाद में — सुधारा गया")}</span>
              <span className="rounded border border-emerald-400/30 bg-emerald-400/10 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                {t("Score", "స్కోర్", "स्कोर")}: {result.after.overall} · {t("ATS-optimized ✓", "ATS కు అనుకూలం ✓", "ATS अनुकूल ✓")}
              </span>
            </div>
            <div className="h-[520px] overflow-auto rounded-xl border border-gold/30 bg-white/5 p-3">
              <ResumeDocument sections={result.optimizedSections} scale={0.62} />
            </div>
          </div>
        </div>
      )}

      <p className="mt-3 text-center text-xs text-white/35">
        {t("Download PDF opens your browser's print dialog — choose", "PDF డౌన్‌లోడ్ బ్రౌజర్ ప్రింట్ విండోను తెరుస్తుంది — శుభ్రమైన A4 పత్రం కోసం", "PDF डाउनलोड ब्राउज़र का प्रिंट विंडो खोलता है — साफ़ A4 दस्तावेज़ के लिए")}{" "}
        <strong className="text-white/60">{t("Save as PDF", "Save as PDF ఎంచుకోండి", "Save as PDF चुनें")}</strong>{t(" for a clean, ATS-safe A4 document.", ".", "।")}
      </p>

      {/* Print target. Hidden on screen; globals.css makes this the only
          visible node when printing, so the PDF is the resume alone. */}
      <div id="resume-print-root" aria-hidden>
        <ResumeDocument sections={result.optimizedSections} />
      </div>
    </section>
  );
}

/** Flattens the optimized resume for the clipboard. */
function toPlainText(result: OptimizationResult): string {
  const s = result.optimizedSections;
  const lines: string[] = [];

  if (s.contact.fullName) lines.push(s.contact.fullName);
  const contactLine = [s.contact.phone, s.contact.email, s.contact.location].filter(Boolean).join(" · ");
  if (contactLine) lines.push(contactLine);

  if (s.summary) lines.push("", "PROFESSIONAL SUMMARY", s.summary);
  if (s.skills.length) lines.push("", "TECHNICAL SKILLS", s.skills.join(", "));

  if (s.experience.length) {
    lines.push("", "EXPERIENCE");
    for (const e of s.experience) {
      lines.push(`${[e.role, e.organization].filter(Boolean).join(" — ")}${e.years ? ` (${e.years})` : ""}`);
      for (const b of e.bullets) lines.push(`- ${b}`);
    }
  }

  if (s.projects.length) {
    lines.push("", "PROJECTS");
    for (const p of s.projects) {
      lines.push(`${p.name}${p.stack ? ` — ${p.stack}` : ""}`);
      for (const b of p.bullets) lines.push(`- ${b}`);
    }
  }

  if (s.education.length) {
    lines.push("", "EDUCATION");
    for (const e of s.education) {
      lines.push(`${e.institution}${e.years ? ` (${e.years})` : ""}`);
      if (e.degree) lines.push(e.degree);
      if (e.detail) lines.push(e.detail);
    }
  }

  if (s.certifications.length) {
    lines.push("", "CERTIFICATIONS");
    for (const c of s.certifications) {
      lines.push([c.name, c.issuer, c.year].filter(Boolean).join(" — "));
    }
  }

  return lines.join("\n");
}
