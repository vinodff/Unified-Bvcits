import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getSessionUser, getServiceClient } from "@/backend/auth/server";
import { can, USER_ROLES } from "@/shared/auth/roles";
import { UserRow, type DirectoryUser } from "./user-row";
import { pageLanguage } from "@/backend/i18n/page";
import { userRoleName } from "@/backend/i18n/roles";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Users | BVCITS",
  robots: { index: false, follow: false },
};

export default async function UsersPage() {
  const actor = await getSessionUser();
  if (!actor) return null;
  if (!can(actor.role, "users.manage")) notFound();
  const { lang, t } = await pageLanguage();

  const { data, error } = await getServiceClient()
    .from("user_directory")
    .select("*")
    .limit(500);

  const users = (data ?? []) as DirectoryUser[];
  const counts = USER_ROLES.map((role) => ({
    role,
    count: users.filter((u) => u.role === role && u.is_active).length,
  })).filter((c) => c.count > 0);

  return (
    <div lang={lang} className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-navy">{t("Users", "వినియోగదారులు", "उपयोगकर्ता")}</h1>
        <p className="mt-1 text-sm text-ink-muted">
          {t("Everyone signs up as a student. Grant faculty, management and regulatory roles here.", "అందరూ విద్యార్థిగా నమోదవుతారు. అధ్యాపక, యాజమాన్య, నియంత్రణ పాత్రలను ఇక్కడ ఇవ్వండి.", "सभी विद्यार्थी के रूप में पंजीकरण करते हैं। शिक्षक, प्रबंधन और नियामक भूमिकाएँ यहाँ दें।")}
        </p>
      </div>

      {counts.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {counts.map(({ role, count }) => (
            <span
              key={role}
              className="rounded-full border border-surface-border bg-white px-3 py-1 text-xs font-medium text-ink-muted"
            >
              {userRoleName(role, lang)}: <strong className="text-navy">{count}</strong>
            </span>
          ))}
        </div>
      )}

      {error && (
        <p role="alert" className="rounded-md border border-red-100 bg-red-50 px-3 py-2 text-sm text-red-700">
          {t("Could not load users. Try again shortly.", "వినియోగదారులు లోడ్ కాలేదు. కాసేపటి తర్వాత ప్రయత్నించండి.", "उपयोगकर्ता लोड नहीं हुए। थोड़ी देर बाद प्रयास करें।")}
        </p>
      )}

      {users.length === 0 && !error ? (
        <p className="rounded-xl border border-dashed border-surface-border bg-white p-8 text-center text-sm text-ink-muted">
          {t("No accounts yet.", "ఇంకా ఖాతాలు లేవు.", "अभी कोई खाता नहीं।")}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-surface-border bg-white shadow-card">
          <table className="w-full min-w-[48rem] text-left text-sm">
            <thead className="border-b border-surface-border bg-surface-subtle text-xs uppercase tracking-wide text-ink-muted">
              <tr>
                <th scope="col" className="px-4 py-3">{t("User", "వినియోగదారు", "उपयोगकर्ता")}</th>
                <th scope="col" className="px-4 py-3">{t("Department / Org", "విభాగం / సంస్థ", "विभाग / संस्था")}</th>
                <th scope="col" className="px-4 py-3">{t("Role", "పాత్ర", "भूमिका")}</th>
                <th scope="col" className="px-4 py-3">{t("Account", "ఖాతా", "खाता")}</th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <UserRow key={user.id} user={user} isSelf={user.id === actor.id} lang={lang} />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
