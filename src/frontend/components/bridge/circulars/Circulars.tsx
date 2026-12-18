"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight, Check, Clock3, FileText, History, Plus, Send, Square, Volume2 } from "lucide-react";
import {
  apply, BODY_MAX, readArchive, releaseDue, SUBJECT_MAX,
  type Circular, type Entry,
} from "@/shared/bridge/circulars/workflow";
import { compose, labels, locales, type Language } from "./copy";
import css from "./circulars.module.css";

const STORAGE_KEY = "campusbridge.demo.circulars.v1";
type Props = { lang: Language; preset?: string };

function useArchive() {
  const [items, setItems] = useState<Circular[] | null>(null);
  const [temporary, setTemporary] = useState(false);

  useEffect(() => {
    try {
      setItems(releaseDue(readArchive(localStorage.getItem(STORAGE_KEY)), Date.now()));
    } catch {
      // Leave inaccessible or unrecognised data intact.
      setTemporary(true);
      setItems([]);
    }
  }, []);

  useEffect(() => {
    if (!items) return;
    if (!temporary) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(items.map(item => item.history)));
      } catch {
        setTemporary(true);
      }
    }
    const next = items.reduce((due, item) =>
      item.stage === "scheduled" && item.due ? Math.min(due, item.due) : due, Infinity);
    if (!Number.isFinite(next)) return;
    const timer = window.setTimeout(() => setItems(releaseDue(items, Date.now())),
      Math.min(2_147_483_647, Math.max(0, next - Date.now())));
    return () => window.clearTimeout(timer);
  }, [items, temporary]);

  return { items, setItems, temporary };
}

function ReadAloud({ lang, text }: Props & { text: string }) {
  const t = labels[lang];
  const utterance = useRef<SpeechSynthesisUtterance | null>(null);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setPlaying(false);
    return () => {
      if (utterance.current) {
        utterance.current = null;
        window.speechSynthesis.cancel();
      }
    };
  }, [lang, text]);

  function toggle() {
    if (playing) {
      utterance.current = null;
      window.speechSynthesis.cancel();
      setPlaying(false);
      return;
    }
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) {
      setFailed(true);
      return;
    }
    const voice = new SpeechSynthesisUtterance(text);
    voice.lang = locales[lang];
    utterance.current = voice;
    const finish = (event: Event) => {
      if (voice !== utterance.current) return;
      utterance.current = null;
      setFailed(event.type === "error");
      setPlaying(false);
    };
    voice.onend = finish;
    voice.onerror = finish;
    setFailed(false);
    setPlaying(true);
    window.speechSynthesis.speak(voice);
  }

  return <>
    <button type="button" className={css.link} onClick={toggle}>
      {playing ? <Square size={15} /> : <Volume2 size={16} />}
      {playing ? t.stop : t.speak}
    </button>
    {failed && <span role="status">{t.unavailable}</span>}
  </>;
}

function Request({ lang, preset, onDraft }: Props & { onDraft: (item: Circular) => void }) {
  const t = labels[lang];
  const [subject, setSubject] = useState("");
  const [details, setDetails] = useState(() => preset?.slice(0, 1800) ?? "");

  return <form className={css.stack} onSubmit={event => {
    event.preventDefault();
    const at = Date.now();
    onDraft(apply(undefined, {
      actor: "staff", kind: "drafted", at, subject: subject.trim(), body: compose(lang, at, subject, details),
    }));
  }}>
    <div className={css.row}>
      <h3>{t.request}</h3>
      <button type="button" className={css.link} onClick={() => {
        setSubject(t.exampleTitle);
        setDetails(t.exampleBody);
      }}>{t.sample}</button>
    </div>
    <label>{t.subject}
      <input value={subject} required maxLength={SUBJECT_MAX} placeholder={t.exampleTitle}
        onChange={event => setSubject(event.target.value)} />
    </label>
    <label>{t.details}
      <textarea value={details} required maxLength={1800} rows={4} placeholder={t.exampleBody}
        onChange={event => setDetails(event.target.value)} />
    </label>
    <div className={css.actions}>
      <button className={css.primary} disabled={!subject.trim() || !details.trim()}>
        {t.draft} <ArrowRight size={17} />
      </button>
    </div>
  </form>;
}

function formatTime(at: number, lang: Language) {
  return new Date(at).toLocaleString(locales[lang], { dateStyle: "medium", timeStyle: "medium" });
}

