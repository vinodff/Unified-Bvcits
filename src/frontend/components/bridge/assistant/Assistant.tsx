"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUp, ArrowUpRight, BookOpen, Landmark, Phone, RotateCcw, Square, Volume2 } from "lucide-react";
import { useCampusVoice } from "@/frontend/useCampusVoice";
import { EMPTY_CONTEXT, type Lang, type QuickReply } from "@/shared/campus-agent/types";
import { readAnswer, type AssistantReply } from "./answers";
import styles from "./assistant.module.css";

interface AssistantProps {
  lang: Lang | "hi";
  preset?: string;
}

interface Turn {
  question: string;
  reply: AssistantReply;
}

const prompts: QuickReply[] = [
  { en: "MBA fees", te: "MBA ఫీజు", query: "MBA fees" },
  { en: "CSE faculty", te: "CSE అధ్యాపకులు", query: "CSE faculty" },
  { en: "Exam results", te: "పరీక్ష ఫలితాలు", query: "Exam results" },
  { en: "Bus routes", te: "బస్సు రూట్లు", query: "Bus routes" },
];

function Playback({ language, speech }: { language: Lang; speech: string }) {
  const te = language === "te";
  const [failed, setFailed] = useState(false);
  const playing = useRef(false);
  const { speak, stopSpeaking, isSpeaking } = useCampusVoice({
    onUtterance: () => {},
    onNotice: (notice) => {
      if (playing.current && notice === "tts-failed") setFailed(true);
    },
  });

  useEffect(() => () => {
    playing.current = false;
    stopSpeaking();
  }, [stopSpeaking]);

  function toggle() {
    if (isSpeaking) {
      playing.current = false;
      stopSpeaking();
      return;
    }
    setFailed(false);
    playing.current = true;
    void speak(speech, { lang: te ? "te-IN" : "en-IN", continueConversation: false });
  }

  return (
    <div className={styles.actions}>
      <button type="button" onClick={toggle} className={styles.textButton}>
        {isSpeaking ? <Square size={14} fill="currentColor" /> : <Volume2 size={16} />}
        {isSpeaking ? (te ? "ఆపండి" : "Stop") : (te ? "వినండి" : "Listen")}
      </button>
      {failed && <span role="status">{te ? "ఆడియో అందుబాటులో లేదు." : "Audio unavailable."}</span>}
    </div>
  );
}

function Exchange({ turn, language, latest }: { turn: Turn; language: Lang; latest?: boolean }) {
  const { body, links, speech } = readAnswer(turn.reply, language);
  return (
    <div className={styles.exchange}>
      <p className={styles.question} dir="auto">{turn.question}</p>
      <div className={styles.answer}>
        <p>{body.split("**").map((text, i) => i % 2 ? <strong key={i}>{text}</strong> : text)}</p>
        {links.size > 0 && (
          <div className={styles.actions}>
            {Array.from(links, ([href, label]) => {
              const phone = href.startsWith("tel:");
              return (
                <a key={href} href={href} target={phone ? undefined : "_blank"} rel="noopener noreferrer">
                  {phone && <Phone size={14} />}{label}{!phone && <ArrowUpRight size={14} />}
                </a>
              );
            })}
          </div>
        )}
        {latest && <Playback key={language} language={language} speech={speech} />}
      </div>
    </div>
  );
}

