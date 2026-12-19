"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";
import { tri, type Lang } from "@/shared/bridge/shared";

export function RefreshButton({ lang }: { lang: Lang }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const t = (en: string, te: string, hi: string) => tri(lang, en, te, hi);
  async function refresh() {
    setPending(true);
    setMessage(t("Checking public feeds and links. This can take several minutes.",
      "ఫీడ్‌లు, లింకులు తనిఖీ చేస్తున్నాం. కొన్ని నిమిషాలు పట్టవచ్చు.",
      "फ़ीड और लिंक की जाँच हो रही है। इसमें कुछ मिनट लग सकते हैं।"));
    try {
      const response = await fetch("/api/bridge/feeds", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: "{}",
      });
      if (response.status === 429) {
        setMessage(t("Retry in one minute.", "ఒక నిమిషం తర్వాత ప్రయత్నించండి.", "एक मिनट बाद फिर प्रयास करें।"));
        return;
      }
      if (!response.ok) throw new Error("Refresh unavailable");
      const { status } = await response.json();
      setMessage(status === "busy" ? t("A refresh is in progress.", "నవీకరణ జరుగుతోంది.", "अपडेट जारी है।")
        : status === "partial" ? t("Partial refresh. Check the run below.", "పాక్షిక నవీకరణ. క్రింది వివరాలు చూడండి.", "आंशिक अपडेट। नीचे विवरण देखें।")
          : t("Public feeds refreshed.", "ఫీడ్‌లు నవీకరించబడ్డాయి.", "फ़ीड अपडेट हो गईं।"));
    } catch {
      setMessage(t("Refresh failed. Check the latest run and retry.", "నవీకరణ విఫలమైంది. తాజా వివరాలు చూసి మళ్లీ ప్రయత్నించండి.", "अपडेट विफल हुआ। पिछली जाँच देखें और फिर कोशिश करें।"));
    } finally {
      setPending(false);
      router.refresh();
    }
  }
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button type="button" disabled={pending} onClick={refresh} className="btn-primary disabled:opacity-60">
        <RefreshCw size={16} aria-hidden className={pending ? "motion-safe:animate-spin" : ""} />
        {t("Refresh public feeds", "ఫీడ్‌లు నవీకరించండి", "सार्वजनिक फ़ीड अपडेट करें")}
      </button>
      <span role="status" className="text-sm">{message}</span>
    </div>
  );
}
