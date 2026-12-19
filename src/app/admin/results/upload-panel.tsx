"use client";

import { useRef, useState, type DragEvent } from "react";
import { useRouter } from "next/navigation";

import {
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  KeyRound,
  Loader2,
  UploadCloud,
  XCircle,
} from "@/frontend/components/ui/icons";
import type { ImportSummary, ParseIssue, SheetReport } from "@/shared/results/types";
import type { Lang } from "@/shared/bridge/shared";
import { LangProvider, useT } from "@/frontend/components/i18n/lang-context";

/**
 * The upload half of the results portal.
 *
 * Deliberately drag-a-file-and-go: the only genuinely required input is the
 * file. Every metadata field has a sensible fallback on the server, because the
 * person doing this is an exam-branch clerk with a folder of sheets, not
 * someone who wants to fill a form first.
 *
 * The upload lands as a DRAFT. Nothing here can publish — that is a separate,
 * deliberate click on the batch below, so a wrong file is a recoverable
 * mistake rather than an instant notification to the whole college.
 */

const ACCEPT = ".xlsx,.xls,.xlsm,.csv";

interface ImportResponse {
  batchId: string;
  summary: ImportSummary;
  issues: ParseIssue[];
  issueCount: number;
  sheets: SheetReport[];
  newStudents: number;
  sampleHallTickets: string[];
}

interface ErrorResponse {
  error: string;
  issues?: ParseIssue[];
  sheets?: SheetReport[];
}


export default function UploadPanel({ lang }: { lang: Lang }) {
  return (
    <LangProvider value={lang}>
      <UploadForm />
    </LangProvider>
  );
}

