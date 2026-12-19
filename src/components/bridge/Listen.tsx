"use client";

import { useEffect, useRef, useState } from "react";
import { Volume2, Square } from "lucide-react";
import { tri, locale, type Lang } from "@/lib/bridge/shared";

export function Listen({ lang, text }: { lang: Lang; text: string }) {
  return <SpeechControl key={lang + text} lang={lang} text={text} />;
}

function SpeechControl({lang,text}: {lang: Lang; text: string}) {
  const [state, setState] = useState<"idle" | "playing" | "error">("idle");
  const current = useRef<SpeechSynthesisUtterance | null>(null);
  useEffect(() => () => {
    if (current.current) {
      current.current = null;
      window.speechSynthesis?.cancel();
    }
  }, [lang, text]);
  function speak() {
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) return setState("error");
    window.speechSynthesis.cancel();
    if (state === "playing") {
      current.current = null;
      return setState("idle");
    }
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = locale(lang);
    const voice = window.speechSynthesis.getVoices().find(v => v.lang.toLowerCase() === utterance.lang.toLowerCase());
    if (voice) utterance.voice = voice;
    utterance.rate = 0.95;
    current.current = utterance;
    const done = (error: boolean) => {
      if (current.current !== utterance) return;
      current.current = null;
      setState(error ? "error" : "idle");
    };
    utterance.onend = () => done(false);
    utterance.onerror = e => done(!["canceled", "interrupted"].includes(e.error));
    setState("playing");
    window.speechSynthesis.speak(utterance);
  }
  const playing = state === "playing";
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button type="button" disabled={!text.trim()} onClick={speak}
        className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-surface-border bg-white px-3 text-sm font-semibold text-ink hover:border-gold">
        {playing ? <Square size={15} /> : <Volume2 size={17} />}
        {playing ? tri(lang, "Stop", "ఆపండి", "रोकें") : tri(lang, "Listen", "వినండి", "सुनें")}
      </button>
      {state === "error" && <span role="status" className="text-sm text-amber-900">
        {tri(lang,"Voice unavailable. Check your device language settings.","మీ పరికరంలో భాష సెట్టింగ్‌లు చూడండి.","अपने डिवाइस की भाषा सेटिंग जाँचें।")}
      </span>}
    </span>
  );
}
