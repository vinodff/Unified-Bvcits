import type { Metadata } from "next";
import { createClient, getSessionUser } from "@/backend/auth/server";
import { can, isUserRole } from "@/shared/auth/roles";
import { pageLanguage } from "@/backend/i18n/page";
import { userRoleName } from "@/backend/i18n/roles";
import { bridgeActor } from "@/backend/bridge/permissions";
import { CircularSummary } from "../circulars/summary";
import { ComposeForm } from "./compose-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Announcements | BVCITS",
  robots: { index: false, follow: false },
};

function formatDate(value: string, loc: string): string {
  return new Date(value).toLocaleString(loc, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default async function AnnouncementsPage() {
  const user = await getSessionUser();
  if (!user) return null;
  const { lang, t, loc } = await pageLanguage();

  const supabase = await createClient();

  // No role filter in this query — the RLS policies decide which rows exist for
  // this user. Authors additionally see their own unpublished drafts.
  const { data, error } = await supabase
    .from("announcements")
    .select("id, title, body, audience, department, published, pinned, publish_at, expires_at, author_id")
    .order("pinned", { ascending: false })
    .order("publish_at", { ascending: false })
    .limit(50);

  const canWrite = can(user.role, "announcements.write");
  const actor = bridgeActor(user);

  return (
    <div lang={lang} className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-navy">{t("Announcements", "ప్రకటనలు", "घोषणाएँ")}</h1>
        <p className="mt-1 text-sm text-ink-muted">
          {t("Notices visible to you as", "మీకు కనిపించే ప్రకటనలు ·", "आपको दिखने वाली सूचनाएँ ·")} <strong>{userRoleName(user.role, lang)}</strong>
        </p>
      </div>

      {actor && <CircularSummary actor={actor} lang={lang} publishedOnly />}
      {canWrite && <ComposeForm lang={lang} />}

      {error && (
        <p role="alert" className="rounded-md border border-red-100 bg-red-50 px-3 py-2 text-sm text-red-700">
          {t("Could not load announcements. Try again shortly.", "ప్రకటనలు లోడ్ కాలేదు. కాసేపటి తర్వాత ప్రయత్నించండి.", "घोषणाएँ लोड नहीं हो सकीं। थोड़ी देर बाद प्रयास करें।")}
        </p>
      )}

      {!error && (!data || data.length === 0) ? (
        <p className="rounded-xl border border-dashed border-surface-border bg-white p-8 text-center text-sm text-ink-muted">
          {t("No announcements yet.", "ఇంకా ప్రకటనలు లేవు.", "अभी कोई घोषणा नहीं है।")}
        </p>
      ) : (
        <ul className="space-y-4">
          {data?.map((a) => {
            const audience = Array.isArray(a.audience) ? a.audience.filter(isUserRole) : [];
            return (
              <li key={a.id} className="rounded-xl border border-surface-border bg-white p-5 shadow-card">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <h2 className="font-bold text-navy">{a.title}</h2>
                  <div className="flex flex-wrap gap-1.5">
                    {a.pinned && (
                      <span className="rounded-full bg-crimson-100 px-2 py-0.5 text-xs font-semibold text-crimson">
                        {t("Pinned", "పిన్ చేయబడింది", "पिन किया गया")}
                      </span>
                    )}
                    {!a.published && (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-700">
                        {t("Draft", "ముసాయిదా", "मसौदा")}
                      </span>
                    )}
                  </div>
                </div>

                <p className="mt-2 whitespace-pre-line text-sm text-ink">{a.body}</p>

                <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-muted">
                  <span>{formatDate(a.publish_at, loc)}</span>
                  <span aria-hidden>·</span>
                  <span>
                    {audience.length === 0
                      ? t("Everyone", "అందరూ", "सभी")
                      : audience.map((r) => userRoleName(r, lang)).join(", ")}
                  </span>
                  {a.department && (
                    <>
                      <span aria-hidden>·</span>
                      <span>{a.department}</span>
                    </>
                  )}
                  {a.expires_at && (
                    <>
                      <span aria-hidden>·</span>
                      <span>{t("Expires", "ముగింపు", "समाप्ति")} {formatDate(a.expires_at, loc)}</span>
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
