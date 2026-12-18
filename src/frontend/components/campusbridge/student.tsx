"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Bookmark, BookmarkCheck, ExternalLink } from "lucide-react";
import type { MessageKey } from "@/shared/campusbridge/i18n";
import { api, errorText, useApp } from "./core";
import { SpeakButton, Spinner, useFormatDate } from "./ui";

interface Opportunity {
  id: string;
  source: string;
  title: string;
  organization: string;
  kind: string;
  deadline: string | null;
  applyUrl: string;
  isSample: boolean;
  mode: string | null;
  location: string | null;
}

type ReasonCode =
  | { code: "skills"; values: string[] }
  | { code: "interest"; values: string[] }
  | { code: "kind"; value: string }
  | { code: "year"; value: number }
  | { code: "closes"; value: number };

interface Match {
  opportunity: Opportunity;
  score: number;
  reasonCodes: ReasonCode[];
  daysLeft: number | null;
  saved: boolean;
}

interface StudentLite {
  id: string;
  fullName: string;
  department: string | null;
  studyYear: number | null;
  skills: string[];
  interests: string[];
}

export function OpportunitiesScreen() {
  const { t, user, can, toast } = useApp();
  const fmt = useFormatDate();
  const mentor = can("opportunity.viewAny");
  const [students, setStudents] = useState<StudentLite[]>([]);
  const [studentId, setStudentId] = useState<string | null>(user?.role === "student" ? user.id : null);
  const [data, setData] = useState<{ student: StudentLite; matches: Match[] } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!mentor) return;
    api<{ students: StudentLite[] }>("/api/cb/students").then(
      (r) => {
        setStudents(r.students);
        setStudentId((s) => s ?? r.students[0]?.id ?? null);
      },
      (err) => setError(errorText(t, err)),
    );
  }, [mentor, t]);

  const load = useCallback(() => {
    if (!studentId) return;
    setData(null);
    setError(null);
    const q = user?.id === studentId ? "" : `?studentId=${studentId}`;
    api<{ student: StudentLite; matches: Match[] }>(`/api/cb/opportunities${q}`).then(setData, (err) => setError(errorText(t, err)));
  }, [studentId, user, t]);

  useEffect(() => {
    load();
  }, [load]);

  async function toggleSave(m: Match) {
    try {
      await api(`/api/cb/opportunities/${m.opportunity.id}/save`, { body: { saved: !m.saved } });
      setData((d) => d && { ...d, matches: d.matches.map((x) => (x.opportunity.id === m.opportunity.id ? { ...x, saved: !x.saved } : x)) });
      if (!m.saved) toast(t("opp.saved"));
    } catch (err) {
      toast(errorText(t, err), "error");
    }
  }

  if (!user) return null;
  const top = data?.matches[0];

  return (
    <div className="grid gap-5">
      <div>
        <h1 className="cb-h1">{data && user.id !== data.student.id ? t("opp.titleFor", { name: data.student.fullName }) : t("opp.title")}</h1>
        <p className="mt-1 max-w-prose cb-muted">{t("opp.help")}</p>
      </div>

      {mentor && students.length > 0 && (
        <div className="cb-field max-w-sm">
          <label htmlFor="opp-student">{t("opp.pickStudent")}</label>
          <select id="opp-student" className="cb-input" value={studentId ?? ""} onChange={(e) => setStudentId(e.target.value)}>
            {students.map((s) => (
              <option key={s.id} value={s.id}>
                {s.fullName} ({s.department}, {t("prof.year", { y: s.studyYear ?? "-" })})
              </option>
            ))}
          </select>
        </div>
      )}

      {data && (
        <section className="cb-sheet p-4 cb-small" aria-label={t("opp.profile")}>
          <p>
            <span className="font-semibold">{t("opp.skills")}:</span> {data.student.skills.join(", ") || "—"}
          </p>
          <p>
            <span className="font-semibold">{t("opp.interests")}:</span> {data.student.interests.join(", ") || "—"}
          </p>
          {top && <SpeakButton className="mt-2" text={t("opp.spokenTop", { title: top.opportunity.title, score: top.score })} />}
        </section>
      )}

      {error && (
        <p role="alert" style={{ color: "var(--cb-alert)" }}>
          {error}
        </p>
      )}
      {!data && !error && <Spinner label={t("common.loading")} />}
      {data && data.matches.length === 0 && <p className="cb-muted">{t("opp.empty")}</p>}

      {data && data.matches.length > 0 && (
        <ol className="cb-sheet cb-ledger">
          {data.matches.map((m, i) => (
            <li key={m.opportunity.id} className="grid gap-2 p-4 sm:grid-cols-[3rem_minmax(0,1fr)_auto] sm:items-start">
              <span className="text-2xl font-extrabold tabular-nums cb-muted" aria-hidden>
                {i + 1}
              </span>
              <div className="min-w-0">
                <h2 className="cb-h3 break-words">{m.opportunity.title}</h2>
                <p className="cb-small cb-muted">
                  {m.opportunity.organization} — {t(`opp.kind.${m.opportunity.kind}` as MessageKey)}
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <span className="cb-chip font-semibold">{t("opp.score", { score: m.score })}</span>
                  <span className="cb-chip" style={m.daysLeft !== null && m.daysLeft <= 7 ? { borderColor: "var(--cb-pending)", color: "var(--cb-pending)" } : undefined}>
                    {m.daysLeft === null ? t("opp.noDeadline") : m.daysLeft === 0 ? t("opp.closesToday") : t("opp.daysLeft", { n: m.daysLeft })}
                  </span>
                  <span className="cb-chip">{t(`opp.src.${m.opportunity.source}` as MessageKey)}</span>
                  {m.opportunity.isSample && <span className="cb-chip">{t("opp.sample")}</span>}
                </div>
                {m.reasonCodes.filter((r) => r.code !== "closes").length > 0 && (
                  <ul className="mt-2 list-disc pl-5 cb-small">
                    {m.reasonCodes.map((r) => {
                      if (r.code === "skills") return <li key={r.code}>{t("opp.r.skills", { list: r.values.join(", ") })}</li>;
                      if (r.code === "interest") return <li key={r.code}>{t("opp.r.interest", { list: r.values.map((c) => t(`concept.${c}` as MessageKey)).join(", ") })}</li>;
                      if (r.code === "kind") return <li key={r.code}>{t("opp.r.kind", { kind: t(`opp.kind.${r.value}` as MessageKey) })}</li>;
                      if (r.code === "year") return <li key={r.code}>{t("opp.r.year", { y: r.value })}</li>;
                      return null;
                    })}
                  </ul>
                )}
                {m.opportunity.deadline && <p className="mt-1 cb-small cb-muted">{t("opp.deadline", { date: fmt(m.opportunity.deadline, false) })}</p>}
              </div>
              <div className="flex flex-wrap gap-2 sm:flex-col">
                <a className="cb-btn cb-btn-quiet cb-btn-sm" href={m.opportunity.applyUrl} target="_blank" rel="noopener noreferrer">
                  <ExternalLink size={16} aria-hidden /> {t("opp.apply")}
                </a>
                {user.role === "student" && user.id === data.student.id && (
                  <button type="button" className="cb-btn cb-btn-sm" aria-pressed={m.saved} onClick={() => toggleSave(m)}>
                    {m.saved ? <BookmarkCheck size={16} aria-hidden /> : <Bookmark size={16} aria-hidden />}
                    {m.saved ? t("opp.saved") : t("opp.save")}
                  </button>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

// --- resume ----------------------------------------------------------------------------

interface Feedback {
  score: number;
  subScores: Record<string, number>;
  targetLabel: string;
  improvements: { id: string; title: string; detail: string }[];
}

export function ResumeScreen() {
  const { t, toast } = useApp();
  const [roles, setRoles] = useState<Record<string, string>>({});
  const [role, setRole] = useState("software");
  const [text, setText] = useState("");
  const [jd, setJd] = useState("");
  const [busy, setBusy] = useState(false);
  const [fb, setFb] = useState<Feedback | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<{ roles: Record<string, string> }>("/api/cb/resume/score").then((r) => setRoles(r.roles), (err) => setError(errorText(t, err)));
  }, [t]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ feedback: Feedback }>("/api/cb/resume/score", { body: { text, role, jobDescription: jd || undefined } });
      setFb(r.feedback);
    } catch (err) {
      const msg = errorText(t, err);
      setError(msg);
      toast(msg, "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <section aria-labelledby="res-title">
        <h1 id="res-title" className="cb-h1">
          {t("res.title")}
        </h1>
        <p className="mt-1 cb-muted">{t("res.help")}</p>
        <form onSubmit={submit} className="mt-4 grid gap-4">
          <div className="cb-field">
            <label htmlFor="res-role">{t("res.role")}</label>
            <select id="res-role" className="cb-input" value={role} onChange={(e) => setRole(e.target.value)}>
              {Object.entries(roles).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div className="cb-field">
            <label htmlFor="res-text">{t("res.paste")}</label>
            <textarea id="res-text" className="cb-input" style={{ minHeight: "16rem" }} required minLength={80} maxLength={20000} value={text} onChange={(e) => setText(e.target.value)} />
          </div>
          <div className="cb-field">
            <label htmlFor="res-jd">
              {t("res.jd")} <span className="cb-muted font-normal">({t("common.optional")})</span>
            </label>
            <textarea id="res-jd" className="cb-input" maxLength={8000} value={jd} onChange={(e) => setJd(e.target.value)} />
          </div>
          {error && (
            <p role="alert" style={{ color: "var(--cb-alert)" }} className="font-semibold">
              {error}
            </p>
          )}
          <button className="cb-btn" disabled={busy}>
            {busy ? <Spinner label={t("res.checking")} /> : t("res.check")}
          </button>
        </form>
      </section>

      <section aria-live="polite" aria-label={t("res.top3")}>
        {fb && (
          <div className="cb-sheet p-5">
            <p className="text-5xl font-extrabold tabular-nums">
              {fb.score}
              <span className="text-xl font-semibold cb-muted">/100</span>
            </p>
            <p className="cb-h3 mt-1">{t("res.score", { score: fb.score })}</p>
            <p className="cb-small cb-muted">{t("res.against", { target: fb.targetLabel })}</p>
            <SpeakButton className="mt-2" text={t("res.spoken", { score: fb.score, first: fb.improvements[0]?.title ?? "" })} />
            <dl className="mt-4 grid gap-2">
              {Object.entries(fb.subScores).map(([k, v]) => (
                <div key={k}>
                  <div className="flex justify-between cb-small">
                    <dt>{t(`res.sub.${k}` as MessageKey)}</dt>
                    <dd className="tabular-nums">{v}</dd>
                  </div>
                  <div className="cb-progress" aria-hidden>
                    <span style={{ width: `${v}%` }} />
                  </div>
                </div>
              ))}
            </dl>
            <h2 className="cb-h2 mt-5">{t("res.top3")}</h2>
            <ol className="mt-2 grid gap-3">
              {fb.improvements.map((imp, i) => (
                <li key={imp.id} className="grid grid-cols-[2rem_minmax(0,1fr)] gap-2">
                  <span className="text-xl font-extrabold" aria-hidden>
                    {i + 1}
                  </span>
                  <div>
                    <p className="font-semibold">{imp.title}</p>
                    <p className="cb-small break-words">{imp.detail}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        )}
      </section>
    </div>
  );
}

// --- profile -----------------------------------------------------------------------------

export function ProfileScreen() {
  const { t, user, can, toast } = useApp();
  const [code, setCode] = useState<string | null>(null);
  const [linked, setLinked] = useState<boolean | null>(null);

  useEffect(() => {
    api<{ profile: { telegramLinked: boolean } | null }>("/api/cb/me").then((r) => setLinked(r.profile?.telegramLinked ?? null), () => {});
  }, []);

  async function getCode() {
    try {
      const r = await api<{ code: string }>("/api/cb/telegram/link", { body: {} });
      setCode(r.code);
    } catch (err) {
      toast(errorText(t, err), "error");
    }
  }

  if (!user) return null;
  return (
    <div className="grid max-w-xl gap-5">
      <h1 className="cb-h1">{t("prof.title")}</h1>
      <dl className="cb-sheet grid gap-1 p-4">
        <dt className="cb-small cb-muted">{t("common.email")}</dt>
        <dd className="break-all">{user.email}</dd>
        <dt className="mt-2 cb-small cb-muted">{t("prof.department")}</dt>
        <dd>
          {user.department ?? "—"}
          {user.studyYear ? `, ${t("prof.year", { y: user.studyYear })}` : ""}
        </dd>
      </dl>
      {can("telegram.link") && (
        <section className="cb-sheet p-4" aria-labelledby="tg-title">
          <h2 id="tg-title" className="cb-h2">
            {t("prof.telegram")}
          </h2>
          <p className="mt-1 cb-small cb-muted">{t("prof.telegramHelp")}</p>
          {linked && <p className="mt-2 font-semibold" style={{ color: "var(--cb-seal)" }}>{t("prof.linked")}</p>}
          <button className="cb-btn mt-3" onClick={getCode}>
            {t("prof.getCode")}
          </button>
          {code && (
            <p className="mt-3 text-lg" role="status">
              {t("prof.code", { code })}
            </p>
          )}
        </section>
      )}
    </div>
  );
}
