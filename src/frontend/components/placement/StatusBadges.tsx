"use client";

import type { ExamPipelineStatus, PaperStatus } from "@/shared/placement/types";
import { useT } from "@/frontend/components/i18n/lang-context";

const EXAM_STATUS_STYLES: Record<ExamPipelineStatus, { label: [string, string, string]; className: string }> = {
  draft: { label: ["Draft", "ముసాయిదా", "मसौदा"], className: "bg-surface-grey text-ink-soft border-surface-border" },
  researching: { label: ["Researching", "పరిశోధిస్తోంది", "शोध जारी"], className: "bg-gold-50 text-gold-700 border-gold-200" },
  extracting: { label: ["Extracting", "సంగ్రహిస్తోంది", "निकाल रहा है"], className: "bg-gold-50 text-gold-700 border-gold-200" },
  processing: { label: ["Processing", "ప్రాసెస్ అవుతోంది", "प्रोसेस हो रहा है"], className: "bg-gold-50 text-gold-700 border-gold-200" },
  reviewing: { label: ["AI Reviewing", "AI సమీక్షిస్తోంది", "AI समीक्षा कर रहा है"], className: "bg-gold-50 text-gold-700 border-gold-200" },
  generating: { label: ["Generating", "రూపొందిస్తోంది", "बना रहा है"], className: "bg-gold-50 text-gold-700 border-gold-200" },
  review: { label: ["Needs review", "సమీక్ష అవసరం", "समीक्षा आवश्यक"], className: "bg-cyberOrange-50 text-cyberOrange-700 border-cyberOrange-200" },
  approved: { label: ["Approved", "ఆమోదించబడింది", "स्वीकृत"], className: "bg-maroon-50 text-maroon-500 border-maroon-100" },
  published: { label: ["Published", "ప్రచురించబడింది", "प्रकाशित"], className: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  failed: { label: ["Failed", "విఫలమైంది", "विफल"], className: "bg-red-50 text-red-700 border-red-200" },
};

export function ExamStatusBadge({ status }: { status: ExamPipelineStatus }) {
  const t = useT();
  const style = EXAM_STATUS_STYLES[status] ?? EXAM_STATUS_STYLES.draft;
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${style.className}`}>
      {["researching", "extracting", "processing", "reviewing", "generating"].includes(status) && (
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-current" />
      )}
      {t(...style.label)}
    </span>
  );
}

const PAPER_STATUS_STYLES: Record<PaperStatus, string> = {
  draft: "bg-surface-grey text-ink-soft border-surface-border",
  review: "bg-cyberOrange-50 text-cyberOrange-700 border-cyberOrange-200",
  approved: "bg-maroon-50 text-maroon-500 border-maroon-100",
  published: "bg-emerald-50 text-emerald-700 border-emerald-200",
  archived: "bg-surface-grey text-ink-muted border-surface-border",
};

const PAPER_STATUS_NAMES: Record<PaperStatus, [string, string, string]> = {
  draft: ["Draft", "ముసాయిదా", "मसौदा"],
  review: ["Review", "సమీక్ష", "समीक्षा"],
  approved: ["Approved", "ఆమోదించబడింది", "स्वीकृत"],
  published: ["Published", "ప్రచురించబడింది", "प्रकाशित"],
  archived: ["Archived", "ఆర్కైవ్", "संग्रहीत"],
};

export function PaperStatusBadge({ status }: { status: PaperStatus }) {
  const t = useT();
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-semibold capitalize ${PAPER_STATUS_STYLES[status] ?? PAPER_STATUS_STYLES.draft}`}>
      {PAPER_STATUS_NAMES[status] ? t(...PAPER_STATUS_NAMES[status]) : status}
    </span>
  );
}

const STEP_LABELS: Record<string, [string, string, string]> = {
  research: ["Web Search", "వెబ్ శోధన", "वेब खोज"],
  extract: ["Extraction", "సంగ్రహణ", "निष्कर्षण"],
  process: ["Processing", "ప్రాసెసింగ్", "प्रोसेसिंग"],
  review: ["AI Reviewer", "AI సమీక్షకుడు", "AI समीक्षक"],
  generate: ["Paper Generation", "ప్రశ్నపత్రం తయారీ", "प्रश्नपत्र निर्माण"],
};

export function PipelineSteps({
  steps,
}: {
  steps: Array<{ step: string; status: "pending" | "running" | "done" | "failed"; message?: string | null }>;
}) {
  const t = useT();
  const order = ["research", "extract", "process", "review", "generate"];
  const sorted = [...steps].sort((a, b) => order.indexOf(a.step) - order.indexOf(b.step));

  return (
    <ol className="space-y-2">
      {sorted.map((step) => (
        <li key={step.step} className="flex items-start gap-3 rounded-xl border border-surface-border bg-white p-3">
          <span
            className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
              step.status === "done"
                ? "bg-emerald-100 text-emerald-700"
                : step.status === "running"
                  ? "bg-gold-100 text-gold-700"
                  : step.status === "failed"
                    ? "bg-red-100 text-red-700"
                    : "bg-surface-grey text-ink-muted"
            }`}
          >
            {step.status === "done" ? "✓" : step.status === "failed" ? "✕" : order.indexOf(step.step) + 1}
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-navy">
              {STEP_LABELS[step.step] ? t(...STEP_LABELS[step.step]) : step.step}
              {step.status === "running" && <span className="ml-2 animate-pulse text-xs font-normal text-gold-700">{t("running…", "నడుస్తోంది…", "चल रहा है…")}</span>}
            </p>
            {step.message && <p className="mt-0.5 text-xs leading-relaxed text-ink-muted">{step.message}</p>}
          </div>
        </li>
      ))}
    </ol>
  );
}