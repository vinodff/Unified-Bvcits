import type { Lang } from "@/shared/bridge/shared";

export const DEFAULT_CHAT_LANGUAGE = "en";
export type VoiceLang = `${Lang}-IN`;
export const SPEECH_LANG = { en: "en-IN", te: "te-IN", hi: "hi-IN" } as const satisfies Record<Lang, VoiceLang>;
export const DEFAULT_VOICE_LANGUAGE = SPEECH_LANG[DEFAULT_CHAT_LANGUAGE];

export function assistantLanguage(value: unknown): Lang {
  return value === "te" || value === "hi" ? value : DEFAULT_CHAT_LANGUAGE;
}

export function assistantCookieLanguage(cookies: string): Lang {
  return assistantLanguage(cookies.match(/(?:^|;\s*)campus_lang=([^;]*)/)?.[1]);
}
