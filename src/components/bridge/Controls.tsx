"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { RotateCcw, X } from "lucide-react";
import { bridgeCards } from "@/lib/bridge/cards";
import { languages, tri, type Lang, type BridgeRole } from "@/lib/bridge/shared";
import { Listen } from "./Listen";

export function LanguagePicker({lang}: {lang: Lang}) {
  const router = useRouter();
  return <div role="group" aria-label={tri(lang,"Language","భాష","भाषा")} className="inline-flex rounded-lg border border-surface-border bg-white p-0.5">
    {languages.map(code => <button key={code} type="button" lang={code} aria-pressed={lang === code}
      className="min-h-9 rounded-md px-2.5 text-sm font-semibold hover:bg-amber-50 aria-pressed:bg-ink aria-pressed:text-white"
      onClick={() => {
        document.cookie = "campus_lang=" + code + "; Path=/; Max-Age=31536000; SameSite=Lax";
        router.refresh();
      }}>
      {tri(code, "English", "తెలుగు", "हिन्दी")}
    </button>)}
  </div>;
}

const tours = {
  student: ["circulars", "matches", "alerts", "feedback", "ask"],
  staff: ["circulars/request", "circulars/history", "circulars", "ask"],
  hod: ["circulars/review", "circulars/history", "circulars", "ask"],
  admin: ["access", "circulars/schedule", "channels", "audit", "ask"],
};

export function Tour({lang,role,userId}: {lang: Lang; role: BridgeRole; userId: string}) {
  const t = (en:string, te:string, hi:string) => tri(lang,en,te,hi);
  const key = "campus-tour-v1-" + userId + "-" + role;
  const [index,setIndex] = useState<number | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const cards = bridgeCards(role,lang);
  const steps = tours[role];
  const current = index === null ? null : cards.find(card => card.page === steps[index]);
  useEffect(() => {
    try {
      if (!localStorage.getItem(key)) {
        setIndex(0);
        localStorage.setItem(key, "seen");
      }
    } catch { /* Replay still works when browser storage is disabled. */ }
  }, [key]);
  function finish() {
    setIndex(null);
    trigger.current?.focus();
  }
  return <>
    <button ref={trigger} type="button" aria-expanded={index !== null} onClick={() => {
      setIndex(0);
      requestAnimationFrame(() => close.current?.focus());
    }} className="inline-flex items-center gap-1.5 rounded-md border border-surface-border px-3 py-2 text-sm font-semibold hover:border-gold">
      <RotateCcw size={15} aria-hidden />{t("Replay tour","పరిచయం మళ్లీ చూడండి","फिर से देखें")}
    </button>
    {current && index !== null && <aside aria-label="CampusBridge" onKeyDown={e => {if(e.key === "Escape") finish();}}
      className="fixed inset-x-3 bottom-3 z-50 mx-auto max-h-[75dvh] max-w-lg overflow-auto rounded-2xl border border-amber-300 bg-white p-5 shadow-xl sm:inset-x-auto sm:right-6 sm:bottom-6">
      <div className="flex items-center justify-between">
        <span className="text-sm font-semibold text-amber-900">CampusBridge · {index+1} / {steps.length}</span>
        <button type="button" ref={close} onClick={finish} className="flex items-center gap-1 p-2 text-sm font-semibold">
          {t("Close","మూసివేయి","बंद करें")} <X size={16} aria-hidden />
        </button>
      </div>
      <div aria-live="polite">
        <Link href={current.href} onClick={finish} className="text-lg font-bold underline decoration-gold underline-offset-4">{current.title}</Link>
        <p className="mt-1 text-sm text-ink-soft">{current.description}</p>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <Listen key={index} lang={lang} text={current.title + ". " + current.description} />
        {index > 0 && <button type="button" className="px-2 py-2 text-sm font-semibold" onClick={() => setIndex(index-1)}>{t("Back","వెనుకకు","पीछे")}</button>}
        <button type="button" className="ml-auto rounded-lg bg-gold px-4 py-2 text-sm font-bold" onClick={() => index+1 === steps.length ? finish() : setIndex(index+1)}>
          {index+1 === steps.length ? t("Done","పూర్తి","समाप्त") : t("Next","తదుపరి","आगे")}
        </button>
      </div>
    </aside>}
  </>;
}
