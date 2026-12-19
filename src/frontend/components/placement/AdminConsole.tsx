"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ExamStatusBadge, PipelineSteps } from "./StatusBadges";
import { useLang, useT } from "@/frontend/components/i18n/lang-context";

interface ExamRow {
  id: string;
  name: string;
  description: string | null;
  status: string;
  error_message: string | null;
  created_at: string;
}

interface StepRow {
  step: string;
  status: "pending" | "running" | "done" | "failed";
  message: string | null;
}

interface ExamWithSteps extends ExamRow {
  steps: StepRow[];
}

export function AdminConsole() {
  const t = useT();
  const lang = useLang();
  const [exams, setExams] = useState<ExamWithSteps[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const pollingRef = useRef<Set<string>>(new Set());

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/placement/exams");
      if (!response.ok) {
        setError(t("Could not load exams.", "పరీక్షలు లోడ్ కాలేదు.", "परीक्षाएँ लोड नहीं हुईं।"));
        return;
      }
      const payload = (await response.json()) as { exams: Array<ExamRow & { exam_research?: unknown }> };
      const rows: ExamWithSteps[] = [];
      for (const exam of payload.exams) {
        if (["researching", "extracting", "processing", "reviewing", "generating"].includes(exam.status)) {
          pollingRef.current.add(exam.id);
        }
        let steps: StepRow[] = [];
        if (pollingRef.current.has(exam.id)) {
          try {
            const statusResponse = await fetch(`/api/placement/exams/${exam.id}`);
            if (statusResponse.ok) {
              const statusPayload = (await statusResponse.json()) as { steps?: StepRow[] };
              steps = statusPayload.steps ?? [];
            }
          } catch {
            // Poll failures are transient; the row keeps its exam-level status.
          }
        }
        rows.push({ ...exam, steps });
      }
      setExams(rows);
      setError(null);
    } catch {
      setError(t("Network error while loading exams.", "పరీక్షలు లోడ్ చేసేటప్పుడు నెట్‌వర్క్ లోపం.", "परीक्षाएँ लोड करते समय नेटवर्क त्रुटि।"));
    }
  }, []);

  useEffect(() => {
    void load();
    const interval = setInterval(() => void load(), 4000);
    return () => clearInterval(interval);
  }, [load]);

  const createExam = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/placement/exams", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, description }),
      });
      const payload = (await response.json()) as { error?: string; exam?: ExamRow };
      if (!response.ok) {
        setError(payload.error ?? t("Could not create the exam.", "పరీక్ష సృష్టించలేకపోయాం.", "परीक्षा नहीं बन सकी।"));
        return;
      }
      setName("");
      setDescription("");
      await load();
    } catch {
      setError(t("Network error while creating the exam.", "పరీక్ష సృష్టించేటప్పుడు నెట్‌వర్క్ లోపం.", "परीक्षा बनाते समय नेटवर्क त्रुटि।"));
    } finally {
      setBusy(false);
    }
  };

  const runPipeline = async (examId: string) => {
    setError(null);
    try {
      const response = await fetch(`/api/placement/exams/${examId}`, { method: "POST" });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(payload.error ?? t("Could not start the pipeline.", "పైప్‌లైన్ ప్రారంభం కాలేదు.", "पाइपलाइन शुरू नहीं हुई।"));
        return;
      }
      pollingRef.current.add(examId);
      await load();
    } catch {
      setError(t("Network error while starting the pipeline.", "పైప్‌లైన్ ప్రారంభించేటప్పుడు నెట్‌వర్క్ లోపం.", "पाइपलाइन शुरू करते समय नेटवर्क त्रुटि।"));
    }
  };

  return (
    <div className="space-y-8">
      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
      )}

      {/* Create exam */}
      <section className="rounded-2xl border border-surface-border bg-white p-6 shadow-card">
        <h2 className="font-display text-lg font-bold text-navy">{t("Create an exam request", "పరీక్ష అభ్యర్థన సృష్టించండి", "परीक्षा अनुरोध बनाएँ")}</h2>
        <p className="mt-1 text-sm text-ink-muted">
          {t("Enter the exam name — the pipeline researches the real internet, builds a predicted paper, and hands it to the review workspace.", "పరీక్ష పేరు ఇవ్వండి — పైప్‌లైన్ అసలు ఇంటర్నెట్‌లో పరిశోధించి, అంచనా పత్రం తయారు చేసి సమీక్ష వర్క్‌స్పేస్‌కు పంపుతుంది.", "परीक्षा का नाम दें — पाइपलाइन असली इंटरनेट पर शोध करके अनुमानित प्रश्नपत्र बनाती है और समीक्षा वर्कस्पेस को भेजती है।")}
        </p>
        <form onSubmit={createExam} className="mt-4 grid gap-3 sm:grid-cols-[1fr_1.5fr_auto]">
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder={t("Exam name (e.g. TCS NQT)", "పరీక్ష పేరు (ఉదా. TCS NQT)", "परीक्षा का नाम (जैसे TCS NQT)")}
            aria-label={t("Exam name", "పరీక్ష పేరు", "परीक्षा का नाम")}
            required
            minLength={2}
            maxLength={120}
            className="rounded-lg border border-surface-border bg-surface-form px-3 py-2.5 text-sm outline-none focus:border-crimson"
          />
          <input
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder={t("Optional description (target audience, year…)", "ఐచ్ఛిక వివరణ (లక్ష్య విద్యార్థులు, సంవత్సరం…)", "वैकल्पिक विवरण (लक्षित विद्यार्थी, वर्ष…)")}
            aria-label={t("Description", "వివరణ", "विवरण")}
            className="rounded-lg border border-surface-border bg-surface-form px-3 py-2.5 text-sm outline-none focus:border-crimson"
          />
          <button
            type="submit"
            disabled={busy}
            className="rounded-lg bg-navy px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-navy-700 disabled:opacity-50"
          >
            {busy ? t("Creating…", "సృష్టిస్తోంది…", "बन रहा है…") : t("Create & research", "సృష్టించి పరిశోధించండి", "बनाएँ और शोध करें")}
          </button>
        </form>
      </section>

      {/* Exam list */}
      <section>
        <h2 className="font-display text-lg font-bold text-navy">{t("Exam requests", "పరీక్ష అభ్యర్థనలు", "परीक्षा अनुरोध")}</h2>
        {exams.length === 0 && (
          <p className="mt-3 rounded-xl border border-dashed border-surface-border bg-white p-6 text-sm text-ink-muted">
            {t("No exams yet. Create one above — try “TCS NQT”.", "ఇంకా పరీక్షలు లేవు. పైన ఒకటి సృష్టించండి — “TCS NQT” ప్రయత్నించండి.", "अभी कोई परीक्षा नहीं। ऊपर एक बनाएँ — “TCS NQT” आज़माएँ।")}
          </p>
        )}
        <div className="mt-4 space-y-4">
          {exams.map((exam) => (
            <div key={exam.id} className="rounded-2xl border border-surface-border bg-white p-5 shadow-card">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-display text-base font-bold text-navy">{exam.name}</h3>
                  {exam.description && <p className="mt-0.5 text-sm text-ink-soft">{exam.description}</p>}
                  <p className="mt-1 text-xs text-ink-muted">
                    {t("Created", "సృష్టించిన తేదీ", "बनाई गई")} {new Date(exam.created_at).toLocaleDateString(lang + "-IN")}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <ExamStatusBadge status={exam.status as never} />
                  {["draft", "failed"].includes(exam.status) && (
                    <button
                      onClick={() => void runPipeline(exam.id)}
                      className="rounded-lg bg-gold px-4 py-2 text-sm font-semibold text-navy transition hover:bg-gold-400"
                    >
                      {exam.status === "failed" ? t("Retry pipeline", "పైప్‌లైన్ మళ్ళీ నడపండి", "पाइपलाइन फिर चलाएँ") : t("Run AI pipeline", "AI పైప్‌లైన్ నడపండి", "AI पाइपलाइन चलाएँ")}
                    </button>
                  )}
                  {["review", "approved"].includes(exam.status) && (
                    <a
                      href="/placement-portal/review"
                      className="rounded-lg border border-navy px-4 py-2 text-sm font-semibold text-navy transition hover:bg-navy hover:text-white"
                    >
                      {t("Review paper →", "ప్రశ్నపత్రం సమీక్షించండి →", "प्रश्नपत्र की समीक्षा करें →")}
                    </a>
                  )}
                </div>
              </div>

              {exam.status === "failed" && exam.error_message && (
                <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">{exam.error_message}</p>
              )}

              {pollingRef.current.has(exam.id) && (
                <div className="mt-4">
                  <PipelineSteps steps={exam.steps} />
                </div>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}