function UploadForm() {
  const t = useT();
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

  const [file, setFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ImportResponse | null>(null);
  const [error, setError] = useState<ErrorResponse | null>(null);

  function chooseFile(next: File | null) {
    setFile(next);
    setResult(null);
    setError(null);
  }

  function onDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setDragging(false);
    const dropped = event.dataTransfer.files?.[0];
    if (dropped) chooseFile(dropped);
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || busy) return;

    setBusy(true);
    setResult(null);
    setError(null);

    const body = new FormData(event.currentTarget);
    body.set("file", file);

    try {
      const response = await fetch("/api/results/import", { method: "POST", body });
      const payload = await response.json();

      if (!response.ok) {
        setError(payload as ErrorResponse);
        return;
      }

      setResult(payload as ImportResponse);
      setFile(null);
      formRef.current?.reset();
      // Bring the new draft into the batch list below without a full reload.
      router.refresh();
    } catch {
      setError({ error: t("The upload did not reach the server. Check your connection and try again.", "అప్‌లోడ్ సర్వర్‌కు చేరలేదు. కనెక్షన్ చూసి మళ్ళీ ప్రయత్నించండి.", "अपलोड सर्वर तक नहीं पहुँचा। कनेक्शन जाँचकर फिर प्रयास करें।") });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form ref={formRef} onSubmit={onSubmit} className="space-y-5">
      <label
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className={`flex cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed px-6 py-10 text-center transition ${
          dragging
            ? "border-gold-400 bg-gold-50"
            : "border-surface-border bg-surface-subtle hover:border-gold-300 hover:bg-gold-50/40"
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          name="file"
          accept={ACCEPT}
          aria-label={t("Results sheet", "ఫలితాల షీట్", "परिणाम शीट")}
          className="sr-only"
          onChange={(e) => chooseFile(e.target.files?.[0] ?? null)}
        />

        {file ? (
          <>
            <FileSpreadsheet className="h-9 w-9 text-crimson-600" aria-hidden />
            <div>
              <p className="font-semibold text-navy">{file.name}</p>
              <p className="text-sm text-ink-muted">{(file.size / 1024).toFixed(0)} KB · {t("ready to import", "దిగుమతికి సిద్ధం", "आयात के लिए तैयार")}</p>
            </div>
            <span className="text-xs text-ink-faint">{t("Drop another file to replace it", "మార్చడానికి మరో ఫైల్ వేయండి", "बदलने के लिए दूसरी फ़ाइल डालें")}</span>
          </>
        ) : (
          <>
            <UploadCloud className={`h-10 w-10 ${dragging ? "text-gold-600" : "text-ink-faint"}`} aria-hidden />
            <div>
              <p className="font-semibold text-navy">{t("Drop the results sheet here", "ఫలితాల షీట్‌ను ఇక్కడ వేయండి", "परिणाम शीट यहाँ डालें")}</p>
              <p className="text-sm text-ink-muted">{t("or click to choose a file — .xlsx, .xls or .csv", "లేదా ఫైల్ ఎంచుకోవడానికి క్లిక్ చేయండి — .xlsx, .xls లేదా .csv", "या फ़ाइल चुनने के लिए क्लिक करें — .xlsx, .xls या .csv")}</p>
            </div>
            <span className="max-w-md text-xs text-ink-faint">
              {t("Every tab in the workbook is imported. Column headings are matched automatically, so “Hall Ticket No”, “Roll No” and “Regd. No” all work.",
                "వర్క్‌బుక్‌లోని ప్రతి ట్యాబ్ దిగుమతి అవుతుంది. కాలమ్ శీర్షికలు స్వయంచాలకంగా సరిపోలుతాయి — “Hall Ticket No”, “Roll No”, “Regd. No” అన్నీ పనిచేస్తాయి.",
                "वर्कबुक का हर टैब आयात होता है। कॉलम शीर्षक अपने आप मिलाए जाते हैं — “Hall Ticket No”, “Roll No” और “Regd. No” सब चलते हैं।")}
            </span>
          </>
        )}
      </label>

      <fieldset className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" disabled={busy}>
        <legend className="sr-only">{t("Batch details", "బ్యాచ్ వివరాలు", "बैच विवरण")}</legend>

        <Field label={t("Notification title", "ప్రకటన శీర్షిక", "सूचना का शीर्षक")} hint={t("Defaults to the file name", "లేకపోతే ఫైల్ పేరు వాడబడుతుంది", "न देने पर फ़ाइल का नाम")}>
          <input
            type="text"
            name="title"
            placeholder="I B.Tech II Sem Regular — Nov 2024"
            className={INPUT_CLASS}
            maxLength={200}
          />
        </Field>

        <Field label={t("Academic year", "విద్యా సంవత్సరం", "शैक्षणिक वर्ष")}>
          <input type="text" name="academicYear" placeholder="2024-25" className={INPUT_CLASS} maxLength={20} />
        </Field>

        <Field label={t("Semester", "సెమిస్టర్", "सेमेस्टर")}>
          <input type="text" name="semester" placeholder="1-2" className={INPUT_CLASS} maxLength={40} />
        </Field>

        <Field label={t("Exam type", "పరీక్ష రకం", "परीक्षा प्रकार")}>
          <select name="examType" className={INPUT_CLASS} defaultValue="Regular">
            <option value="Regular">{t("Regular", "రెగ్యులర్", "नियमित")}</option>
            <option value="Supplementary">{t("Supplementary", "సప్లిమెంటరీ", "पूरक")}</option>
            <option value="Revaluation">{t("Revaluation", "రీవాల్యుయేషన్", "पुनर्मूल्यांकन")}</option>
          </select>
        </Field>


        <Field label={t("Internal note", "అంతర్గత గమనిక", "आंतरिक टिप्पणी")} hint={t("Not shown to students", "విద్యార్థులకు కనిపించదు", "विद्यार्थियों को नहीं दिखती")}>
          <input type="text" name="notes" placeholder={t("Received from exam branch", "పరీక్షల విభాగం నుండి అందింది", "परीक्षा विभाग से प्राप्त")} className={INPUT_CLASS} maxLength={200} />
        </Field>
      </fieldset>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={!file || busy}
          className="inline-flex items-center gap-2 rounded-full bg-crimson-700 px-6 py-2.5 text-sm font-semibold text-white shadow-card transition hover:bg-crimson-800 disabled:cursor-not-allowed disabled:bg-ink-faint"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <UploadCloud className="h-4 w-4" aria-hidden />}
          {busy ? t("Importing…", "దిగుమతి అవుతోంది…", "आयात हो रहा है…") : t("Import as draft", "ముసాయిదాగా దిగుమతి", "मसौदे के रूप में आयात")}
        </button>
        <p className="text-xs text-ink-muted">
          {t("Imports are always saved as a draft. Nothing reaches students until you publish it below.", "దిగుమతులు ఎప్పుడూ ముసాయిదాగానే సేవ్ అవుతాయి. మీరు క్రింద ప్రచురించే వరకు విద్యార్థులకు కనిపించదు.", "आयात हमेशा मसौदे के रूप में सहेजे जाते हैं। नीचे प्रकाशित करने तक विद्यार्थियों को कुछ नहीं दिखता।")}
        </p>
      </div>

      {busy && (
        <p role="status" className="text-sm text-ink-muted">
          {t("Reading the workbook and writing rows. A large sheet can take a minute — leave this tab open.", "వర్క్‌బుక్ చదివి వరుసలు రాస్తోంది. పెద్ద షీట్‌కు ఒక నిమిషం పట్టవచ్చు — ఈ ట్యాబ్ తెరిచి ఉంచండి.", "वर्कबुक पढ़कर पंक्तियाँ लिखी जा रही हैं। बड़ी शीट में एक मिनट लग सकता है — यह टैब खुला रखें।")}
        </p>
      )}

      {error && <ImportError error={error} />}
      {result && <ImportReport result={result} />}
    </form>
  );
}

const INPUT_CLASS =
  "w-full rounded-lg border border-surface-border bg-white px-3 py-2 text-sm text-ink shadow-sm outline-none transition focus:border-gold-400 focus:ring-2 focus:ring-gold-200";

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="block text-xs font-semibold uppercase tracking-wide text-ink-muted">{label}</span>
      {children}
      {hint && <span className="block text-xs text-ink-faint">{hint}</span>}
    </label>
  );
}

function ImportError({ error }: { error: ErrorResponse }) {
  const t = useT();
  return (
    <div role="alert" className="space-y-3 rounded-xl border border-red-200 bg-red-50 p-4">
      <p className="flex items-start gap-2 text-sm font-semibold text-red-800">
        <XCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        {error.error}
      </p>

      {error.sheets && error.sheets.length > 0 && (
        <div className="text-xs text-red-700">
          <p className="font-semibold">{t("What was found in each tab:", "ప్రతి ట్యాబ్‌లో కనుగొన్నవి:", "हर टैब में क्या मिला:")}</p>
          <ul className="mt-1 space-y-0.5">
            {error.sheets.map((sheet) => (
              <li key={sheet.name}>
                <span className="font-medium">{sheet.name}</span>{" "}
                {sheet.headerRow === null
                  ? t("— no header row recognised", "— శీర్షిక వరుస గుర్తించలేదు", "— कोई शीर्षक पंक्ति नहीं पहचानी गई")
                  : t(`— header on row ${sheet.headerRow}, ${sheet.acceptedRows} rows read`, `— ${sheet.headerRow}వ వరుసలో శీర్షిక, ${sheet.acceptedRows} వరుసలు చదివాం`, `— पंक्ति ${sheet.headerRow} पर शीर्षक, ${sheet.acceptedRows} पंक्तियाँ पढ़ी गईं`)}
              </li>
            ))}
          </ul>
        </div>
      )}

      {error.issues && error.issues.length > 0 && <IssueList issues={error.issues} tone="error" />}
    </div>
  );
}

function ImportReport({ result }: { result: ImportResponse }) {
  const t = useT();
  const { summary } = result;

  return (
    <div className="space-y-4 rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
      <p className="flex items-center gap-2 text-sm font-semibold text-emerald-800">
        <CheckCircle2 className="h-4 w-4" aria-hidden />
        {t("Imported as a draft — review the numbers below, then publish it in the batch list.", "ముసాయిదాగా దిగుమతి అయింది — క్రింది సంఖ్యలు సరిచూసి బ్యాచ్ జాబితాలో ప్రచురించండి.", "मसौदे के रूप में आयात हुआ — नीचे संख्याएँ जाँचें, फिर बैच सूची में प्रकाशित करें।")}
      </p>

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Metric label={t("Students", "విద్యార్థులు", "विद्यार्थी")} value={summary.students.toLocaleString()} />
        <Metric label={t("Result rows", "ఫలిత వరుసలు", "परिणाम पंक्तियाँ")} value={summary.totalRows.toLocaleString()} />
        <Metric label={t("Subjects", "సబ్జెక్టులు", "विषय")} value={summary.subjects.toLocaleString()} />
        <Metric label={t("Branches", "బ్రాంచ్‌లు", "शाखाएँ")} value={summary.branches.join(", ") || "—"} />
        <Metric label={t("Passed", "ఉత్తీర్ణులు", "उत्तीर्ण")} value={summary.pass.toLocaleString()} />
        <Metric label={t("Failed", "అనుత్తీర్ణులు", "अनुत्तीर्ण")} value={summary.fail.toLocaleString()} />
        <Metric label={t("Absent", "గైర్హాజరు", "अनुपस्थित")} value={summary.absent.toLocaleString()} />
        <Metric label={t("New students", "కొత్త విద్యార్థులు", "नए विद्यार्थी")} value={result.newStudents.toLocaleString()} />
      </dl>

      {result.sampleHallTickets.length > 0 && (
        <div className="rounded-lg border border-gold-200 bg-white p-3">
          <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-crimson-700">
            <KeyRound className="h-3.5 w-3.5" aria-hidden />
            {t("Test the student lookup with these", "వీటితో విద్యార్థి శోధనను పరీక్షించండి", "इनसे विद्यार्थी खोज जाँचें")}
          </p>
          <ul className="mt-2 space-y-1 text-sm text-ink">
            {result.sampleHallTickets.map((hallTicket) => (
              <li key={hallTicket} className="font-mono">
                {hallTicket}
              </li>
            ))}
          </ul>
        </div>
      )}

      {result.issueCount > 0 && (
        <div>
          <p className="text-xs font-semibold text-amber-800">
            {t(`${result.issueCount.toLocaleString()} row${result.issueCount === 1 ? "" : "s"} needed attention`, `${result.issueCount.toLocaleString()} వరుసలు సరిచూడాలి`, `${result.issueCount.toLocaleString()} पंक्तियों पर ध्यान चाहिए`)}
            {result.issueCount > result.issues.length && t(` (showing the first ${result.issues.length})`, ` (మొదటి ${result.issues.length} చూపిస్తోంది)`, ` (पहली ${result.issues.length} दिखाई गईं)`)}
          </p>
          <IssueList issues={result.issues} tone="warning" />
        </div>
      )}
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-surface-border bg-white px-3 py-2">
      <dt className="text-xs uppercase tracking-wide text-ink-muted">{label}</dt>
      <dd className="mt-0.5 truncate text-lg font-bold text-navy" title={value}>
        {value}
      </dd>
    </div>
  );
}

function IssueList({ issues, tone }: { issues: ParseIssue[]; tone: "error" | "warning" }) {
  return (
    <ul
      className={`mt-2 max-h-48 space-y-1 overflow-y-auto rounded-lg border p-2 text-xs ${
        tone === "error" ? "border-red-200 bg-white text-red-800" : "border-amber-200 bg-white text-amber-900"
      }`}
    >
      {issues.map((issue, index) => (
        <li key={`${issue.sheet}-${issue.row}-${index}`}>
          <span className="font-mono font-semibold">
            {issue.sheet}!{issue.row}
          </span>{" "}
          {issue.message}
        </li>
      ))}
    </ul>
  );
}
