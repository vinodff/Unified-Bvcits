"use client";

// CampusBridge client core: language + session context, API client, toasts,
// and text-to-speech. Every visible string goes through t().

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { LANG_COOKIE, SPEECH_LANG, translate, type MessageKey, type UiLang } from "@/shared/campusbridge/i18n";

export interface ClientUser {
  id: string;
  email: string;
  fullName: string;
  role: "student" | "staff" | "hod" | "admin";
  department: string | null;
  studyYear: number | null;
}

interface AppState {
  lang: UiLang;
  setLang: (l: UiLang) => void;
  t: (key: MessageKey, vars?: Record<string, string | number>) => string;
  user: ClientUser | null;
  permissions: string[];
  setSession: (user: ClientUser | null, permissions: string[]) => void;
  can: (permission: string) => boolean;
  toast: (message: string, tone?: "ok" | "error") => void;
  tourOpen: boolean;
  setTourOpen: (open: boolean) => void;
}

const Ctx = createContext<AppState | null>(null);

export function useApp(): AppState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useApp outside CampusBridgeProvider");
  return v;
}

const TOUR_KEY = "cb_tour_done_v1";

export function CampusBridgeProvider({
  initialLang,
  initialUser,
  initialPermissions,
  children,
}: {
  initialLang: UiLang;
  initialUser: ClientUser | null;
  initialPermissions: string[];
  children: ReactNode;
}) {
  const [lang, setLangState] = useState<UiLang>(initialLang);
  const [user, setUser] = useState<ClientUser | null>(initialUser);
  const [permissions, setPermissions] = useState<string[]>(initialPermissions);
  const [toastMsg, setToastMsg] = useState<{ text: string; tone: "ok" | "error"; id: number } | null>(null);
  const [tourOpen, setTourOpen] = useState(false);

  const setLang = useCallback((l: UiLang) => {
    setLangState(l);
    document.cookie = `${LANG_COOKIE}=${l}; Path=/; Max-Age=31536000; SameSite=Lax`;
  }, []);

  useEffect(() => {
    document.documentElement.lang = SPEECH_LANG[lang];
  }, [lang]);

  // First visit → open the onboarding tour once.
  useEffect(() => {
    try {
      if (!localStorage.getItem(TOUR_KEY)) setTourOpen(true);
    } catch {
      /* storage blocked: skip the automatic tour */
    }
  }, []);

  const closeTour = useCallback((open: boolean) => {
    setTourOpen(open);
    if (!open) {
      try {
        localStorage.setItem(TOUR_KEY, "1");
      } catch {
        /* ignore */
      }
    }
  }, []);

  const t = useCallback((key: MessageKey, vars?: Record<string, string | number>) => translate(lang, key, vars), [lang]);
  const setSession = useCallback((u: ClientUser | null, p: string[]) => {
    setUser(u);
    setPermissions(p);
  }, []);
  const can = useCallback((p: string) => permissions.includes(p), [permissions]);
  const toast = useCallback((text: string, tone: "ok" | "error" = "ok") => setToastMsg({ text, tone, id: Date.now() }), []);

  useEffect(() => {
    if (!toastMsg) return;
    const timer = setTimeout(() => setToastMsg(null), 6000);
    return () => clearTimeout(timer);
  }, [toastMsg]);

  const value = useMemo<AppState>(
    () => ({ lang, setLang, t, user, permissions, setSession, can, toast, tourOpen, setTourOpen: closeTour }),
    [lang, setLang, t, user, permissions, setSession, can, toast, tourOpen, closeTour],
  );

  return (
    <Ctx.Provider value={value}>
      <div className="cb-root" data-lang={lang} lang={SPEECH_LANG[lang]}>
        {children}
        <div aria-live="polite" role="status" className="pointer-events-none fixed inset-x-0 bottom-20 z-50 flex justify-center px-4 md:bottom-6">
          {toastMsg && (
            <p
              key={toastMsg.id}
              className="pointer-events-auto max-w-md rounded-md border px-4 py-3 text-sm font-semibold shadow-lg"
              style={{
                background: toastMsg.tone === "error" ? "#fdecea" : "#e7f4f0",
                borderColor: toastMsg.tone === "error" ? "var(--cb-alert)" : "var(--cb-seal)",
                color: toastMsg.tone === "error" ? "var(--cb-alert)" : "var(--cb-seal)",
              }}
            >
              {toastMsg.text}
            </p>
          )}
        </div>
      </div>
    </Ctx.Provider>
  );
}

// --- API -------------------------------------------------------------------------

export class ApiFailure extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public extra: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

export async function api<T = Record<string, unknown>>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method: init.method ?? (init.body !== undefined ? "POST" : "GET"),
      headers: init.body !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      credentials: "same-origin",
    });
  } catch {
    throw new ApiFailure(0, "network", "network");
  }
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) throw new ApiFailure(res.status, String(json.error ?? "error"), String(json.message ?? ""), json);
  return json as T;
}

/** A user-facing, translated message for any API failure. */
export function errorText(t: AppState["t"], err: unknown): string {
  if (!(err instanceof ApiFailure)) return t("err.network");
  switch (err.status) {
    case 0:
      return t("err.network");
    case 400: {
      const issues = (err.extra.issues as { path: string }[] | undefined)?.map((i) => i.path).filter(Boolean);
      if (err.code === "invalid_credentials") return t("err.badLogin");
      return t("err.validation", { fields: issues?.length ? issues.join(", ") : err.message });
    }
    case 401:
      return err.code === "invalid_credentials" ? t("err.badLogin") : t("err.unauthorized");
    case 403:
      return t("err.forbidden");
    case 404:
      return t("err.notFound");
    case 409:
      return t("err.conflict");
    case 429:
      return t("err.rateLimited", { s: Number(err.extra.retryAfterSeconds ?? 60) });
    default:
      return t("err.server", { id: String(err.extra.requestId ?? "-") });
  }
}

// --- speech ------------------------------------------------------------------------

/**
 * Speaks text in the chosen language. Uses the browser's own voice when it has one
 * for te-IN / hi-IN; many Windows and Android browsers don't, so it then plays
 * server-generated audio from /api/cb/tts instead.
 */
export function useSpeech() {
  const { lang } = useApp();
  const [speaking, setSpeaking] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const stop = useCallback(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
    audioRef.current?.pause();
    setSpeaking(false);
  }, []);

  const speak = useCallback(
    (text: string, as: UiLang = lang) => {
      stop();
      const tag = SPEECH_LANG[as];
      const synth = typeof window !== "undefined" && "speechSynthesis" in window ? window.speechSynthesis : null;
      const voice = synth?.getVoices().find((v) => v.lang.replace("_", "-").toLowerCase().startsWith(tag.toLowerCase().slice(0, 2)));
      if (synth && voice) {
        const u = new SpeechSynthesisUtterance(text);
        u.lang = tag;
        u.voice = voice;
        u.rate = 0.95;
        u.onend = () => setSpeaking(false);
        u.onerror = () => setSpeaking(false);
        setSpeaking(true);
        synth.speak(u);
        return;
      }
      const audio = new Audio(`/api/cb/tts?lang=${as}&text=${encodeURIComponent(text.slice(0, 600))}`);
      audioRef.current = audio;
      audio.onended = () => setSpeaking(false);
      audio.onerror = () => setSpeaking(false);
      setSpeaking(true);
      audio.play().catch(() => setSpeaking(false));
    },
    [lang, stop],
  );

  useEffect(() => stop, [stop]);
  return { speak, stop, speaking };
}
