"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { FileText, Home, LoaderCircle, LogOut, MessageCircleQuestion, RotateCcw, ScrollText, Shield, Stamp, Target, User, Volume2, Square } from "lucide-react";
import { UI_LANGS, type MessageKey } from "@/shared/campusbridge/i18n";
import type { FormattedCircular } from "@/shared/campusbridge/circulars/format";
import { api, useApp, useSpeech } from "./core";

// --- small pieces -------------------------------------------------------------------

export function SpeakButton({ text, className = "" }: { text: string; className?: string }) {
  const { t } = useApp();
  const { speak, stop, speaking } = useSpeech();
  return (
    <button
      type="button"
      className={`cb-btn cb-btn-quiet cb-btn-sm ${className}`}
      onClick={() => (speaking ? stop() : speak(text))}
      aria-pressed={speaking}
    >
      {speaking ? <Square size={16} aria-hidden /> : <Volume2 size={16} aria-hidden />}
      {speaking ? t("common.stopListening") : t("common.listen")}
    </button>
  );
}

export function StatusStamp({ status, large = false }: { status: string; large?: boolean }) {
  const { t } = useApp();
  return (
    <span className={`cb-stamp ${large ? "cb-stamp-lg" : "cb-small"}`} data-status={status}>
      {t(`circ.status.${status}` as MessageKey)}
    </span>
  );
}

export function Spinner({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center gap-2" role="status">
      <LoaderCircle size={18} className="cb-spin" aria-hidden />
      {label}
    </span>
  );
}

export function useFormatDate() {
  const { lang } = useApp();
  const locale = lang === "te" ? "te-IN" : lang === "hi" ? "hi-IN" : "en-IN";
  return (iso: string | null, withTime = true) => {
    if (!iso) return "";
    const d = new Date(iso.length === 10 ? `${iso}T00:00:00+05:30` : iso);
    return new Intl.DateTimeFormat(locale, {
      timeZone: "Asia/Kolkata",
      day: "numeric",
      month: "short",
      year: "numeric",
      ...(withTime ? { hour: "numeric", minute: "2-digit" } : {}),
    }).format(d);
  };
}

// --- the printed circular -------------------------------------------------------------

export function CircularDocument({ formatted, status }: { formatted: FormattedCircular; status: string }) {
  const { t } = useApp();
  return (
    <article className="cb-sheet cb-circular p-5 sm:p-8" aria-label={formatted.subject}>
      <header className="border-b-2 border-double pb-3 text-center" style={{ borderColor: "var(--cb-ink)" }}>
        <p className="text-base font-bold sm:text-lg">{formatted.letterhead.name}</p>
        <p className="cb-small">{formatted.letterhead.address}</p>
        <p className="cb-small cb-muted">{formatted.letterhead.affiliation}</p>
      </header>
      <div className="mt-3 flex flex-wrap justify-between gap-2 cb-small">
        <span>
          {t("circ.ref")}: {formatted.refNo.startsWith("(") ? t("circ.unassigned") : formatted.refNo}
        </span>
        <span>
          {t("circ.dateLabel")}: {formatted.date}
        </span>
      </div>
      <p className="mt-5 text-center text-lg font-bold tracking-widest underline underline-offset-4">CIRCULAR</p>
      <div className="float-right ml-3 mt-4">
        <StatusStamp status={status} large />
      </div>
      <p className="mt-5 font-bold">
        {t("circ.sub")}: {formatted.subject}
      </p>
      <div className="mt-4 space-y-3">
        {formatted.paragraphs.map((p, i) => (
          <p key={i} className="sm:text-justify" style={{ textIndent: "2rem" }}>
            {p}
          </p>
        ))}
      </div>
      <p className="clear-both mt-8 text-right font-bold">{formatted.signatory}</p>
      <div className="mt-6 cb-small">
        <p>
          {t("circ.to")}: {formatted.to}
        </p>
        <p>
          {t("circ.copyTo")}: {formatted.copyTo.join(", ")}
        </p>
      </div>
    </article>
  );
}

// --- shell ------------------------------------------------------------------------------

interface NavItem {
  href: string;
  label: MessageKey;
  icon: ReactNode;
}

