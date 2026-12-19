"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { LanguagePicker } from "@/frontend/components/bridge/Controls";
import { tri, type Lang } from "@/shared/bridge/shared";

export function PortalTour({ lang, userId }: { lang: Lang; userId: string }) {
  const route = usePathname();
  const storageKey = "bvcits.portal-tour.v1." + userId;
  const visited = useRef(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const [step, setStep] = useState(0);
  const t = (en: string, te: string, hi: string) => tri(lang, en, te, hi);
  const title = t("Portal tour", "పోర్టల్ పరిచయం", "पोर्टल परिचय");
  const steps = [
    t("Choose your language", "మీ భాషను ఎంచుకోండి", "अपनी भाषा चुनें"),
    t("Find your tools", "మీ సాధనాలను చూడండి", "अपने टूल ढूँढें"),
    t("Ask the campus assistant", "క్యాంపస్ సహాయకుడిని అడగండి", "कैंपस सहायक से पूछें"),
  ];

  useEffect(() => {
    if (route !== "/dashboard" || visited.current) return;
    visited.current = true;
    if (new URLSearchParams(window.location.search).has("assistant")) return;
    try {
      if (localStorage.getItem(storageKey)) return;
    } catch { /* The tour can still run without browser storage. */ }
    dialog.current?.showModal();
  }, [route, storageKey]);

  function finish() {
    try { localStorage.setItem(storageKey, "done"); } catch { /* Storage is optional. */ }
    dialog.current?.close();
    setStep(0);
  }

  return <>
    {route === "/dashboard/profile" && <div className="mx-auto max-w-6xl px-4 pb-8">
      <button className="btn btn-outline" type="button" onClick={() => { setStep(0); dialog.current?.showModal(); }}>
        {t("Replay tour", "పరిచయాన్ని మళ్లీ చూడండి", "परिचय फिर से देखें")}
      </button>
    </div>}
    <dialog ref={dialog} aria-label={title} className="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl border border-surface-border bg-white p-5 text-ink shadow-card backdrop:bg-black/40"
      onCancel={event => { event.preventDefault(); finish(); }}>
      <div role="status" aria-live="polite" className="space-y-2">
        <p className="text-sm text-ink-muted">{t("Step", "దశ", "चरण")} {step + 1}/{steps.length}</p>
        <h2 className="text-xl font-bold">{steps[step]}</h2>
      </div>
      <div className="mt-4 space-y-3">
        {step === 0 && <LanguagePicker lang={lang} />}
        {step === 1 && <p>{t("Use the dashboard menu to find circulars and the tools for your role.",
          "సర్క్యులర్లు, మీ పాత్రకు సంబంధించిన సాధనాల కోసం డాష్‌బోర్డ్ మెనూను ఉపయోగించండి.",
          "परिपत्र और अपनी भूमिका के टूल ढूँढने के लिए डैशबोर्ड मेनू खोलें।")}</p>}
        {step === 2 && <>
          <p>{t("Ask about campus services, published circulars or directions to a building.",
            "క్యాంపస్ సేవలు, ప్రచురించిన సర్క్యులర్లు లేదా భవనానికి దారి గురించి అడగండి.",
            "कैंपस सेवाओं, प्रकाशित परिपत्रों या किसी भवन का रास्ता पूछें।")}</p>
          <Link href="/dashboard?assistant=1" className="inline-block underline" onClick={finish}>
            {t("Open assistant", "సహాయకుడిని తెరవండి", "सहायक खोलें")}
          </Link>
        </>}
      </div>
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <button type="button" className="btn btn-outline" onClick={finish}>{t("Skip", "దాటవేయండి", "छोड़ें")}</button>
        {step > 0 && <button type="button" className="btn btn-outline" onClick={() => setStep(step - 1)}>{t("Back", "వెనక్కి", "पीछे")}</button>}
        <button type="button" className="btn btn-primary" onClick={() => step === steps.length - 1 ? finish() : setStep(step + 1)}>
          {step === steps.length - 1 ? t("Done", "పూర్తి", "पूरा हुआ") : t("Next", "తదుపరి", "आगे")}
        </button>
      </div>
    </dialog>
  </>;
}
