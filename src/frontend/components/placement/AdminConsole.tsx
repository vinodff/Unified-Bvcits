"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ExamStatusBadge, PipelineSteps } from "./StatusBadges";
import { useLang } from "@/frontend/components/i18n/lang-context";
import { DEPARTMENT_OPTIONS } from "@/shared/auth/roles";
import { tri } from "@/shared/bridge/shared";

interface ExamRow {
  id: string;
  name: string;
  description: string | null;
  status: string;
  error_message: string | null;
  created_at: string;
  practice_paper_id: string | null;
  practice_department: string | null;
  practice_mail_mode: "live" | "sandbox" | null;
  practice_mail_count: number | null;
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
  const lang = useLang();
  const t = useCallback((en: string, te: string, hi: string) => tri(lang, en, te, hi), [lang]);
  const [exams, setExams] = useState<ExamWithSteps[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [department, setDepartment] = useState("");
  const [mode, setMode] = useState<"live" | "sandbox" | null>(null);
  const pollingRef = useRef<Set<string>>(new Set());
  const requestRef = useRef<{ key: string; id: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/placement/exams");
      if (!response.ok) {
        setLoadError(t("Could not load exams.", "పరీక్షలు లోడ్ కాలేదు.", "परीक्षाएँ लोड नहीं हुईं।"));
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
      setLoadError(null);
    } catch {
      setLoadError(t("Network error while loading exams.", "పరీక్షలు లోడ్ చేసేటప్పుడు నెట్‌వర్క్ లోపం.", "परीक्षाएँ लोड करते समय नेटवर्क त्रुटि।"));
    }
  }, [t]);

