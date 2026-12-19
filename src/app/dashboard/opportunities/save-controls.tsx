"use client";

import { useState, useTransition } from "react";
import { Bookmark, BookmarkMinus, LoaderCircle } from "lucide-react";
import { removeSaved, setSavedStatus } from "./actions";
import { TRACKER_STATUSES, type TrackerStatus } from "@/shared/opportunities/tracker";
import { tri, type Lang } from "@/shared/bridge/shared";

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
  compact: boolean;
}

/**
 * Save / tracker controls for one opportunity card.
 *
 * Keep the application link available while a tracker update is pending.
 */
export function SaveControls({ opportunityId, savedStatus, lang, compact }: SaveControlsProps) {
  const headingId = "opportunity-" + opportunityId;
  const [isPending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);
  const t = (en: string, te: string, hi: string) => tri(lang, en, te, hi);
  const removeLabel = t("Remove from saved", "సేవ్ చేసిన వాటి నుంచి తీసివేయండి", "सहेजी गई सूची से हटाएँ");
  const saving = t("Saving…", "సేవ్ అవుతోంది…", "सहेजा जा रहा है…");
  const spinner = <LoaderCircle aria-hidden className="size-4 shrink-0 motion-safe:animate-spin" />;

  function submit(status: TrackerStatus | null) {
    const data = new FormData();
    data.set("opportunityId", opportunityId);
    if (status) data.set("status", status);
    setFailed(false);
    startTransition(async () => {
      try {
        const ok = status ? await setSavedStatus(data) : await removeSaved(data);
        if (!ok) setFailed(true);
      } catch {
        setFailed(true);
      }
    });
  }

  return (
    <>
      {!savedStatus ? (
        <button
          type="button"
          disabled={isPending}
          onClick={() => submit("saved")}
          aria-describedby={headingId}
          className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-stone-300 bg-white py-2 text-sm font-semibold text-ink transition-colors hover:border-gold-600 hover:bg-gold-50 disabled:opacity-70 ${compact ? "w-11 sm:w-auto sm:px-4" : "basis-1/3 px-3"}`}
        >
          {isPending ? spinner : <Bookmark aria-hidden className="size-4 shrink-0" />}
          <span className={compact ? "sr-only sm:not-sr-only" : undefined}>{isPending ? saving : t("Save", "సేవ్", "सहेजें")}</span>
        </button>
      ) : (
        <div className="flex max-w-full items-center gap-1.5">
          <label className="sr-only" htmlFor={`status-${opportunityId}`}>
            {t("Application status", "దరఖాస్తు స్థితి", "आवेदन की स्थिति")}
          </label>
          <select
            id={`status-${opportunityId}`}
            aria-describedby={headingId}
            value={savedStatus}
            disabled={isPending}
            onChange={(event) => submit(event.target.value as TrackerStatus)}
            className="min-h-11 rounded-xl border border-stone-300 bg-white px-2 text-sm font-semibold text-ink hover:border-gold-600 disabled:opacity-70"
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
            aria-label={removeLabel}
            aria-describedby={headingId}
            title={removeLabel}
            onClick={() => submit(null)}
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl border border-stone-300 bg-white text-stone-700 transition-colors hover:border-maroon-200 hover:bg-maroon-50 hover:text-maroon disabled:opacity-70"
          >
            {isPending ? spinner : <BookmarkMinus aria-hidden className="size-[18px]" />}
          </button>
          <span role="status" className="sr-only">{isPending ? saving : tri(lang, ...STATUS_NAMES[savedStatus])}</span>
        </div>
      )}
      {failed && (
        <p role="alert" className="order-last w-full text-sm text-maroon">
          {t("Couldn’t update your tracker. Please try again.", "మీ ట్రాకర్‌ను నవీకరించలేకపోయాం. మళ్లీ ప్రయత్నించండి.", "आपका ट्रैकर अपडेट नहीं हो सका। फिर से कोशिश करें।")}
        </p>
      )}
    </>
  );
}
