import "server-only";
import { bridgeLang } from "@/backend/bridge/server";
import { locale, tri, type Lang } from "@/shared/bridge/shared";

export type Translate = (en: string, te: string, hi: string) => string;

/**
 * Language for a dashboard screen, from the same campus_lang cookie the
 * language switch sets. Every main screen reads it so no page stays English-only.
 */
export async function pageLanguage(): Promise<{ lang: Lang; t: Translate; loc: string }> {
  const lang = await bridgeLang();
  return { lang, t: (en, te, hi) => tri(lang, en, te, hi), loc: locale(lang) };
}