function Notice({ lang, item, onChange }: Props & { item: Circular; onChange: (next: Circular) => void }) {
  const t = labels[lang];
  const [body, setBody] = useState(item.body);
  const [editing, setEditing] = useState(false);
  const [schedule, setSchedule] = useState(false);
  const [date, setDate] = useState("");
  const [invalid, setInvalid] = useState(false);
  const review = item.stage === "review";
  const changed = body.trim() !== item.body;

  function update(kind: "approved" | "rejected" | "edited" | "published") {
    const at = Date.now();
    const next = changed ? apply(item, { kind: "edited", actor: "hod", body: body.trim(), at }) : item;
    onChange(kind === "edited" ? next : apply(next, { kind, actor: "hod", at }));
  }

  return <div className={css.stack}>
    <div className={css.row}>
      <h3 aria-live="polite">{t[item.stage]}</h3>
      <ReadAloud text={t[item.stage] + ". " + body} lang={lang} />
    </div>
    {review || editing ? <>
      <label>{t.text}
        <textarea rows={9} maxLength={BODY_MAX} value={body} onChange={event => setBody(event.target.value)} />
      </label>
      {editing && <p>{t.reapproval}</p>}
      <div className={css.actions}>
        {editing ? <>
          <button onClick={() => { setEditing(false); setBody(item.body); }}>{t.cancel}</button>
          <button className={css.primary} disabled={!changed || !body.trim()} onClick={() => update("edited")}>{t.save}</button>
        </> : <>
          <button className={css.reject} disabled={!body.trim()} onClick={() => update("rejected")}>{t.reject}</button>
          {changed && <button disabled={!body.trim()} onClick={() => update("edited")}>{t.save}</button>}
          <button className={css.primary} disabled={!body.trim()} onClick={() => update("approved")}><Check size={16} /> {t.approve}</button>
        </>}
      </div>
    </> : <>
      <div className={css.paper}>{item.body}</div>
      {item.stage === "rejected" && <p>{t.rejectedInfo}</p>}
      {item.stage === "published" && <p className={css.success}><Send size={16} /> {t.outbox}</p>}
      {item.stage === "scheduled" && item.due && <div>
        <strong>{t.when} · {formatTime(item.due, lang)}</strong>
        <p>{t.local}</p>
      </div>}
      {schedule ? <form className={css.stack} onSubmit={event => {
        event.preventDefault();
        const due = Date.parse(date);
        const at = Date.now();
        if (!Number.isFinite(due) || due <= at) return setInvalid(true);
        onChange(apply(item, { kind: "scheduled", actor: "hod", at, due }));
      }}>
        <label>{t.date}
          <input type="datetime-local" required value={date} onChange={event => { setDate(event.target.value); setInvalid(false); }} />
        </label>
        {invalid && <span role="alert">{t.invalid}</span>}
        <div className={css.actions}>
          <button type="button" onClick={() => setSchedule(false)}>{t.cancel}</button>
          <button className={css.primary}><Clock3 size={16} /> {t.later}</button>
        </div>
      </form> : <div className={css.actions}>
        {(item.stage === "approved" || item.stage === "scheduled") &&
          <button onClick={() => setEditing(true)}>{t.edit}</button>}
        {item.stage === "approved" && <>
          <button onClick={() => setSchedule(true)}><Clock3 size={16} /> {t.later}</button>
          <button className={css.primary} onClick={() => update("published")}><Send size={16} /> {t.publish}</button>
        </>}
      </div>}
    </>}
    <details className={css.log}>
      <summary><History size={16} /> {t.history} ({item.history.length})</summary>
      <ol>{item.history.map((event: Entry, i) => <li key={i}>
        <div className={css.row}>
          <strong>{t[event.actor]} · {t[event.kind]}</strong>
          <time dateTime={new Date(event.at).toISOString()}>{formatTime(event.at, lang)}</time>
        </div>
        {"body" in event && <details><summary><FileText size={14} /> {t.text}</summary>{event.body}</details>}
        {event.kind === "scheduled" && <span>{t.when} · {formatTime(event.due, lang)}</span>}
      </li>)}</ol>
    </details>
  </div>;
}

/** A browser-isolated rehearsal. Roles in this demo never grant access to live services. */
export function Circulars({ lang, preset }: Props) {
  const t = labels[lang];
  const { items, setItems, temporary } = useArchive();
  const [selected, setSelected] = useState(preset ? -1 : 0);
  if (!items) return <p aria-busy="true">{t.sandbox}</p>;
  const item = items[selected];

  return <section className={css.root} lang={lang}>
    <p>{t.sandbox}</p>
    {temporary && <p role="alert">{t.storage}</p>}
    {items.length > 0 && <div className={css.archive}>
      <select aria-label={t.archive} value={item ? selected : -1} onChange={event => setSelected(Number(event.target.value))}>
        <option value={-1}>{t.create}</option>
        {items.map((notice, i) => <option key={i} value={i}>
          {notice.subject} · {t[notice.stage]}
        </option>)}
      </select>
      {item && <button onClick={() => setSelected(-1)}><Plus size={16} /> {t.create}</button>}
    </div>}
    {item ?
      <Notice key={selected + "-" + item.history.length} item={item} lang={lang} onChange={next =>
        setItems(items.map((existing, i) => selected === i ? next : existing))} /> :
      <Request lang={lang} preset={preset} onDraft={draft => {
        setItems([draft, ...items]);
        setSelected(0);
      }} />}
  </section>;
}