  useEffect(() => {
    void load();
    const interval = setInterval(() => void load(), 4000);
    return () => clearInterval(interval);
  }, [load]);

  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/placement/practice", { signal: controller.signal }).then(async (response) => {
      if (response.ok) setMode((await response.json()).mode);
    }).catch(() => {});
    return () => controller.abort();
  }, []);

  const createExam = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const draft = submitter?.getAttribute("value") === "draft";
    const key = JSON.stringify([name, description, department]);
    try {
      if (!draft && requestRef.current?.key !== key) requestRef.current = { key, id: crypto.randomUUID() };
      const response = await fetch(draft ? "/api/placement/exams" : "/api/placement/practice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draft ? { name, description } : {
          id: requestRef.current?.id, name, description, department: department || null,
        }),
      });
      const payload = (await response.json()) as { error?: string; exam?: ExamRow };
      if (!response.ok) {
        setError(payload.error ?? t("Could not create the exam.", "పరీక్ష సృష్టించలేకపోయాం.", "परीक्षा नहीं बन सकी।"));
        return;
      }
      setName("");
      setDescription("");
      requestRef.current = null;
      setNotice(draft ? t("Draft created.", "డ్రాఫ్ట్ సృష్టించబడింది.", "ड्राफ़्ट बन गया।") :
        t("Preparation queued. Both links will appear here when ready.", "తయారీ క్యూలో ఉంది. సిద్ధమైన తర్వాత రెండు లింకులు ఇక్కడ కనిపిస్తాయి.", "तैयारी शुरू होगी। दोनों लिंक तैयार होने पर यहाँ दिखेंगे।"));
      await load();
    } catch {
      setError(t("Network error while creating the exam.", "పరీక్ష సృష్టించేటప్పుడు నెట్‌వర్క్ లోపం.", "परीक्षा बनाते समय नेटवर्क त्रुटि।"));
    } finally {
      setBusy(false);
    }
  };

  const runPipeline = async (exam: ExamRow) => {
    setError(null);
    try {
      const response = exam.practice_mail_mode ? await fetch("/api/placement/practice", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: exam.id, action: "retry" }),
      }) : await fetch(`/api/placement/exams/${exam.id}`, { method: "POST" });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(payload.error ?? t("Could not start the pipeline.", "పైప్‌లైన్ ప్రారంభం కాలేదు.", "पाइपलाइन शुरू नहीं हुई।"));
        return;
      }
      pollingRef.current.add(exam.id);
      await load();
    } catch {
      setError(t("Network error while starting the pipeline.", "పైప్‌లైన్ ప్రారంభించేటప్పుడు నెట్‌వర్క్ లోపం.", "पाइपलाइन शुरू करते समय नेटवर्क त्रुटि।"));
    }
  };

  return (
    <div className="space-y-8">
      {(error || loadError) && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error ?? loadError}</div>
      )}

      {/* Create exam */}
      <section className="rounded-2xl border border-surface-border bg-white p-6 shadow-card">
        <h2 className="font-display text-xl font-bold text-navy">{t("Company placement practice", "కంపెనీ ప్లేస్‌మెంట్ ప్రాక్టీస్", "कंपनी प्लेसमेंट अभ्यास")}</h2>
        <p className="mt-1 text-sm text-ink-muted">
          {t("Enter a company or exam name. We’ll research its syllabus and pattern, publish a practice exam and mock interview, and email both links to eligible students with email alerts on.", "కంపెనీ లేదా పరీక్ష పేరు నమోదు చేయండి. సిలబస్, పరీక్ష విధానాన్ని పరిశోధించి ప్రాక్టీస్ పరీక్ష, మాక్ ఇంటర్వ్యూ లింకులను అర్హులైన విద్యార్థులకు మెయిల్ చేస్తాం.", "कंपनी या परीक्षा का नाम दर्ज करें। हम पाठ्यक्रम और पैटर्न के आधार पर अभ्यास परीक्षा और मॉक इंटरव्यू प्रकाशित करेंगे और पात्र छात्रों को दोनों लिंक ईमेल करेंगे।")}
        </p>
        <form onSubmit={createExam} className="mt-5 grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1.5 text-sm font-semibold text-navy">
            {t("Company or exam name", "కంపెనీ లేదా పరీక్ష పేరు", "कंपनी या परीक्षा का नाम")}
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Infosys, Accenture, TCS NQT"
            required
            minLength={2}
            maxLength={120}
            className="rounded-lg border border-surface-border bg-surface-form px-3 py-2.5 text-sm outline-none focus:border-crimson"
          />
          </label>
          <label className="grid gap-1.5 text-sm font-semibold text-navy">
            {t("Student email audience", "విద్యార్థుల ఇమెయిల్ వర్గం", "ईमेल पाने वाले छात्र")}
            <select value={department} onChange={(event) => setDepartment(event.target.value)}
              className="rounded-lg border border-surface-border bg-surface-form px-3 py-2.5 text-sm">
              <option value="">{t("All departments", "అన్ని విభాగాలు", "सभी विभाग")}</option>
              {DEPARTMENT_OPTIONS.map((option) => <option key={option}>{option}</option>)}
            </select>
          </label>
          <label className="grid gap-1.5 text-sm font-semibold text-navy sm:col-span-2">
            {t("Optional description", "ఐచ్ఛిక వివరణ", "वैकल्पिक विवरण")}
          <input
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder={t("Optional description (target audience, year…)", "ఐచ్ఛిక వివరణ (లక్ష్య విద్యార్థులు, సంవత్సరం…)", "वैकल्पिक विवरण (लक्षित विद्यार्थी, वर्ष…)")}
            maxLength={500}
            className="rounded-lg border border-surface-border bg-surface-form px-3 py-2.5 text-sm outline-none focus:border-crimson"
          />
          </label>
          <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
          <button
            type="submit"
            value="practice"
            disabled={busy}
            className="rounded-lg bg-navy px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-navy-700 disabled:opacity-50"
          >
            {busy ? t("Saving…", "సేవ్ చేస్తోంది…", "सहेजा जा रहा है…") : t("Prepare and email both", "రెండింటినీ సిద్ధం చేసి మెయిల్ చేయండి", "दोनों तैयार करें और ईमेल भेजें")}
          </button>
          <button type="submit" value="draft" disabled={busy} className="rounded-lg border border-surface-border px-4 py-2.5 text-sm font-semibold text-navy hover:bg-surface-grey disabled:opacity-50">
            {t("Create exam draft", "పరీక్ష డ్రాఫ్ట్ సృష్టించండి", "परीक्षा का ड्राफ़्ट बनाएँ")}
          </button>
          </div>
          {mode === "sandbox" && <p className="text-sm text-ink-muted sm:col-span-2">{t("Email sandbox is active. Invitations stay in the outbox.", "ఇమెయిల్ శాండ్‌బాక్స్ సక్రియంగా ఉంది. ఆహ్వానాలు ఔట్‌బాక్స్‌లో ఉంటాయి.", "ईमेल सैंडबॉक्स चालू है। आमंत्रण आउटबॉक्स में रहेंगे।")}</p>}
          {notice && <p role="status" className="text-sm text-ink-soft sm:col-span-2">{notice}</p>}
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
                  {(exam.status === "failed" || (exam.status === "draft" && !exam.practice_mail_mode)) && (
                    <button
                      onClick={() => void runPipeline(exam)}
                      className="rounded-lg bg-gold px-4 py-2 text-sm font-semibold text-navy transition hover:bg-gold-400"
                    >
                      {exam.status === "failed" ? t("Retry pipeline", "పైప్‌లైన్ మళ్ళీ నడపండి", "पाइपलाइन फिर चलाएँ") : t("Run AI pipeline", "AI పైప్‌లైన్ నడపండి", "AI पाइपलाइन चलाएँ")}
                    </button>
                  )}
                  {!exam.practice_mail_mode && ["review", "approved"].includes(exam.status) && (
                    <a
                      href="/placement-portal/review"
                      className="rounded-lg border border-navy px-4 py-2 text-sm font-semibold text-navy transition hover:bg-navy hover:text-white"
                    >
                      {t("Review paper →", "ప్రశ్నపత్రం సమీక్షించండి →", "प्रश्नपत्र की समीक्षा करें →")}
                    </a>
                  )}
                </div>
              </div>

              {exam.practice_mail_mode && <p className="mt-3 text-sm text-ink-muted">
                {exam.practice_department ?? t("All departments", "అన్ని విభాగాలు", "सभी विभाग")} · {exam.practice_mail_mode === "sandbox" ? t("Sandbox email", "శాండ్‌బాక్స్ ఇమెయిల్", "सैंडबॉक्स ईमेल") : t("Student email", "విద్యార్థుల ఇమెయిల్", "छात्र ईमेल")}
                {exam.status === "published" && (exam.practice_mail_count === null ? t(" · Queuing invitations", " · ఆహ్వానాలు క్యూలో చేరుతున్నాయి", " · आमंत्रण कतार में जोड़े जा रहे हैं") : ` · ${t(`${exam.practice_mail_count} invitations queued`, `${exam.practice_mail_count} ఆహ్వానాలు క్యూలో ఉన్నాయి`, `${exam.practice_mail_count} आमंत्रण कतार में हैं`)}`)}
              </p>}
              {exam.practice_paper_id && <div className="mt-3 flex flex-wrap gap-4 text-sm font-semibold text-navy underline underline-offset-4">
                <a href={`/placement-portal/exam/${exam.practice_paper_id}`}>{t("Open practice exam", "ప్రాక్టీస్ పరీక్ష తెరవండి", "अभ्यास परीक्षा खोलें")}</a>
                <a href={`/placement-portal/interview/${exam.id}`}>{t("Open mock interview", "మాక్ ఇంటర్వ్యూ తెరవండి", "मॉक इंटरव्यू खोलें")}</a>
              </div>}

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
