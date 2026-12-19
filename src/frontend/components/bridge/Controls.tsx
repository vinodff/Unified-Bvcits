"use client";

import { useRouter } from "next/navigation";
import { ChevronDown, Globe2 } from "lucide-react";
import { languages, tri, type Lang } from "@/shared/bridge/shared";

export function LanguagePicker({ lang, compact = false }: { lang: Lang; compact?: boolean }) {
  const router = useRouter();
  const label = tri(lang, "Language", "భాష", "भाषा");
  function choose(code: Lang) {
    if (code === lang) return;
    document.cookie = "campus_lang=" + code + "; Path=/; Max-Age=31536000; SameSite=Lax";
    router.refresh();
  }

  if (compact) {
    return <label className="portal-language">
      <Globe2 size={16} aria-hidden />
      <span aria-hidden>{lang.toUpperCase()}</span>
      <ChevronDown size={14} aria-hidden />
      <select aria-label={label} value={lang} onChange={event => {
        const choice = languages.find(code => code === event.target.value);
        if (choice) choose(choice);
      }}>
        {languages.map(code => <option key={code} value={code} lang={code}>
          {tri(code, "English", "తెలుగు", "हिन्दी")}
        </option>)}
      </select>
    </label>;
  }

  return <div role="group" aria-label={label} className="inline-flex rounded-lg border border-surface-border bg-white p-0.5">
    {languages.map(code => <button key={code} type="button" lang={code} aria-pressed={lang === code}
      className="min-h-9 rounded-md px-2.5 text-sm font-semibold hover:bg-amber-50 aria-pressed:bg-ink aria-pressed:text-white"
      onClick={() => choose(code)}>
      {tri(code, "English", "తెలుగు", "हिन्दी")}
    </button>)}
  </div>;
}
