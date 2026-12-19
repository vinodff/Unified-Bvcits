"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight, ArrowUpRight, CheckCircle2, Mic, Square, Volume2 } from "lucide-react";
import { isSkipped, planQuestion, reviewInterview, type InterviewContext, type Turn } from "@/shared/placement/interview";

const secondary = "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-surface-border bg-white px-4 py-2 text-sm font-semibold text-navy hover:bg-surface-grey disabled:opacity-50";
const primary = "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-gold px-5 py-2 text-sm font-bold text-navy hover:bg-gold-400 disabled:opacity-50";
const maxAnswer = 1500;

export function MockInterview({ examId, company, name, paperId, topics, aiFeedback, canJoinRehearse }: {
  examId: string; company: string; name: string; paperId: string; topics: string[]; aiFeedback: boolean; canJoinRehearse: boolean;
}) {
  const [started, setStarted] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [answer, setAnswer] = useState("");
  const [listening, setListening] = useState(false);
  const [voiceError, setVoiceError] = useState("");
  const [feedback, setFeedback] = useState("");
  const [feedbackError, setFeedbackError] = useState("");
  const [loadingFeedback, setLoadingFeedback] = useState(false);
  const recognition = useRef<SpeechRecognition | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const context: InterviewContext = { name, role: "Graduate Software Engineer", resume: "", job: topics.join(", ") };
  const [syllabusTopic] = topics;
  const prompt = turns.length === 1 && syllabusTopic ? {
    text: `Explain one concept from ${syllabusTopic} and give a practical example of where you would use it.`,
    plan: { id: "syllabus", area: "technical" as const, topic: syllabusTopic, followUp: false },
  } : planQuestion(context, turns);

  useEffect(() => {
    if (started) heading.current?.focus();
  }, [started, turns.length]);

  useEffect(() => () => {
    const active = recognition.current;
    recognition.current = null;
    active?.abort();
    window.speechSynthesis?.cancel();
  }, []);

  function listen() {
    setVoiceError("");
    if (recognition.current) {
      recognition.current.stop();
      return;
    }
    const Recognition = window.SpeechRecognition ?? window.webkitSpeechRecognition;
    if (!Recognition) {
      setVoiceError("Voice input is unavailable in this browser. You can type your answer below.");
      return;
    }
    window.speechSynthesis?.cancel();
    const speech = new Recognition();
    speech.lang = "en-IN";
    speech.onresult = (event) => {
      if (recognition.current !== speech) return;
      const transcript = event.results[event.resultIndex]?.[0]?.transcript?.trim();
      if (transcript) setAnswer((previous) => [previous.trim(), transcript].filter(Boolean).join(" ").slice(0, maxAnswer));
    };
    speech.onerror = () => {
      if (recognition.current === speech) setVoiceError("Voice input could not capture your answer. Check microphone access or type below.");
    };
    speech.onend = () => {
      if (recognition.current !== speech) return;
      recognition.current = null;
      setListening(false);
    };
    try {
      recognition.current = speech;
      speech.start();
      setListening(true);
    } catch {
      recognition.current = null;
      setVoiceError("The microphone could not start. You can type your answer below.");
    }
  }

  function hearQuestion() {
    if (!prompt) return;
    if (!window.speechSynthesis) {
      setVoiceError("Read aloud is unavailable in this browser.");
      return;
    }
    window.speechSynthesis.cancel();
    const message = new SpeechSynthesisUtterance(prompt.text);
    message.lang = "en-IN";
    window.speechSynthesis.speak(message);
  }

  function next(response: string) {
    if (!prompt) return;
    window.speechSynthesis?.cancel();
    const active = recognition.current;
    recognition.current = null;
    active?.abort();
    setListening(false);
    setTurns([...turns, { question: prompt.text, answer: response, plan: prompt.plan }]);
    setAnswer("");
    setVoiceError("");
  }

  async function getFeedback() {
    setLoadingFeedback(true);
    setFeedbackError("");
    try {
      const response = await fetch("/api/placement/practice/feedback", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ examId, turns: turns.map(({ question, answer }) => ({ question, answer })) }),
      });
      const result = await response.json() as { feedback?: string; error?: string };
      if (!response.ok || !result.feedback) throw new Error(result.error ?? "AI feedback is temporarily unavailable.");
      setFeedback(result.feedback);
    } catch (error) {
      setFeedbackError(error instanceof Error ? error.message : "AI feedback is temporarily unavailable.");
    } finally {
      setLoadingFeedback(false);
    }
  }

  const coaching = prompt ? null : reviewInterview(turns);

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <header>
        <a href="/placement-portal/exams" className="text-sm font-semibold text-ink-soft underline underline-offset-4">Back to exams</a>
        <h1 className="mt-3 font-display text-3xl font-extrabold text-navy sm:text-4xl">{company} mock interview</h1>
        <p className="mt-2 text-ink-muted">Practice answering placement questions in English and get feedback on your responses.</p>
      </header>

      {canJoinRehearse && !started && (
        <section aria-labelledby="rehearse-heading" className="rounded-2xl border border-gold/40 bg-white p-5 shadow-card sm:p-7">
          <h2 id="rehearse-heading" className="font-display text-xl font-bold text-navy">Rehearse AI interview</h2>
          <p className="mt-2 text-sm text-ink-soft">Speak with the interviewer, get feedback after each answer, and download your practice report when you finish.</p>
          <p className="mt-2 text-sm text-ink-muted">In Rehearse, enter Graduate Software Engineer as the role and use the {company} topics below to tailor your session.</p>
          <form action={`/api/placement/practice/rehearse/${examId}`} method="post" target="_blank" rel="noopener" className="mt-4">
            <button type="submit" className={primary}>Open Rehearse interview <ArrowUpRight size={17} aria-hidden="true" /></button>
            <span className="ml-3 text-sm text-ink-muted">Opens in a new tab</span>
          </form>
        </section>
      )}

      <section className="rounded-2xl border border-surface-border bg-white p-5 shadow-card sm:p-7" aria-label="Interview practice">
        {!started ? <>
          <h2 className="font-display text-xl font-bold text-navy">{canJoinRehearse ? "Browser practice" : "Get ready"}</h2>
          <p className="mt-2 text-sm text-ink-soft">Type your answers or dictate them using your browser. The questions adapt as you go.</p>
          {topics.length > 0 && <ul aria-label="Practice topics" className="mt-4 flex flex-wrap gap-2">
            {topics.map((topic) => <li key={topic} className="rounded-full bg-surface-grey px-3 py-1.5 text-sm text-navy">{topic}</li>)}
          </ul>}
          <button type="button" onClick={() => setStarted(true)} className={`${primary} mt-6`}>Start interview <ArrowRight size={17} aria-hidden="true" /></button>
        </> : prompt ? <>
          <p className="text-sm font-semibold text-ink-muted">Question {turns.length + 1}{prompt.plan.closing && " · Final question"}</p>
          <h2 ref={heading} tabIndex={-1} className="mt-2 font-display text-xl font-bold text-navy sm:text-2xl">{prompt.text}</h2>
          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" onClick={hearQuestion} disabled={listening} className={secondary}><Volume2 size={17} aria-hidden="true" /> Read aloud</button>
            <button type="button" onClick={listen} className={secondary}>
              {listening ? <Square size={16} aria-hidden="true" /> : <Mic size={17} aria-hidden="true" />}
              {listening ? "Stop dictation" : "Dictate answer"}
            </button>
          </div>
          {voiceError && <p role="status" className="mt-2 text-sm text-ink-soft">{voiceError}</p>}
          <form className="mt-5" onSubmit={(event) => { event.preventDefault(); if (answer.trim() && !listening) next(answer.trim()); }}>
            <label htmlFor="interview-answer" className="text-sm font-semibold text-navy">Your answer</label>
            <textarea id="interview-answer" value={answer} onChange={(event) => setAnswer(event.target.value)} maxLength={maxAnswer}
              rows={5} className="mt-2 w-full rounded-xl border border-surface-border bg-surface-form p-3 text-navy focus:border-crimson" />
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button type="submit" disabled={!answer.trim() || listening} className={primary}>
                {prompt.plan.closing ? "Finish interview" : "Next question"} <ArrowRight size={17} aria-hidden="true" />
              </button>
              <button type="button" onClick={() => next("Pass")} className={secondary}>Skip question</button>
            </div>
          </form>
        </> : coaching && <>
          <h2 ref={heading} tabIndex={-1} className="flex items-center gap-2 font-display text-xl font-bold text-navy"><CheckCircle2 size={22} aria-hidden="true" /> Interview complete</h2>
          <h3 className="mt-4 font-semibold text-navy">Practice feedback</h3>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-ink-soft">
            {[...coaching.highlights, ...coaching.suggestions].map((line) => <li key={line}>{line}</li>)}
          </ul>
          {feedback && <div className="mt-4 rounded-lg bg-surface-grey p-4 text-sm text-navy">
            <h3 className="font-semibold">AI feedback</h3><p role="status" className="mt-1 whitespace-pre-line">{feedback}</p>
          </div>}
          {aiFeedback && !feedback && turns.some(({ answer }) => !isSkipped(answer)) && <div className="mt-4">
            <p className="mb-2 text-sm text-ink-muted">This sends the interview questions and your written answers to the configured AI provider for coaching.</p>
            <button type="button" disabled={loadingFeedback} onClick={() => void getFeedback()} className={secondary}>{loadingFeedback ? "Reviewing answers…" : "Get AI feedback"}</button>
            {feedbackError && <p role="alert" className="mt-2 text-sm text-crimson">{feedbackError}</p>}
          </div>}
          <div className="mt-5 flex flex-wrap gap-3">
            <a href={`/placement-portal/exam/${paperId}`} className={primary}>Open practice exam <ArrowRight size={17} aria-hidden="true" /></a>
            <button type="button" disabled={loadingFeedback} onClick={() => { setTurns([]); setFeedback(""); setFeedbackError(""); }} className={secondary}>Practice again</button>
          </div>
        </>}
      </section>
    </div>
  );
}
