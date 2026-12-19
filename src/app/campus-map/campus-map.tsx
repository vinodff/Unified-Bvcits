"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { tri, type Lang } from "@/shared/bridge/shared";

export default function CampusMap({ lang }: { lang: Lang }) {
  const t = (en: string, te: string, hi: string) => tri(lang, en, te, hi);
  const root = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");

  useEffect(() => {
    const node = root.current!;
    const controller = new AbortController();
    const { signal } = controller;
    // Load the model only when someone visits the map. The scene owns its DOM
    // and disposes the renderer, GPS watch and listeners on route changes.
    import("@/frontend/campus-map/navigation").then(({ mountCampusMap }) => {
      if (signal.aborted) return;
      mountCampusMap(node, signal, () => {
        if (window.history.length > 1) router.back();
        else router.replace("/");
      }, lang);
      setStatus("ready");
    }).catch(() => {
      if (signal.aborted) return;
      controller.abort();
      setStatus("failed");
    });
    return () => controller.abort();
  }, [router, lang]);

  return (
    <>
      <div id="campus-scene" ref={root} lang={lang} data-lenis-prevent="" />
      {status !== "ready" && (
        <div role="status" className="fixed inset-0 z-10 flex flex-col items-center justify-center gap-4 bg-brand-ivory px-5 text-center font-display font-bold text-ink">
          <img src="/assets/logos/cropped-logo.png" alt="" width="56" height="56" />
          {status === "loading" ? t("Loading the BVCITS campus…", "BVCITS క్యాంపస్ లోడ్ అవుతోంది…", "BVCITS कैंपस लोड हो रहा है…") : (
            <>
              <p>{t("The map couldn’t load. Check your connection and try again.", "మ్యాప్ లోడ్ కాలేదు. కనెక్షన్‌ను తనిఖీ చేసి మళ్లీ ప్రయత్నించండి.", "नक्शा लोड नहीं हुआ। कनेक्शन जाँचें और फिर प्रयास करें।")}</p>
              <button className="btn btn-primary" onClick={() => location.reload()}>{t("Reload map", "మ్యాప్‌ను మళ్లీ లోడ్ చేయండి", "नक्शा फिर लोड करें")}</button>
              <a href="/">{t("Back to BVCITS", "BVCITS కు తిరిగి వెళ్ళండి", "BVCITS पर वापस जाएँ")}</a>
            </>
          )}
        </div>
      )}
    </>
  );
}
