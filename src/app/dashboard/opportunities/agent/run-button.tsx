"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, RefreshCw } from "@/frontend/components/ui/icons";
import { tri, type Lang } from "@/shared/bridge/shared";

interface RunResult {
  discovery?: { verified: number } | null;
  warning?: string;
  rechecked?: number;
  retired?: number;
  reused?: boolean;
  error?: string;
}

/**
 * Triggers the agent by hand.
 *
 * Sends `force=1` because the point of pressing the button is to run *now* —
 * the per-day uniqueness that stops a cron retry from sweeping twice would
 * otherwise silently return this morning's run and look like nothing happened.
 */
export function RunNowButton({ lang }: { lang: Lang }) {
  const t = (en: string, te: string, hi: string) => tri(lang, en, te, hi);
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<RunResult | null>(null);

  const running = busy || pending;

  async function handleRun() {
    setBusy(true);
    setResult(null);
    try {
      const response = await fetch("/api/opportunities/agent/run?force=1", { method: "POST" });
      const json = (await response.json().catch(() => ({}))) as RunResult;
      setResult(response.ok ? json : { error: json.error ?? json.warning ?? `HTTP ${response.status}` });
      startTransition(() => router.refresh());
    } catch (error) {
      setResult({ error: error instanceof Error ? error.message : t("Request failed", "అభ్యర్థన విఫలమైంది", "अनुरोध विफल") });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="text-right">
      <button
        type="button"
        onClick={() => void handleRun()}
        disabled={running}
        className="btn-primary inline-flex items-center gap-2 disabled:opacity-60"
      >
        {running ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            {t("Searching and checking links…", "శోధిస్తూ లింక్‌లు తనిఖీ చేస్తోంది…", "खोज और लिंक जाँच जारी…")}
          </>
        ) : (
          <>
            <RefreshCw className="h-4 w-4" />
            {t("Run now", "ఇప్పుడే నడపండి", "अभी चलाएँ")}
          </>
        )}
      </button>

      {result && (
        <p
          role="status"
          className={`mt-2 max-w-xs text-xs ${result.error ? "text-red-700" : "text-ink-muted"}`}
        >
          {result.error ?? (result.reused
            ? t("A run is already in progress.", "ఇప్పటికే ఒక రన్ జరుగుతోంది.", "एक रन पहले से चल रहा है।")
            : t(`${result.discovery?.verified ?? 0} verified · ${result.rechecked ?? 0} rechecked · ${result.retired ?? 0} retired.`,
              `${result.discovery?.verified ?? 0} ధృవీకరించినవి · ${result.rechecked ?? 0} మళ్ళీ తనిఖీ · ${result.retired ?? 0} తొలగించినవి.`,
              `${result.discovery?.verified ?? 0} सत्यापित · ${result.rechecked ?? 0} दोबारा जाँचे · ${result.retired ?? 0} हटाए।`))}
          {result.warning && <span className="block text-amber-800">{result.warning}</span>}
        </p>
      )}
    </div>
  );
}
