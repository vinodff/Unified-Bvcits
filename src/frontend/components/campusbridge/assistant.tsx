"use client";

import { useRef, useState, type FormEvent } from "react";
import { Mail, Phone, Send } from "lucide-react";
import { api, errorText, useApp } from "./core";
import { SpeakButton, Spinner } from "./ui";

interface Answer {
  question: string;
  lang: "en" | "te" | "hi";
  answer: string;
  spoken: string;
  citations: { n: number; title: string; section: string; origin: string; href: string | null }[];
  handoff: null | { officeName: string; phone: string; phoneHref: string; email: string; hours: string; viaReception: boolean };
  latencyMs: number;
}

const EXAMPLES = ["CSE ఫీజు ఎంత?", "కాకినాడ బస్సు ఫీజు ఎంత?", "Who is the ECE HOD?", "What was the highest placement package?", "हॉस्टल फीस कितनी है?", "లైబ్రరీ ఫైన్ ఎంత?"];

export function AssistantScreen() {
  const { t } = useApp();
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState<Answer[]>([]);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  async function ask(question: string) {
    if (!question.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ answer: Answer }>("/api/cb/assistant/ask", { body: { question } });
      setHistory((h) => [r.answer, ...h].slice(0, 10));
      setQ("");
    } catch (err) {
      setError(errorText(t, err));
    } finally {
      setBusy(false);
      inputRef.current?.focus();
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    ask(q);
  }

  return (
    <div className="grid gap-5">
      <div>
        <h1 className="cb-h1">{t("ask.title")}</h1>
        <p className="mt-1 max-w-prose cb-muted">{t("ask.help")}</p>
      </div>

      <form onSubmit={submit} className="grid gap-2">
        <label htmlFor="ask-q" className="cb-label">
          {t("ask.label")}
        </label>
        <div className="flex gap-2">
          <input ref={inputRef} id="ask-q" className="cb-input" value={q} maxLength={500} onChange={(e) => setQ(e.target.value)} placeholder={t("ask.placeholder")} autoComplete="off" />
          <button className="cb-btn shrink-0" disabled={busy || !q.trim()}>
            <Send size={16} aria-hidden />
            {t("ask.send")}
          </button>
        </div>
      </form>

      <div>
        <p className="cb-small font-semibold">{t("ask.examples")}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {EXAMPLES.map((ex) => (
            <button key={ex} type="button" className="cb-btn cb-btn-quiet cb-btn-sm" onClick={() => ask(ex)} disabled={busy}>
              {ex}
            </button>
          ))}
        </div>
      </div>

      <div aria-live="polite" className="grid gap-4">
        {busy && <Spinner label={t("ask.thinking")} />}
        {error && (
          <p role="alert" style={{ color: "var(--cb-alert)" }}>
            {error}
          </p>
        )}
        {!busy && history.length === 0 && <p className="cb-muted">{t("ask.empty")}</p>}
        {history.map((a, i) => (
          <article key={`${a.question}-${i}`} className="cb-sheet p-4" lang={a.lang === "te" ? "te" : a.lang === "hi" ? "hi" : "en"}>
            <p className="cb-small cb-muted">{a.question}</p>
            <p className="mt-2 whitespace-pre-line text-[1.0625rem]">{a.answer}</p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <SpeakButton text={a.spoken} />
              <span className="cb-small cb-muted">{t("ask.answeredIn", { ms: a.latencyMs })}</span>
            </div>
            {a.citations.length > 0 && (
              <div className="mt-3 border-t pt-2" style={{ borderColor: "var(--cb-rule)" }}>
                <p className="cb-small font-semibold">{t("ask.sources")}</p>
                <ol className="mt-1 grid gap-1 cb-small">
                  {a.citations.map((c) => (
                    <li key={c.n}>
                      [{c.n}]{" "}
                      {c.href ? (
                        <a className="underline underline-offset-2" href={c.href} target={c.href.startsWith("http") ? "_blank" : undefined} rel="noopener noreferrer">
                          {c.title}: {c.section}
                        </a>
                      ) : (
                        <span>
                          {c.title}: {c.section}
                        </span>
                      )}
                      <span className="block cb-muted">{c.origin}</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}
            {a.handoff && (
              <div className="mt-3 rounded-md border-l-4 p-3" style={{ borderColor: "var(--cb-pending)", background: "#fff8ec" }}>
                <p className="font-semibold">{t("ask.handoffTitle", { office: a.handoff.officeName })}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <a className="cb-btn cb-btn-sm" href={a.handoff.phoneHref}>
                    <Phone size={16} aria-hidden /> {t("ask.call", { phone: a.handoff.phone })}
                  </a>
                  <a className="cb-btn cb-btn-quiet cb-btn-sm" href={`mailto:${a.handoff.email}`}>
                    <Mail size={16} aria-hidden /> {t("ask.emailUs", { email: a.handoff.email })}
                  </a>
                </div>
                <p className="mt-2 cb-small">{t("ask.hours", { hours: a.handoff.hours })}</p>
                {a.handoff.viaReception && <p className="cb-small cb-muted">{t("ask.viaReception")}</p>}
              </div>
            )}
          </article>
        ))}
      </div>
      <p className="cb-small cb-muted">{t("ask.telegram")}</p>
    </div>
  );
}
