"use client";

import { useEffect, useRef, useState } from "react";
import { Volume2, Square } from "lucide-react";
import { tri, locale, type Lang } from "@/shared/bridge/shared";
import { SPEECH_LANG } from "@/shared/campus-agent/language";
import { chunkForSpeech } from "@/shared/speech-limits";

export function Listen({ lang, text, hosted = false }: { lang: Lang; text: string; hosted?: boolean }) {
  return <SpeechControl key={lang + text} lang={lang} text={text} hosted={hosted} />;
}

function SpeechControl({lang, text, hosted}: {lang: Lang; text: string; hosted: boolean}) {
  const [state, setState] = useState<"idle" | "playing" | "error">("idle");
  const current = useRef<AbortController | null>(null);
  useEffect(() => () => current.current?.abort(), []);

  async function speak() {
    if (current.current) {
      current.current.abort();
      current.current = null;
      return setState("idle");
    }

    const controller = new AbortController();
    current.current = controller;
    setState("playing");
    try {
      const synth = window.speechSynthesis;
      const voices = synth?.getVoices() ?? [];
      const voice = voices.find(v => v.lang.toLowerCase() === locale(lang).toLowerCase())
        ?? voices.find(v => v.lang.toLowerCase().split("-")[0] === lang);
      const spoken = voice && await new Promise<boolean>(resolve => {
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = locale(lang);
        utterance.voice = voice;
        utterance.rate = 0.95;
        const timeout = window.setTimeout(() => { finish(false); synth.cancel(); }, 30_000);
        const stop = () => { finish(false); synth.cancel(); };
        function finish(ok: boolean) {
          window.clearTimeout(timeout);
          controller.signal.removeEventListener("abort", stop);
          resolve(ok);
        }
        utterance.onend = () => finish(true);
        utterance.onerror = () => finish(false);
        controller.signal.addEventListener("abort", stop, { once: true });
        synth.speak(utterance);
      });
      if (!spoken && !controller.signal.aborted) {
        // Only content the domain has cleared for distribution can use remote speech.
        if (!hosted) throw new Error("No matching device voice");
        const voiceLang = SPEECH_LANG[lang];
        for (const chunk of chunkForSpeech(text, voiceLang)) {
          if (controller.signal.aborted) break;
          await playChunk(chunk, voiceLang, controller.signal);
        }
      }
      if (current.current === controller) setState("idle");
    } catch {
      if (current.current === controller) setState("error");
    } finally {
      if (current.current === controller) current.current = null;
    }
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

function playChunk(text: string, lang: string, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const audio = new Audio("/api/speech/telugu?" + new URLSearchParams({ text, lang }));
    const stop = () => finish();
    const timeout = window.setTimeout(() => finish(new Error("Audio timed out")), 25_000);
    function finish(error?: unknown) {
      window.clearTimeout(timeout);
      signal.removeEventListener("abort", stop);
      audio.onended = null;
      audio.onerror = null;
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
      if (error) reject(error);
      else resolve();
    }
    audio.onended = () => finish();
    audio.onerror = () => finish(new Error("Audio unavailable"));
    signal.addEventListener("abort", stop, { once: true });
    void audio.play().catch(finish);
  });
}
