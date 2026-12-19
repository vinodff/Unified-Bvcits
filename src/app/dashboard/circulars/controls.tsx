"use client";

import { useRef, useState, useTransition, type FormEvent } from "react";
import { useHydrated } from "@/frontend/components/bridge/useHydrated";
import { useRouter } from "next/navigation";
import type { Circular } from "@/backend/bridge/circulars";
import { tri, type BridgeRole, type Lang } from "@/shared/bridge/shared";

const input = "mt-1.5 block w-full min-w-0 rounded-lg border border-stone-300 bg-white px-3 py-2.5 text-base font-normal text-ink focus:outline-2 focus:outline-offset-2 focus:outline-amber-700 sm:text-sm";
const secondary = "rounded-lg border border-stone-300 bg-white px-4 py-2.5 text-sm font-semibold hover:bg-stone-50";
const primary = "rounded-lg bg-gold px-4 py-2.5 text-sm font-bold text-ink hover:bg-gold-500";

type Operation = "request" | "create" | "edit" | "approve" | "reject" | "schedule" | "publish";
type Props = {
  lang: Lang;
  role: BridgeRole;
  collegeCount?: number;
  row?: Pick<Circular, "id" | "version" | "stage" | "title" | "body" | "publishAt">;
};

export function CircularControls({ lang, role, row, collegeCount = 0 }: Props) {
  const t = (en: string, te: string, hi: string) => tri(lang, en, te, hi);
  const router = useRouter();
  const ready = useHydrated();
  const subject = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<Operation | null>(row ? null : role === "hod" ? "create" : "request");
  const [preview, setPreview] = useState<{title: string; body: string} | null>(null);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();

  function select(action: Operation | null) {
    setError("");
    setMode(action);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!mode || pending) return;
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    const data: Record<string, unknown> = {
      ...fields, action: mode, id: row?.id, version: row?.version,
    };
    if (mode === "create" && !preview) {
      const title = String(fields.title).trim().replace(/\s+/g, " ");
      const body = String(fields.body).trim();
      if (title.length < 3 || body.length < 10) {
        setError(t("Enter at least 3 characters for the subject and 10 for the notice.", "విషయం కనీసం 3 అక్షరాలు, నోటీసు కనీసం 10 అక్షరాలు రాయండి.", "विषय में कम से कम 3 और सूचना में 10 अक्षर लिखें।"));
        return;
      }
      setError("");
      setPreview({title, body});
      return;
    }
    if (mode === "create" && preview) Object.assign(data, preview);
    if (mode === "schedule") {
      const at = Date.parse(String(fields.publishAt) + ":00+05:30");
      if (!Number.isFinite(at) || at <= Date.now() || at - Date.now() > 366 * 86_400_000) {
        setError(t("Choose a future time within one year.", "ఏడాదిలోపు రాబోయే సమయాన్ని ఎంచుకోండి.", "एक वर्ष के भीतर भविष्य का समय चुनें।"));
        return;
      }
      data.publishAt = new Date(at).toISOString();
    }

    setError("");
    start(async () => {
      try {
        const res = await fetch("/api/bridge/circulars", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data), signal: AbortSignal.timeout(29_000),
        });
        if (!res.ok) {
          if (res.status === 409) return setError(t("Someone updated this circular. Reload to review the latest copy.", "సర్క్యులర్ మారింది. తాజా ప్రతిని చూడటానికి పేజీని మళ్లీ తెరవండి.", "परिपत्र बदल गया है। नवीनतम प्रति के लिए पृष्ठ फिर खोलें।"));
          if (res.status === 403 || res.status === 401) return setError(t("Sign in with the required role and department.", "సరైన పాత్ర, విభాగంతో సైన్ ఇన్ చేయండి.", "सही भूमिका और विभाग से साइन इन करें।"));
          if (res.status === 429) return setError(t("Too many requests. Try in a minute.", "ఒక నిమిషం తర్వాత మళ్లీ ప్రయత్నించండి.", "एक मिनट बाद फिर कोशिश करें।"));
          if (res.status === 400) return setError(t("Check the fields and make sure your edits changed the text.", "వివరాలు సరిచూసి, పాఠ్యంలో మార్పులు ఉన్నాయో చూడండి.", "विवरण जाँचें और सुनिश्चित करें कि पाठ बदला है।"));
          throw new Error();
        }
        const { id } = await res.json() as { id: string };
        router.push("/dashboard/circulars/history?id=" + encodeURIComponent(id));
        router.refresh();
      } catch {
        setError(t("Could not confirm the change. Check history before retrying.", "మార్పు నిర్ధారణ కాలేదు. మళ్లీ ప్రయత్నించే ముందు చరిత్ర చూడండి.", "बदलाव की पुष्टि नहीं हुई। फिर प्रयास से पहले इतिहास देखें।"));
      }
    });
  }

  const resubmit = row?.stage === "rejected";
  const labels: Record<Operation, string> = {
    create: preview ? t("Send to admin for publication","ప్రచురణకు నిర్వాహకులకు పంపండి","प्रकाशन के लिए प्रशासक को भेजें")
      : t("Preview circular","సర్క్యులర్ చూడండి","परिपत्र का पूर्वावलोकन"),
    request: t("Draft and send to HOD", "ముసాయిదా తయారుచేసి విభాగాధిపతికి పంపండి", "मसौदा बनाएँ और विभागाध्यक्ष को भेजें"),
    edit: resubmit ? t("Revise and resubmit", "సవరించి మళ్లీ పంపండి", "सुधारें और दोबारा भेजें") : t("Edit draft", "ముసాయిదా సవరించండి", "मसौदा संपादित करें"),
    approve: t("Approve", "ఆమోదించండి", "अनुमोदित करें"),
    reject: t("Reject", "తిరస్కరించండి", "अस्वीकार करें"),
    schedule: row?.stage === "scheduled" ? t("Reschedule", "సమయం మార్చండి", "समय बदलें") : t("Schedule", "సమయం నిర్ణయించండి", "समय तय करें"),
    publish: t("Publish now", "ఇప్పుడే ప్రచురించండి", "अभी प्रकाशित करें"),
  };

  if (!mode) {
    const actions: Operation[] = role === "staff" && (row?.stage === "pending" || resubmit) ? ["edit"]
      : role === "hod" && row?.stage === "pending" ? ["approve", "edit", "reject"]
      : role === "admin" && (row?.stage === "approved" || row?.stage === "scheduled") ? ["schedule", "publish"] : [];
    return actions.length ? (
      <div className="flex flex-wrap gap-2">
        {actions.map((action, i) => (
          <button key={action} className={i ? secondary : primary} onClick={() => select(action)} type="button">
            {labels[action]}
          </button>
        ))}
      </div>
    ) : null;
  }

  return (
    <form method="post" data-circular-action={mode} onSubmit={submit} className="space-y-3">
      <fieldset disabled={!ready || pending} className="min-w-0 space-y-4 disabled:opacity-70">
        {(mode === "request" || mode === "edit" || mode === "create") && (
          <div hidden={!!preview} className="space-y-4">
            <label className="block text-sm font-semibold text-ink">
              {t("Subject", "విషయం", "विषय")}
              {mode === "request" && <span className="ml-1 font-normal text-ink-soft">
                {t("(optional, suggested from your notes)", "(ఐచ్ఛికం, మీ వివరాల నుండి సూచించబడుతుంది)", "(वैकल्पिक, विवरण से सुझाव मिलेगा)")}
              </span>}
              <input ref={subject} className={input} name="title" required={mode !== "request"} minLength={3} maxLength={160} defaultValue={row?.title} />
            </label>
            {mode === "request" ? (
              <label className="block text-sm font-semibold text-ink">
                {t("Request details", "అభ్యర్థన వివరాలు", "अनुरोध का विवरण")}
                <textarea className={input} name="details" required rows={6} minLength={10} maxLength={2000}
                  placeholder={t("Include the event, date, venue and what students should do.", "కార్యక్రమం, తేదీ, వేదిక, విద్యార్థులు చేయాల్సిన పనిని రాయండి.", "कार्यक्रम, तिथि, स्थान और विद्यार्थियों के लिए निर्देश लिखें।")} />
              </label>
            ) : (
              <label className="block text-sm font-semibold text-ink">
                {t("Circular text", "సర్క్యులర్ పాఠ్యం", "परिपत्र का पाठ")}
                <textarea className={input} name="body" required minLength={10} maxLength={3000} rows={9} defaultValue={row?.body}
                  placeholder={t("Write the full notice, including dates, venue and instructions.", "తేదీలు, వేదిక, సూచనలతో పూర్తి నోటీసు రాయండి.", "तारीख, स्थान और निर्देश सहित पूरी सूचना लिखें।")} />
              </label>
            )}
          </div>
        )}
        {preview && <div aria-live="polite" className="space-y-3 rounded-lg border-l-4 border-gold bg-stone-50 p-4">
          <h2 tabIndex={-1} ref={node => { node?.focus(); }} className="text-lg font-bold">{preview.title}</h2>
          <p className="whitespace-pre-wrap text-sm leading-6">{preview.body}</p>
          <p className="border-t border-surface-border pt-3 text-sm font-medium text-amber-950">
            {t("This is your final copy. Students will receive it after the admin publishes it.", "ఇది తుది ప్రతి. నిర్వాహకులు ప్రచురించిన తర్వాతే విద్యార్థులకు చేరుతుంది.", "यह अंतिम प्रति है। प्रशासक के प्रकाशन के बाद यह विद्यार्थियों को मिलेगी।")}
          </p>
        </div>}
        {mode === "reject" && (
          <label className="block text-sm font-semibold text-ink">
            {t("Reason for rejection", "తిరస్కరణకు కారణం", "अस्वीकृति का कारण")}
            <textarea className={input} name="reason" required rows={3} minLength={3} maxLength={500} />
          </label>
        )}
        {mode === "schedule" && (
          <label className="block max-w-md text-sm font-semibold text-ink">
            {t("Publication date and time (IST)", "ప్రచురణ తేదీ, సమయం (భారత కాలమానం)", "प्रकाशन की तिथि और समय (भारतीय समय)")}
            <input className={input} type="datetime-local" name="publishAt" required />
          </label>
        )}
        {mode === "approve" && <p className="text-sm text-ink">
          {t("Send this exact copy to the admin for publication? Students and Telegram receive it only after publication.",
            "ఈ ప్రతిని ప్రచురణ కోసం నిర్వాహకులకు పంపాలా? ప్రచురించిన తర్వాతే విద్యార్థులకు, టెలిగ్రామ్‌కు చేరుతుంది.",
            "इस प्रति को प्रकाशन के लिए प्रशासक को भेजें? प्रकाशन के बाद ही यह विद्यार्थियों और टेलीग्राम तक पहुँचेगी।")}
        </p>}
        {mode === "publish" && <p className="text-sm text-ink">
          {t("Publish on the student portal now and queue Telegram and student emails?",
            "ఇప్పుడే విద్యార్థి పోర్టల్‌లో ప్రచురించి టెలిగ్రామ్, విద్యార్థుల ఈమెయిళ్ల కోసం క్యూలో ఉంచాలా?",
            "अभी विद्यार्थी पोर्टल पर प्रकाशित करें और टेलीग्राम व विद्यार्थी ईमेल के लिए कतार में डालें?")}
        </p>}
        {(mode === "schedule" || mode === "publish") && collegeCount > 0 && (
          <p className="rounded-lg bg-amber-50 p-3 text-sm font-semibold text-amber-950">
            {t(`Live Telegram publication also sends individual emails directly to up to ${collegeCount} college inboxes.`,
              `టెలిగ్రామ్‌లో ప్రత్యక్షంగా ప్రచురించినప్పుడు గరిష్ఠంగా ${collegeCount} మంది విద్యార్థుల కళాశాల ఈమెయిళ్లకు విడివిడిగా సందేశాలు వెళ్తాయి.`,
              `टेलीग्राम पर लाइव प्रकाशन के साथ अधिकतम ${collegeCount} विद्यार्थियों के कॉलेज ईमेल पर अलग-अलग संदेश भेजे जाएँगे।`)}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          {preview && <button type="button" className={secondary} onClick={() => {
            setPreview(null); setError(""); requestAnimationFrame(() => subject.current?.focus());
          }}>
            {t("Back to editing","సవరించండి","संपादित करें")}
          </button>}
          <button key={preview ? "send" : "submit"} type="submit" className={primary}>
            {pending ? t("Saving…", "సేవ్ అవుతోంది…", "सहेज रहे हैं…")
              : mode === "edit" && !resubmit ? t("Save changes", "మార్పులు సేవ్ చేయండి", "बदलाव सहेजें")
              : mode === "approve" ? t("Confirm approval", "ఆమోదాన్ని నిర్ధారించండి", "अनुमोदन की पुष्टि करें")
              : labels[mode]}
          </button>
          {row && <button type="button" onClick={() => select(null)} className={secondary}>
            {t("Cancel", "రద్దు చేయండి", "रद्द करें")}
          </button>}
        </div>
      </fieldset>
      {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
    </form>
  );
}
