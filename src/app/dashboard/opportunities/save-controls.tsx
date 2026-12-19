"use client";

import { useTransition } from "react";
import { removeSaved, setSavedStatus } from "./actions";
import { TRACKER_STATUSES, type TrackerStatus } from "@/lib/opportunities/tracker";
import { tri, type Lang } from "@/lib/bridge/shared";

const STATUS_NAMES: Record<TrackerStatus, [string, string, string]> = {
  saved: ["Saved", "సేవ్ చేశారు", "सहेजा गया"],
  applied: ["Applied", "దరఖాస్తు చేశారు", "आवेदन किया"],
  shortlisted: ["Shortlisted", "షార్ట్‌లిస్ట్ అయ్యారు", "शॉर्टलिस्ट"],
  rejected: ["Not selected", "ఎంపిక కాలేదు", "चयन नहीं हुआ"],
  accepted: ["Offer received", "ఆఫర్ వచ్చింది", "ऑफ़र मिला"],
};

interface SaveControlsProps {
  opportunityId: string;
  savedStatus: TrackerStatus | null;
  lang: Lang;
}

/**
 * Save / tracker controls for one opportunity card.
 *
 * A client component only because it needs the pending state — the mutations
 * themselves are server actions, so nothing about the write path is trusted to
 * the browser. `useTransition` keeps the row interactive while the action runs
 * instead of blocking the whole page on a router refresh.
 */
export function SaveControls({ opportunityId, savedStatus, lang }: SaveControlsProps) {
  const [isPending, startTransition] = useTransition();
  const t = (en: string, te: string, hi: string) => tri(lang, en, te, hi);

  function submit(action: (data: FormData) => Promise<void>, status?: TrackerStatus) {
    const data = new FormData();
    data.set("opportunityId", opportunityId);
    if (status) data.set("status", status);
    startTransition(() => {
      void action(data);
    });
  }

  if (!savedStatus) {
    return (
      <button
        type="button"
        disabled={isPending}
        onClick={() => submit(setSavedStatus, "saved")}
        className="rounded-md border border-surface-border px-3 py-1.5 text-xs font-semibold text-ink-muted transition hover:border-crimson hover:text-crimson disabled:opacity-50"
      >
        {isPending ? t("Saving…", "సేవ్ అవుతోంది…", "सहेजा जा रहा है…") : t("Save", "సేవ్", "सहेजें")}
      </button>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <label className="sr-only" htmlFor={`status-${opportunityId}`}>
        {t("Application status", "దరఖాస్తు స్థితి", "आवेदन की स्थिति")}
      </label>
      <select
        id={`status-${opportunityId}`}
        value={savedStatus}
        disabled={isPending}
        onChange={(event) => submit(setSavedStatus, event.target.value as TrackerStatus)}
        className="rounded-md border border-surface-border bg-white px-2 py-1.5 text-xs font-semibold text-navy disabled:opacity-50"
      >
        {TRACKER_STATUSES.map((status) => (
          <option key={status} value={status}>
            {tri(lang, ...STATUS_NAMES[status])}
          </option>
        ))}
      </select>
      <button
        type="button"
        disabled={isPending}
        onClick={() => submit(removeSaved)}
        className="text-xs font-medium text-ink-muted underline transition hover:text-crimson disabled:opacity-50"
      >
        {t("Remove", "తొలగించు", "हटाएँ")}
      </button>
    </div>
  );
}
