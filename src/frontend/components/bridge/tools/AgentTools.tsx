"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowRight, RotateCcw } from "lucide-react";
import { runPreview } from "@/backend/bridge/tools/run";
import { exams, examples, profiles, reviewResume, sampleResume, sampleResumes, type Language, type Tool } from "@/shared/bridge/tools/model";
import { prompts } from "../copy";
import { labels } from "./labels";
import { Results, type Result } from "./Results";
import styles from "./tools.module.css";

interface Props {
  agent: Tool;
  lang: Language;
  preset?: string;
  initialProfile?: number;
  onReview?: (job: string, profile: number) => void;
}

export function AgentTools(props: Props) {
  return <ToolForm {...props} key={`${props.agent}-${props.preset}-${props.initialProfile}`} />;
}

function ToolForm({ agent, lang, preset, onReview, initialProfile = 0 }: Props) {
  const ui = labels(lang);
  const [input, setInput] = useState(preset?.trim() || examples[agent]);
  const [profile, setProfile] = useState(initialProfile);
  const [resume, setResume] = useState(sampleResumes[initialProfile] ?? sampleResume);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (result && panel.current) {
      panel.current.focus({ preventScroll: true });
      panel.current.scrollIntoView({ block: "nearest" });
    }
  }, [result]);

  function edit(next: string) {
    setInput(next);
    setError(false);
    setResult(null);
  }

  async function run(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(false);
    setResult(null);
    try {
      const output = agent === "resume"
        ? { agent, ...reviewResume(resume, input) } as const
        : await runPreview(agent, input, profile);
      if (output) setResult(output);
      else setError(true);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  const valid = input.trim().length > 0 && (agent !== "resume" || resume.trim().length >= 40);

  return (
    <div className={styles.tool} lang={lang}>
      <form onSubmit={run}>
        <fieldset className={styles.stack} disabled={busy}>
          {agent === "opportunities" && <>
            <p className={styles.note}>{ui.feeds}</p>
            <label>
              {ui.profile}
              <select value={profile} onChange={(e) => {
                const index = Number(e.target.value);
                setProfile(index);
                edit(profiles[index].skills);
              }}>
                {profiles.map((person, i) =>
                  <option key={person.name} value={i}>{person.name} · {person.department}</option>)}
              </select>
            </label>
          </>}
          {agent === "resume" && (
            <label>
              {ui.text}
              <textarea value={resume} rows={6} required minLength={40} maxLength={20000}
                onChange={(e) => { setResume(e.target.value); edit(input); }} />
              <span className={styles.note}>{ui.local} · {resume.trim().length} / 20000</span>
              {resume.trim().length < 40 && <span className={styles.note}>
                {ui.t("Enter at least 40 characters.", "కనీసం 40 అక్షరాలు రాయండి.", "कम से कम 40 अक्षर लिखें।")}
              </span>}
            </label>
          )}
          <label>
            {prompts[agent][lang]}
            {agent === "exams"
              ? <select value={input} onChange={(e) => edit(e.target.value)}>
                {preset?.trim() && !exams.includes(preset.trim()) && <option>{preset.trim()}</option>}
                {exams.map((exam) => <option key={exam}>{exam}</option>)}
              </select>
              : <textarea value={input} rows={agent === "opportunities" ? 2 : 3} required
                  maxLength={agent === "resume" ? 10000 : 600} onChange={(e) => edit(e.target.value)} />}
          </label>
          <div className={styles.bar}>
            <button className={styles.primary} type="submit" disabled={!valid || busy}>
              {busy ? ui.busy : ui.action[agent]} <ArrowRight size={17} />
            </button>
            {agent !== "exams" && (
              <button className={styles.link} type="button" onClick={() => {
                setResume(sampleResume);
                setProfile(0);
                edit(examples[agent]);
              }}><RotateCcw size={14} /> {ui.sample}</button>
            )}
          </div>
        </fieldset>
      </form>
      {error && <p className={styles.error} role="alert">{ui.error}</p>}
      {result && <div className={styles.panel} tabIndex={-1} ref={panel} role="region" aria-label={ui.action[agent]}>
        <Results result={result} lang={lang} onReview={onReview && (job => onReview(job, profile))} />
      </div>}
    </div>
  );
}