/** A session lasts for the lifetime of the dialog. No conversation is stored on the device. */
export function Assistant({ lang, preset }: AssistantProps) {
  const [override, setLanguage] = useState<Lang | null>(null);
  const language = override ?? (lang === "te" ? "te" : "en");
  const [draft, setDraft] = useState(preset?.slice(0, 400) ?? "");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [pending, setPending] = useState("");
  const [error, setError] = useState<"limit" | "network" | null>(null);
  const request = useRef<AbortController | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const te = language === "te";
  const last = turns.at(-1);
  const suggestions = last?.reply.quickReplies.length ? last.reply.quickReplies : prompts;
  const placeholder = last
    ? (te ? "ఇంకేమైనా అడగండి…" : "Ask a follow-up…")
    : (te ? "ఉదాహరణకు, MBA ఫీజు ఎంత?" : "Try “How much is the MBA fee?”");

  useEffect(() => () => request.current?.abort(), []);

  async function ask(query: string, question = query) {
    if (!query.trim() || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    const timer = setTimeout(() => controller.abort(), 30000);
    setPending(question);
    setError(null);
    field.current?.focus({ preventScroll: true });
    try {
      const response = await fetch("/api/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query, language, groundedOnly: true, context: last?.reply.context ?? EMPTY_CONTEXT }),
        signal: controller.signal,
      });
      if (!response.ok) {
        setError(response.status === 429 ? "limit" : "network");
        return;
      }
      const reply: AssistantReply = await response.json();
      if (typeof reply?.replyEnglish !== "string" || typeof reply.replyTelugu !== "string"
        || !reply.context || !Array.isArray(reply.quickReplies) || !Array.isArray(reply.actionCards)) {
        throw new Error("Incomplete campus answer");
      }
      setTurns((items) => [...items, { question, reply }]);
      setDraft("");
    } catch {
      setError("network");
    } finally {
      clearTimeout(timer);
      request.current = null;
      setPending("");
    }
  }

  function reset() {
    setTurns([]);
    setDraft("");
    setError(null);
    field.current?.focus();
  }

  return (
    <section className={styles.root} lang={language}>
      <div className={styles.top}>
        <div className={styles.caption}><Landmark size={16} />{te ? "BVCITS సమాచారం" : "BVCITS campus guide"}</div>
        <div className={styles.languages} role="group" aria-label={te ? "సమాధాన భాష" : "Answer language"}>
          <button type="button" lang="en" aria-pressed={!te} onClick={() => setLanguage("en")}>English</button>
          <button type="button" lang="te" aria-pressed={te} onClick={() => setLanguage("te")}>తెలుగు</button>
        </div>
      </div>
      {lang === "hi" && <p lang="hi">कृपया अंग्रेज़ी या तेलुगु में सवाल पूछें और जवाब की भाषा चुनें।</p>}
      {turns.length > 1 && (
        <details className={styles.previous} key={turns.length}>
          <summary>{te ? "మునుపటి ప్రశ్నలు" : "Earlier questions"} ({turns.length - 1})</summary>
          {turns.slice(0, -1).map((turn, i) => <Exchange key={i} turn={turn} language={language} />)}
        </details>
      )}
      <div aria-live="polite" aria-atomic="true">
        {pending ? (
          <div className={styles.exchange}>
            <p className={styles.question} dir="auto">{pending}</p>
            <p className={styles.caption}><BookOpen size={17} />{te ? "వివరాలు చూస్తున్నాను…" : "Checking campus records…"}</p>
          </div>
        ) : last ? (
          <Exchange turn={last} language={language} latest />
        ) : (
          <div className={styles.intro}>
            <h3>{te ? "ఏం తెలుసుకోవాలనుకుంటున్నారు?" : "What would you like to know?"}</h3>
            <p>{te ? "ఫీజులు, విభాగాలు, పరీక్షల గురించి తెలుగులో లేదా ఇంగ్లీషులో అడగండి." : "Ask about fees, departments or exams in English or Telugu. You can listen to each answer, too."}</p>
          </div>
        )}
      </div>
      {!pending && (
        <div className={styles.prompts}>
          {suggestions.map((item) => {
            const label = item[language].replace(/^[^\p{L}\p{N}]+/u, "");
            return <button type="button" key={item.query} onClick={() => ask(item.query, label)}>{label}</button>;
          })}
        </div>
      )}
      <form className={styles.composer} onSubmit={(event) => { event.preventDefault(); void ask(draft.trim()); }}>
        <input ref={field} aria-label={te ? "మీ ప్రశ్న" : "Your question"} maxLength={400}
          value={draft} readOnly={Boolean(pending)} placeholder={placeholder}
          onChange={(event) => setDraft(event.target.value)} />
        <button type="submit" disabled={!draft.trim() || Boolean(pending)} aria-label={te ? "అడగండి" : "Send question"}>
          <ArrowUp size={20} />
        </button>
      </form>
      {error && (
        <p role="alert">
          {error === "limit"
            ? te ? "ఒక నిమిషం తర్వాత మళ్లీ ప్రయత్నించండి." : "Please wait a minute before asking again."
            : te ? "సమాధానం అందలేదు. మళ్లీ ప్రయత్నించండి." : "Couldn’t reach the assistant. Please try again."}
        </p>
      )}
      {last && !pending && (
        <button type="button" className={styles.textButton} onClick={reset}>
          <RotateCcw size={14} />{te ? "కొత్త సంభాషణ" : "New conversation"}
        </button>
      )}
    </section>
  );
}
