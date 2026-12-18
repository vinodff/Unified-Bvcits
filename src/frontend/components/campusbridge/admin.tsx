"use client";

import { useCallback, useEffect, useState } from "react";
import { Play, RefreshCw } from "lucide-react";
import type { MessageKey } from "@/shared/campusbridge/i18n";
import { api, errorText, useApp } from "./core";
import { Spinner, useFormatDate } from "./ui";

interface AuditEntry {
  id: number;
  at: string | null;
  actorEmail: string | null;
  actorRole: string | null;
  action: string;
  targetType: string | null;
  targetId: string | null;
  outcome: string;
}
interface Feed {
  source: string;
  label: string;
  enabled: boolean;
  lastRunAt: string | null;
  lastStatus: string;
  lastError: string | null;
  stored: number;
}
interface OutboxMsg {
  id: number;
  at: string | null;
  target: string;
  text: string;
  mode: string;
  status: string;
}

export function AdminScreen() {
  const { t, toast } = useApp();
  const fmt = useFormatDate();
  const [audit, setAudit] = useState<AuditEntry[] | null>(null);
  const [feeds, setFeeds] = useState<Feed[] | null>(null);
  const [outbox, setOutbox] = useState<{ telegramLive: boolean; messages: OutboxMsg[] } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    const fail = (err: unknown) => setError(errorText(t, err));
    api<{ entries: AuditEntry[] }>("/api/cb/audit?limit=100").then((r) => setAudit(r.entries), fail);
    api<{ feeds: Feed[] }>("/api/cb/opportunities/feeds").then((r) => setFeeds(r.feeds), fail);
    api<{ telegramLive: boolean; messages: OutboxMsg[] }>("/api/cb/outbox").then(setOutbox, fail);
  }, [t]);

  useEffect(() => {
    load();
  }, [load]);

  async function run(kind: "feeds" | "tick") {
    setBusy(kind);
    try {
      if (kind === "feeds") {
        const r = await api<{ feeds: Feed[] }>("/api/cb/opportunities/feeds", { body: {} });
        setFeeds(r.feeds);
      } else {
        const r = await api<{ result: { published: string[]; reminders: number } }>("/api/cb/scheduler/tick", { body: {} });
        toast(t("admin.schedulerResult", { p: r.result.published.length, r: r.result.reminders }));
      }
      load();
    } catch (err) {
      toast(errorText(t, err), "error");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="grid gap-6">
      <h1 className="cb-h1">{t("admin.title")}</h1>
      {error && (
        <p role="alert" style={{ color: "var(--cb-alert)" }}>
          {error}
        </p>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        <section className="cb-sheet p-4" aria-labelledby="ad-sched">
          <h2 id="ad-sched" className="cb-h2">
            {t("admin.scheduler")}
          </h2>
          <p className="mt-1 cb-small cb-muted">{t("admin.schedulerHelp")}</p>
          <button className="cb-btn mt-3" onClick={() => run("tick")} disabled={busy !== null}>
            {busy === "tick" ? <Spinner label={t("common.loading")} /> : <><Play size={16} aria-hidden /> {t("admin.schedulerRun")}</>}
          </button>
        </section>

        <section className="cb-sheet p-4" aria-labelledby="ad-feeds">
          <h2 id="ad-feeds" className="cb-h2">
            {t("admin.feeds")}
          </h2>
          {!feeds ? (
            <Spinner label={t("common.loading")} />
          ) : (
            <ul className="mt-2 grid gap-2 cb-small">
              {feeds.map((f) => (
                <li key={f.source}>
                  <p className="font-semibold">{t(`opp.src.${f.source}` as MessageKey)}</p>
                  <p className="cb-muted">
                    {t("admin.feedStored", { n: f.stored })}.{" "}
                    {!f.enabled ? t("admin.feedDisabled") : f.lastRunAt ? t("admin.feedLast", { when: fmt(f.lastRunAt), status: f.lastStatus }) : t("admin.feedNever")}
                  </p>
                  {f.lastError && <p style={{ color: "var(--cb-alert)" }} className="break-words">{f.lastError}</p>}
                </li>
              ))}
            </ul>
          )}
          <button className="cb-btn cb-btn-quiet mt-3" onClick={() => run("feeds")} disabled={busy !== null}>
            {busy === "feeds" ? <Spinner label={t("common.loading")} /> : <><RefreshCw size={16} aria-hidden /> {t("admin.feedsRefresh")}</>}
          </button>
        </section>
      </div>

      <section aria-labelledby="ad-audit">
        <h2 id="ad-audit" className="cb-h2">
          {t("admin.audit")}
        </h2>
        <p className="mt-1 cb-small cb-muted">{t("admin.auditHelp")}</p>
        {!audit ? (
          <Spinner label={t("common.loading")} />
        ) : (
          <div className="cb-sheet mt-2 overflow-x-auto" data-lenis-prevent tabIndex={0} role="region" aria-label={t("admin.audit")}>
            <table className="w-full min-w-[40rem] text-left cb-small">
              <thead>
                <tr className="border-b" style={{ borderColor: "var(--cb-rule)" }}>
                  <th scope="col" className="p-2">{t("admin.col.time")}</th>
                  <th scope="col" className="p-2">{t("admin.col.user")}</th>
                  <th scope="col" className="p-2">{t("admin.col.action")}</th>
                  <th scope="col" className="p-2">{t("admin.col.target")}</th>
                  <th scope="col" className="p-2">{t("admin.col.outcome")}</th>
                </tr>
              </thead>
              <tbody>
                {audit.map((e) => (
                  <tr key={e.id} className="border-b align-top" style={{ borderColor: "var(--cb-rule)" }}>
                    <td className="p-2 whitespace-nowrap">{fmt(e.at)}</td>
                    <td className="p-2 break-all">
                      {e.actorEmail ?? "—"}
                      {e.actorRole && <span className="block cb-muted">{e.actorRole}</span>}
                    </td>
                    <td className="p-2 font-semibold">{e.action}</td>
                    <td className="p-2 break-all">{e.targetType ? `${e.targetType} ${e.targetId?.slice(0, 8) ?? ""}` : "—"}</td>
                    <td className="p-2" style={{ color: e.outcome === "success" ? "var(--cb-seal)" : "var(--cb-alert)" }}>
                      {e.outcome}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section aria-labelledby="ad-outbox">
        <h2 id="ad-outbox" className="cb-h2">
          {t("admin.outbox")}
        </h2>
        {outbox && <p className="mt-1 cb-small cb-muted">{outbox.telegramLive ? t("admin.outboxLive") : t("admin.outboxSandbox")}</p>}
        {outbox && outbox.messages.length === 0 && <p className="cb-muted">{t("admin.outboxEmpty")}</p>}
        <ul className="mt-2 grid gap-2">
          {outbox?.messages.slice(0, 10).map((m) => (
            <li key={m.id} className="cb-sheet p-3 cb-small">
              <p className="cb-muted">
                {fmt(m.at)} — {m.target} — {m.mode} — {m.status}
              </p>
              <pre className="mt-1 whitespace-pre-wrap break-words font-sans">{m.text.replace(/<[^>]+>/g, "")}</pre>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
