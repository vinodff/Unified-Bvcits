"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Bell } from "lucide-react";
import type { MessageKey } from "@/shared/campusbridge/i18n";
import { api, errorText, useApp, type ClientUser } from "./core";
import { SpeakButton, Spinner, StatusStamp, useFormatDate } from "./ui";

interface DemoAccount {
  email: string;
  role: string;
  fullName: string;
}

export function LoginPanel({ demo, demoPassword }: { demo: DemoAccount[]; demoPassword: string | null }) {
  const { t, setSession, toast } = useApp();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ user: ClientUser; permissions: string[] }>("/api/cb/auth/login", { body: { email, password } });
      setSession(r.user, r.permissions);
      router.refresh();
    } catch (err) {
      const msg = errorText(t, err);
      setError(msg);
      toast(msg, "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-6 md:grid-cols-[1fr_1fr]">
      <section className="cb-sheet p-5" aria-labelledby="cb-login-title">
        <h1 id="cb-login-title" className="cb-h1">
          {t("login.title")}
        </h1>
        <p className="mt-1 cb-muted">{t("login.subtitle")}</p>
        <form onSubmit={submit} className="mt-5 grid gap-4" noValidate>
          <div className="cb-field">
            <label htmlFor="cb-email">{t("common.email")}</label>
            <input id="cb-email" className="cb-input" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={Boolean(error)} />
          </div>
          <div className="cb-field">
            <label htmlFor="cb-password">{t("common.password")}</label>
            <input id="cb-password" className="cb-input" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} aria-invalid={Boolean(error)} />
          </div>
          {error && (
            <p role="alert" style={{ color: "var(--cb-alert)" }} className="font-semibold">
              {error}
            </p>
          )}
          <button className="cb-btn" type="submit" disabled={busy}>
            {busy ? <Spinner label={t("common.loading")} /> : t("common.signIn")}
          </button>
        </form>
        <p className="mt-5 cb-small">
          <Link className="underline underline-offset-2" href="/campusbridge/assistant">
            {t("login.guest")}
          </Link>
        </p>
      </section>

      {demo.length > 0 && (
        <section aria-labelledby="cb-demo-title">
          <h2 id="cb-demo-title" className="cb-h2">
            {t("login.demoTitle")}
          </h2>
          {demoPassword && <p className="mt-1 cb-small cb-muted">{t("login.demoHint", { pw: demoPassword })}</p>}
          <ul className="cb-sheet cb-ledger mt-3">
            {demo.map((d) => (
              <li key={d.email}>
                <button
                  type="button"
                  className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-[var(--cb-ink-soft)]"
                  onClick={() => {
                    setEmail(d.email);
                    if (demoPassword) setPassword(demoPassword);
                    document.getElementById("cb-email")?.focus();
                  }}
                >
                  <span>
                    <span className="block font-semibold">{d.fullName}</span>
                    <span className="block cb-small cb-muted break-all">{d.email}</span>
                  </span>
                  <span className="cb-chip shrink-0">{t(`role.${d.role}` as MessageKey)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

interface Notification {
  id: number;
  at: string | null;
  title: string;
  body: string;
  link: string | null;
}

interface CircularLite {
  id: string;
  subject: string;
  status: string;
  publishedAt: string | null;
  updatedAt: string | null;
}

export function Dashboard() {
  const { t, user } = useApp();
  const fmt = useFormatDate();
  const [alerts, setAlerts] = useState<Notification[] | null>(null);
  const [latest, setLatest] = useState<CircularLite[] | null>(null);
  const [pending, setPending] = useState<number | null>(null);
  const [mine, setMine] = useState<CircularLite[] | null>(null);

  useEffect(() => {
    if (!user) return;
    api<{ notifications: Notification[] }>("/api/cb/notifications").then((r) => setAlerts(r.notifications), () => setAlerts([]));
    api<{ circulars: CircularLite[] }>("/api/cb/circulars/public").then((r) => setLatest(r.circulars.slice(0, 5)), () => setLatest([]));
    if (user.role === "hod") api<{ circulars: CircularLite[] }>("/api/cb/circulars?queue=review").then((r) => setPending(r.circulars.length), () => setPending(0));
    if (user.role === "staff") api<{ circulars: CircularLite[] }>("/api/cb/circulars").then((r) => setMine(r.circulars.slice(0, 5)), () => setMine([]));
  }, [user]);

  if (!user) return null;
  const intro = t(`home.${user.role}` as MessageKey);
  const firstName = user.fullName.split(" ")[0];

  return (
    <div className="grid gap-6">
      <section>
        <h1 className="cb-h1">{t("home.hello", { name: firstName })}</h1>
        <p className="mt-1 max-w-prose cb-muted">{intro}</p>
      </section>

      {user.role === "hod" && pending !== null && (
        <Link href="/campusbridge/circulars?view=review" className="cb-sheet flex items-center justify-between gap-3 p-4" style={{ borderLeft: "6px solid var(--cb-pending)" }}>
          <span className="cb-h3">{t("home.pendingCount", { n: pending })}</span>
          <span className="cb-btn cb-btn-sm">{t("home.go")}</span>
        </Link>
      )}

      <section aria-labelledby="cb-alerts">
        <h2 id="cb-alerts" className="cb-h2 flex items-center gap-2">
          <Bell size={18} aria-hidden /> {t("home.alerts")}
        </h2>
        {alerts === null ? (
          <p className="mt-2">
            <Spinner label={t("common.loading")} />
          </p>
        ) : alerts.length === 0 ? (
          <p className="mt-2 cb-muted">{t("home.noAlerts")}</p>
        ) : (
          <ul className="cb-sheet cb-ledger mt-2">
            {alerts.slice(0, 6).map((a) => (
              <li key={a.id} className="flex flex-wrap items-start justify-between gap-2 p-4">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{a.title}</p>
                  <p className="cb-small cb-muted">{a.body}</p>
                  <p className="cb-small cb-muted">{fmt(a.at)}</p>
                </div>
                <SpeakButton text={`${a.title}. ${a.body}`} />
              </li>
            ))}
          </ul>
        )}
      </section>

      {mine && (
        <section aria-labelledby="cb-mine">
          <h2 id="cb-mine" className="cb-h2">
            {t("circ.mine")}
          </h2>
          <CircularList items={mine} empty={t("circ.listEmpty")} />
        </section>
      )}

      <section aria-labelledby="cb-latest">
        <h2 id="cb-latest" className="cb-h2">
          {t("home.latestCirculars")}
        </h2>
        {latest === null ? <Spinner label={t("common.loading")} /> : <CircularList items={latest} empty={t("circ.portalEmpty")} />}
      </section>
    </div>
  );
}

export function CircularList({ items, empty }: { items: CircularLite[]; empty: string }) {
  const fmt = useFormatDate();
  if (!items.length) return <p className="mt-2 cb-muted">{empty}</p>;
  return (
    <ul className="cb-sheet cb-ledger mt-2">
      {items.map((c) => (
        <li key={c.id}>
          <Link href={`/campusbridge/circulars/${c.id}`} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 hover:bg-[var(--cb-ink-soft)]">
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">{c.subject}</span>
              <span className="block cb-small cb-muted">{fmt(c.publishedAt ?? c.updatedAt)}</span>
            </span>
            <StatusStamp status={c.status} />
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function HomeScreen(props: { demo: DemoAccount[]; demoPassword: string | null }) {
  const { user } = useApp();
  return user ? <Dashboard /> : <LoginPanel {...props} />;
}
