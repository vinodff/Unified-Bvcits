"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { CB_DEPARTMENTS } from "@/shared/campusbridge/roles";
import type { MessageKey } from "@/shared/campusbridge/i18n";
import type { FormattedCircular } from "@/shared/campusbridge/circulars/format";
import { api, errorText, useApp } from "./core";
import { CircularList } from "./home";
import { CircularDocument, SpeakButton, Spinner, StatusStamp, useFormatDate } from "./ui";

const CATEGORIES = ["event", "exam", "holiday", "meeting", "fee", "general"] as const;
const AUDIENCES = ["students", "staff", "all"] as const;

interface Circular {
  id: string;
  refNo: string | null;
  subject: string;
  body: string;
  department: string;
  status: string;
  version: number;
  draftSource: string;
  draftMs: number;
  requestedBy: { id: string; name: string };
  approvedBy: { id: string; name: string } | null;
  rejectedReason: string | null;
  publishAt: string | null;
  publishedAt: string | null;
  updatedAt: string | null;
  channelResults: Record<string, { ok?: boolean; mode?: string; error?: string }>;
  formatted: FormattedCircular;
}

/** Local datetime-local value → ISO with the browser's offset. */
function localToIso(v: string): string | null {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function RequestForm({ onCreated }: { onCreated: (c: Circular) => void }) {
  const { t, user, toast } = useApp();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    category: "event",
    topic: "",
    details: "",
    eventDate: "",
    eventTime: "",
    venue: "",
    audience: "students",
    department: user?.department ?? "CSE",
    publishAt: "",
    submit: true,
  });
  const set = (k: keyof typeof form, v: string | boolean) => setForm((f) => ({ ...f, [k]: v }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ circular: Circular }>("/api/cb/circulars", {
        body: {
          category: form.category,
          topic: form.topic,
          details: form.details,
          eventDate: form.eventDate || null,
          eventTime: form.eventTime || null,
          venue: form.venue || null,
          audience: form.audience,
          department: form.department,
          publishAt: localToIso(form.publishAt),
          submit: form.submit,
        },
      });
      toast(`${t("circ.done.requested")} ${t("circ.draftedIn", { s: (r.circular.draftMs / 1000).toFixed(1), source: r.circular.draftSource })}`);
      onCreated(r.circular);
    } catch (err) {
      const msg = errorText(t, err);
      setError(msg);
    } finally {
      setBusy(false);
    }
  }

  const depts = user?.role === "admin" ? CB_DEPARTMENTS : ([user?.department ?? "CSE", "ALL"] as const);

  return (
    <section className="cb-sheet p-5" aria-labelledby="cb-req-title">
      <h2 id="cb-req-title" className="cb-h2">
        {t("circ.requestTitle")}
      </h2>
      <p className="mt-1 cb-small cb-muted">{t("circ.requestHelp")}</p>
      <form onSubmit={submit} className="mt-4 grid gap-4 sm:grid-cols-2">
        <div className="cb-field">
          <label htmlFor="c-cat">{t("circ.category")}</label>
          <select id="c-cat" className="cb-input" value={form.category} onChange={(e) => set("category", e.target.value)}>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {t(`circ.cat.${c}` as MessageKey)}
              </option>
            ))}
          </select>
        </div>
        <div className="cb-field">
          <label htmlFor="c-aud">{t("circ.audience")}</label>
          <select id="c-aud" className="cb-input" value={form.audience} onChange={(e) => set("audience", e.target.value)}>
            {AUDIENCES.map((a) => (
              <option key={a} value={a}>
                {t(`circ.aud.${a}` as MessageKey)}
              </option>
            ))}
          </select>
        </div>
        <div className="cb-field sm:col-span-2">
          <label htmlFor="c-topic">{t("circ.topic")}</label>
          <input id="c-topic" className="cb-input" required minLength={4} maxLength={140} placeholder={t("circ.topicPlaceholder")} value={form.topic} onChange={(e) => set("topic", e.target.value)} />
        </div>
        <div className="cb-field sm:col-span-2">
          <label htmlFor="c-details">{t("circ.details")}</label>
          <textarea id="c-details" className="cb-input" maxLength={2000} placeholder={t("circ.detailsPlaceholder")} value={form.details} onChange={(e) => set("details", e.target.value)} />
        </div>
        <div className="cb-field">
          <label htmlFor="c-date">
            {t("circ.date")} <span className="cb-muted font-normal">({t("common.optional")})</span>
          </label>
          <input id="c-date" type="date" className="cb-input" value={form.eventDate} onChange={(e) => set("eventDate", e.target.value)} />
        </div>
        <div className="cb-field">
          <label htmlFor="c-time">
            {t("circ.time")} <span className="cb-muted font-normal">({t("common.optional")})</span>
          </label>
          <input id="c-time" type="time" className="cb-input" value={form.eventTime} onChange={(e) => set("eventTime", e.target.value)} />
        </div>
        <div className="cb-field">
          <label htmlFor="c-venue">
            {t("circ.venue")} <span className="cb-muted font-normal">({t("common.optional")})</span>
          </label>
          <input id="c-venue" className="cb-input" maxLength={120} value={form.venue} onChange={(e) => set("venue", e.target.value)} />
        </div>
        <div className="cb-field">
          <label htmlFor="c-dept">{t("circ.department")}</label>
          <select id="c-dept" className="cb-input" value={form.department} onChange={(e) => set("department", e.target.value)}>
            {depts.map((d) => (
              <option key={d} value={d}>
                {d === "ALL" ? t("circ.dept.ALL") : d}
              </option>
            ))}
          </select>
        </div>
        <div className="cb-field sm:col-span-2">
          <label htmlFor="c-pub">
            {t("circ.publishAt")} <span className="cb-muted font-normal">({t("common.optional")})</span>
          </label>
          <input id="c-pub" type="datetime-local" className="cb-input" value={form.publishAt} onChange={(e) => set("publishAt", e.target.value)} aria-describedby="c-pub-help" />
          <p id="c-pub-help" className="cb-small cb-muted">
            {t("circ.publishAtHelp")}
          </p>
        </div>
        <label className="flex items-center gap-3 sm:col-span-2">
          <input type="checkbox" className="h-5 w-5" checked={form.submit} onChange={(e) => set("submit", e.target.checked)} />
          {t("circ.submitNow")}
        </label>
        {error && (
          <p role="alert" className="font-semibold sm:col-span-2" style={{ color: "var(--cb-alert)" }}>
            {error}
          </p>
        )}
        <div className="sm:col-span-2">
          <button type="submit" className="cb-btn w-full sm:w-auto" disabled={busy}>
            {busy ? <Spinner label={t("circ.drafting")} /> : t("circ.draft")}
          </button>
        </div>
      </form>
    </section>
  );
}