function navFor(role: string | undefined): NavItem[] {
  const home = { href: "/campusbridge", label: "nav.home" as const, icon: <Home size={20} aria-hidden /> };
  const circ = { href: "/campusbridge/circulars", label: "nav.circulars" as const, icon: <FileText size={20} aria-hidden /> };
  const ask = { href: "/campusbridge/assistant", label: "nav.assistant" as const, icon: <MessageCircleQuestion size={20} aria-hidden /> };
  const opp = { href: "/campusbridge/opportunities", label: "nav.opportunities" as const, icon: <Target size={20} aria-hidden /> };
  switch (role) {
    case "student":
      return [home, opp, { href: "/campusbridge/resume", label: "nav.resume", icon: <ScrollText size={20} aria-hidden /> }, circ, ask];
    case "staff":
      return [home, circ, opp, ask, { href: "/campusbridge/profile", label: "nav.profile", icon: <User size={20} aria-hidden /> }];
    case "hod":
      return [home, { href: "/campusbridge/circulars?view=review", label: "nav.review", icon: <Stamp size={20} aria-hidden /> }, circ, opp, ask];
    case "admin":
      return [home, circ, opp, { href: "/campusbridge/admin", label: "nav.admin", icon: <Shield size={20} aria-hidden /> }, ask];
    default:
      return [home, circ, ask];
  }
}

