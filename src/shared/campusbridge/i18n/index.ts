import { en, type MessageKey } from "./en";
import { hi } from "./hi";
import { te } from "./te";

export const UI_LANGS = ["en", "te", "hi"] as const;
export type UiLang = (typeof UI_LANGS)[number];
export type { MessageKey };

export const DICTIONARIES: Record<UiLang, Record<MessageKey, string>> = { en, te, hi };

/** BCP-47 tags for the lang attribute and speech synthesis. */
export const SPEECH_LANG: Record<UiLang, string> = { en: "en-IN", te: "te-IN", hi: "hi-IN" };

export const LANG_COOKIE = "cb_lang";

export function isUiLang(v: unknown): v is UiLang {
  return typeof v === "string" && (UI_LANGS as readonly string[]).includes(v);
}

export function translate(lang: UiLang, key: MessageKey, vars?: Record<string, string | number>): string {
  const template = DICTIONARIES[lang][key] ?? DICTIONARIES.en[key] ?? key;
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (m, name: string) => (name in vars ? String(vars[name]) : m));
}

/** Locale for dates/numbers — Telugu and Hindi date formats for the Indian calendar. */
export const DATE_LOCALE: Record<UiLang, string> = { en: "en-IN", te: "te-IN", hi: "hi-IN" };