export function CircularsScreen() {
  const { t, user, can } = useApp();
  const router = useRouter();
  const view = useSearchParams().get("view");
  const [items, setItems] = useState<Circular[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const staffView = can("circular.viewDrafts");
  const reviewView = view === "review" && user?.role === "hod";

  const load = useCallback(() => {
    setError(null);
    const url = reviewView ? "/api/cb/circulars?queue=review" : staffView ? "/api/cb/circulars" : "/api/cb/circulars/public";
    api<{ circulars: Circular[] }>(url).then(
      (r) => setItems(r.circulars),
      (err) => setError(errorText(t, err)),
    );
  }, [reviewView, staffView, t]);

  useEffect(() => {
    load();
  }, [load]);

  const title = reviewView ? t("circ.queue") : staffView ? (user?.role === "staff" ? t("circ.mine") : t("circ.all")) : t("circ.portalTitle");
  const empty = reviewView ? t("circ.queueEmpty") : staffView ? t("circ.listEmpty") : t("circ.portalEmpty");

  return (
    <div className="grid gap-6">
      {can("circular.request") && !reviewView && <RequestForm onCreated={(c) => router.push(`/campusbridge/circulars/${c.id}`)} />}
      <section aria-labelledby="cb-circ-list">
        <div className="flex items-center justify-between gap-2">
          <h1 id="cb-circ-list" className="cb-h1">
            {title}
          </h1>
          <button type="button" className="cb-btn cb-btn-quiet cb-btn-sm" onClick={load}>
            {t("common.refresh")}
          </button>
        </div>
        {error ? (
          <p role="alert" className="mt-2" style={{ color: "var(--cb-alert)" }}>
            {error}
          </p>
        ) : items === null ? (
          <p className="mt-2">
            <Spinner label={t("common.loading")} />
          </p>
        ) : (
          <CircularList items={items} empty={empty} />
        )}
      </section>
    </div>
  );
}

// --- detail -----------------------------------------------------------------------------

interface HistoryEvent {
  id: number;
  at: string | null;
  actorName: string;
  actorRole: string;
  action: string;
  changes: Record<string, { before: unknown; after: unknown }> | null;
  note: string | null;
}

export function CircularDetail({ id }: { id: string }) {
  const { t, user, can, toast } = useApp();
  const fmt = useFormatDate();
  const [c, setC] = useState<Circular | null>(null);
  const [events, setEvents] = useState<HistoryEvent[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<"view" | "edit" | "reject" | "approve">("view");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [reason, setReason] = useState("");
  const [publishAt, setPublishAt] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await api<{ circular: Circular }>(`/api/cb/circulars/${id}`);
      setC(r.circular);
      setSubject(r.circular.subject);
      setBody(r.circular.body);
      if (can("circular.viewDrafts")) {
        api<{ events: HistoryEvent[] }>(`/api/cb/circulars/${id}/history`).then((h) => setEvents(h.events), () => setEvents([]));
      }
    } catch (err) {
      setError(errorText(t, err));
    }
  }, [id, can, t]);

  useEffect(() => {
    load();
  }, [load]);

  async function act(path: string, payload: unknown, done: MessageKey, method = "POST") {
    setBusy(true);
    try {
      const r = await api<{ circular: Circular }>(`/api/cb/circulars/${id}${path}`, { method, body: payload });
      setC(r.circular);
      setSubject(r.circular.subject);
      setBody(r.circular.body);
      setMode("view");
      toast(t(done));
      api<{ events: HistoryEvent[] }>(`/api/cb/circulars/${id}/history`).then((h) => setEvents(h.events), () => {});
    } catch (err) {
      toast(errorText(t, err), "error");
    } finally {
      setBusy(false);
    }
  }

  if (error)
    return (
      <p role="alert" style={{ color: "var(--cb-alert)" }}>
        {error}
      </p>
    );
  if (!c) return <Spinner label={t("common.loading")} />;

  const isHodReviewer = user?.role === "hod" && (c.department === "ALL" || c.department === user.department) && c.requestedBy.id !== user.id;
  const isRequester = user?.id === c.requestedBy.id;
  const statusText = t(`circ.status.${c.status}` as MessageKey);
  const tg = c.channelResults.telegram;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="grid gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <SpeakButton text={t("circ.spoken", { subject: c.subject, status: statusText })} />
          <span className="cb-chip">{t("circ.version", { v: c.version })}</span>
          {c.publishAt && c.status === "APPROVED" && <span className="cb-chip">{t("circ.scheduledFor", { when: fmt(c.publishAt) })}</span>}
          {c.publishedAt && <span className="cb-chip">{t("circ.publishedAt", { when: fmt(c.publishedAt) })}</span>}
        </div>

        {c.status === "REJECTED" && c.rejectedReason && (
          <p role="note" className="cb-sheet p-3 font-semibold" style={{ borderLeft: "6px solid var(--cb-alert)", color: "var(--cb-alert)" }}>
            {t("circ.rejectedBecause", { reason: c.rejectedReason })}
          </p>
        )}

        {mode === "edit" ? (
          <form
            className="cb-sheet grid gap-3 p-5"
            onSubmit={(e) => {
              e.preventDefault();
              act("", { subject, body, expectedVersion: c.version }, "circ.done.saved", "PATCH");
            }}
          >
            <div className="cb-field">
              <label htmlFor="e-sub">{t("circ.subject")}</label>
              <input id="e-sub" className="cb-input" value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={200} />
            </div>
            <div className="cb-field">
              <label htmlFor="e-body">{t("circ.body")}</label>
              <textarea id="e-body" className="cb-input" style={{ minHeight: "14rem" }} value={body} onChange={(e) => setBody(e.target.value)} maxLength={6000} />
            </div>
            <div className="flex flex-wrap gap-2">
              <button className="cb-btn" disabled={busy}>
                {t("circ.saveEdit")}
              </button>
              <button type="button" className="cb-btn cb-btn-quiet" onClick={() => setMode("view")}>
                {t("common.cancel")}
              </button>
            </div>
          </form>
        ) : (
          <CircularDocument formatted={c.formatted} status={c.status} />
        )}
      </div>

      <aside className="grid content-start gap-4">
        <section className="cb-sheet p-4">
          <StatusStamp status={c.status} />
          <p className="mt-3 cb-small">{t("circ.requestedBy", { name: c.requestedBy.name })}</p>
          {c.approvedBy && <p className="cb-small">{t("circ.approvedBy", { name: c.approvedBy.name })}</p>}
          <p className="cb-small cb-muted">{t("circ.draftedIn", { s: (c.draftMs / 1000).toFixed(1), source: c.draftSource })}</p>

          <div className="mt-4 grid gap-2">
            {isHodReviewer && c.status === "PENDING_APPROVAL" && mode === "view" && (
              <>
                <button className="cb-btn cb-btn-seal" onClick={() => setMode("approve")}>
                  {t("circ.approve")}
                </button>
                <button className="cb-btn cb-btn-quiet" onClick={() => setMode("edit")}>
                  {t("circ.edit")}
                </button>
                <button className="cb-btn cb-btn-alert" onClick={() => setMode("reject")}>
                  {t("circ.reject")}
                </button>
              </>
            )}
            {isHodReviewer && c.status === "APPROVED" && mode === "view" && (
              <button className="cb-btn cb-btn-quiet" onClick={() => setMode("edit")}>
                {t("circ.edit")}
              </button>
            )}
            {isRequester && c.status === "DRAFT" && mode === "view" && (
              <>
                <button className="cb-btn" disabled={busy} onClick={() => act("/submit", {}, "circ.done.requested")}>
                  {t("circ.submit")}
                </button>
                <button className="cb-btn cb-btn-quiet" onClick={() => setMode("edit")}>
                  {t("circ.edit")}
                </button>
              </>
            )}
            {isRequester && c.status === "REJECTED" && (
              <button className="cb-btn" disabled={busy} onClick={() => act("/revise", {}, "circ.done.saved")}>
                {t("circ.revise")}
              </button>
            )}
            {can("circular.publishNow") && c.status === "APPROVED" && (
              <button className="cb-btn cb-btn-seal" disabled={busy} onClick={() => act("/publish", {}, "circ.done.published")}>
                {t("circ.publishNow")}
              </button>
            )}

            {mode === "approve" && (
              <form
                className="grid gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  act("/approve", { expectedVersion: c.version, publishAt: localToIso(publishAt) }, "circ.done.approved");
                }}
              >
                <div className="cb-field">
                  <label htmlFor="a-pub">{t("circ.publishAt")}</label>
                  <input id="a-pub" type="datetime-local" className="cb-input" value={publishAt} onChange={(e) => setPublishAt(e.target.value)} aria-describedby="a-pub-help" />
                  <p id="a-pub-help" className="cb-small cb-muted">
                    {t("circ.publishAtHelp")}
                  </p>
                </div>
                <button className="cb-btn cb-btn-seal" disabled={busy}>
                  {t("circ.approveSchedule")}
                </button>
                <button type="button" className="cb-btn cb-btn-quiet" onClick={() => setMode("view")}>
                  {t("common.cancel")}
                </button>
              </form>
            )}
            {mode === "reject" && (
              <form
                className="grid gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  act("/reject", { expectedVersion: c.version, reason }, "circ.done.rejected");
                }}
              >
                <div className="cb-field">
                  <label htmlFor="r-reason">{t("circ.rejectReason")}</label>
                  <textarea id="r-reason" className="cb-input" required minLength={5} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
                </div>
                <button className="cb-btn cb-btn-alert" disabled={busy}>
                  {t("circ.reject")}
                </button>
                <button type="button" className="cb-btn cb-btn-quiet" onClick={() => setMode("view")}>
                  {t("common.cancel")}
                </button>
              </form>
            )}
          </div>
        </section>

        {c.status === "PUBLISHED" && (
          <section className="cb-sheet p-4" aria-labelledby="cb-ch">
            <h2 id="cb-ch" className="cb-h3">
              {t("circ.channels")}
            </h2>
            <ul className="mt-2 grid gap-1 cb-small">
              <li>✓ {t("circ.ch.portal")}</li>
              {tg && (
                <li>
                  {tg.ok ? "✓" : "✗"} {t("circ.ch.telegram")} — {tg.mode === "sandbox" ? t("circ.ch.sandbox") : tg.ok ? t("circ.ch.live") : t("circ.ch.failed", { error: tg.error ?? "" })}
                </li>
              )}
            </ul>
          </section>
        )}

        {events && (
          <section className="cb-sheet p-4" aria-labelledby="cb-hist">
            <h2 id="cb-hist" className="cb-h3">
              {t("circ.history")}
            </h2>
            {events.length === 0 ? (
              <p className="cb-small cb-muted">{t("circ.historyEmpty")}</p>
            ) : (
              <ol className="mt-3 grid gap-3 border-l-2 pl-4" style={{ borderColor: "var(--cb-rule)" }}>
                {events.map((e) => (
                  <li key={e.id} className="cb-small">
                    <p className="font-semibold">{t(`circ.ev.${e.action}` as MessageKey)}</p>
                    <p>
                      {e.actorName} ({t(`role.${e.actorRole}` as MessageKey)})
                    </p>
                    <p className="cb-muted">
                      <time dateTime={e.at ?? undefined}>{fmt(e.at)}</time>
                    </p>
                    {e.changes &&
                      Object.entries(e.changes).map(([field, ch]) => (
                        <details key={field} className="mt-1">
                          <summary className="cursor-pointer">{t("circ.changed", { field: t(`circ.field.${field}` as MessageKey) })}</summary>
                          <p className="mt-1 line-through cb-muted">{String(ch.before ?? "")}</p>
                          <p className="mt-1">{String(ch.after ?? "")}</p>
                        </details>
                      ))}
                    {e.note && <p className="cb-muted break-words">{e.note}</p>}
                  </li>
                ))}
              </ol>
            )}
          </section>
        )}
      </aside>
    </div>
  );
}