export function Shell({ children }: { children: ReactNode }) {
  const { t, lang, setLang, user, setSession, setTourOpen } = useApp();
  const pathname = usePathname();
  const router = useRouter();
  const items = navFor(user?.role);

  async function signOut() {
    try {
      await api("/api/cb/auth/logout", { body: {} });
    } catch {
      /* already signed out */
    }
    setSession(null, []);
    router.push("/campusbridge");
    router.refresh();
  }

  return (
    <>
      <header className="sticky top-0 z-30 border-b bg-white" style={{ borderColor: "var(--cb-rule)" }}>
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-2 gap-y-2 px-4 py-2">
          <Link href="/campusbridge" className="mr-auto flex items-baseline gap-2 py-1">
            <span className="text-base font-extrabold tracking-tight sm:text-lg">{t("app.name")}</span>
            <span className="hidden cb-small cb-muted sm:inline">BVCITS</span>
          </Link>
          <div role="group" aria-label={t("lang.label")} className="flex overflow-hidden rounded-md border" style={{ borderColor: "var(--cb-ink)" }}>
            {UI_LANGS.map((l) => (
              <button
                key={l}
                type="button"
                lang={l === "en" ? "en" : l === "te" ? "te" : "hi"}
                onClick={() => setLang(l)}
                aria-pressed={lang === l}
                className="min-h-[40px] min-w-[40px] px-1.5 text-sm font-semibold"
                style={lang === l ? { background: "var(--cb-ink)", color: "#fff" } : { background: "#fff", color: "var(--cb-ink)" }}
              >
                {t(`lang.${l}` as MessageKey)}
              </button>
            ))}
          </div>
          <button type="button" className="cb-btn cb-btn-quiet cb-btn-sm" onClick={() => setTourOpen(true)} title={t("common.replayTour")}>
            <RotateCcw size={16} aria-hidden />
            <span className="sr-only sm:not-sr-only">{t("common.replayTour")}</span>
          </button>
          {user && (
            <button type="button" className="cb-btn cb-btn-quiet cb-btn-sm" onClick={signOut} title={t("common.signOut")}>
              <LogOut size={16} aria-hidden />
              <span className="sr-only sm:not-sr-only">{t("common.signOut")}</span>
            </button>
          )}
        </div>
        <nav aria-label={t("nav.main")} className="cb-tabbar md:mx-auto md:max-w-5xl md:px-2">
          <ul className="grid md:flex md:gap-1" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
            {items.map((item) => {
              const base = item.href.split("?")[0];
              const active = base === "/campusbridge" ? pathname === base : pathname?.startsWith(base);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className="flex flex-col items-center justify-center gap-0.5 px-1 text-[0.75rem] md:flex-row md:gap-2 md:px-3 md:text-sm"
                    style={{ color: active ? "var(--cb-ink)" : "var(--cb-muted)" }}
                  >
                    {item.icon}
                    <span className="truncate">{t(item.label)}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </header>
      <main id="main" className="mx-auto max-w-5xl px-4 pb-28 pt-5 md:pb-12">
        {user && (
          <p className="mb-3 cb-small cb-muted">
            {t("common.signedInAs", { name: user.fullName, role: t(`role.${user.role}` as MessageKey) })}
          </p>
        )}
        {children}
      </main>
      <Onboarding />
    </>
  );
}

// --- onboarding (≤ 5 steps, replayable) ---------------------------------------------------

const STEPS: { title: MessageKey; body: MessageKey }[] = [
  { title: "tour.s1.title", body: "tour.s1.body" },
  { title: "tour.s2.title", body: "tour.s2.body" },
  { title: "tour.s3.title", body: "tour.s3.body" },
  { title: "tour.s4.title", body: "tour.s4.body" },
  { title: "tour.s5.title", body: "tour.s5.body" },
];

export function Onboarding() {
  const { t, tourOpen, setTourOpen, lang, setLang } = useApp();
  const [step, setStep] = useState(0);
  const dialogRef = useRef<HTMLDivElement>(null);
  const previousFocus = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!tourOpen) return;
    setStep(0);
    previousFocus.current = document.activeElement as HTMLElement | null;
    const timer = setTimeout(() => dialogRef.current?.querySelector<HTMLElement>("h2")?.focus(), 0);
    return () => {
      clearTimeout(timer);
      previousFocus.current?.focus?.();
    };
  }, [tourOpen]);

  useEffect(() => {
    if (!tourOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setTourOpen(false);
      if (e.key === "Tab" && dialogRef.current) {
        const f = dialogRef.current.querySelectorAll<HTMLElement>("button, [href], [tabindex]:not([tabindex='-1'])");
        if (!f.length) return;
        const first = f[0];
        const last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [tourOpen, setTourOpen]);

  if (!tourOpen) return null;
  const s = STEPS[step];
  const last = step === STEPS.length - 1;

  return (
    <div className="cb-dialog-backdrop" data-lenis-prevent>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="cb-tour-title"
        aria-describedby="cb-tour-body"
        className="cb-sheet w-full max-w-md p-5 sm:rounded-md"
        style={{ borderRadius: "10px 10px 0 0" }}
      >
        <p className="cb-small cb-muted">{t("tour.title")}</p>
        <p className="sr-only">{t("tour.progress", { i: step + 1, n: STEPS.length })}</p>
        <div className="mt-2 flex gap-1" aria-hidden>
          {STEPS.map((_, i) => (
            <span key={i} className="h-1.5 flex-1 rounded-full" style={{ background: i <= step ? "var(--cb-ink)" : "var(--cb-rule)" }} />
          ))}
        </div>
        <h2 id="cb-tour-title" tabIndex={-1} className="cb-h2 mt-4">
          {t(s.title)}
        </h2>
        <p id="cb-tour-body" className="mt-2">
          {t(s.body)}
        </p>
        {step === 0 && (
          <div role="group" aria-label={t("lang.label")} className="mt-4 grid grid-cols-3 gap-2">
            {UI_LANGS.map((l) => (
              <button key={l} type="button" onClick={() => setLang(l)} aria-pressed={lang === l} className={`cb-btn ${lang === l ? "" : "cb-btn-quiet"}`}>
                {t(`lang.${l}` as MessageKey)}
              </button>
            ))}
          </div>
        )}
        {step === STEPS.length - 1 && <SpeakButton text={`${t(s.title)}. ${t(s.body)}`} className="mt-3" />}
        <div className="mt-6 flex items-center justify-between gap-2">
          <button type="button" className="cb-btn cb-btn-quiet cb-btn-sm" onClick={() => setTourOpen(false)}>
            {t("common.skipTour")}
          </button>
          <div className="flex gap-2">
            {step > 0 && (
              <button type="button" className="cb-btn cb-btn-quiet" onClick={() => setStep(step - 1)}>
                {t("common.back")}
              </button>
            )}
            <button type="button" className="cb-btn" onClick={() => (last ? setTourOpen(false) : setStep(step + 1))}>
              {last ? t("common.finish") : t("common.next")}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
