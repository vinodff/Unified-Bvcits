import { redirect } from "next/navigation";
import { requireBridgePage, bridgeLang } from "@/backend/bridge/server";
import { tri } from "@/shared/bridge/shared";
import { FeedbackForm } from "./FeedbackForm";

/**
 * Students score their own résumé inside the Résumé Optimizer (/dashboard/resume#feedback).
 * This page remains for administrators to demonstrate the scoring on pasted text.
 */
export default async function FeedbackPage() {
  const actor = await requireBridgePage(["student", "admin"]);
  if (actor.role === "student") redirect("/dashboard/resume#feedback");
  const lang = await bridgeLang();
  const t = (en: string, te: string, hi: string) => tri(lang, en, te, hi);
  return (
    <div lang={lang} className="max-w-5xl space-y-5">
      <header>
        <h1 className="text-2xl font-bold">{t("Résumé feedback", "రెజ్యూమే సలహాలు", "रिज़्यूमे सुझाव")}</h1>
        <p className="mt-1 text-ink-soft">{t(
          "Get a score and three editing suggestions. Pasted text stays in this browser.",
          "స్కోరు, మూడు సవరణ సూచనలు పొందండి. అతికించిన వచనం ఈ బ్రౌజర్‌లోనే ఉంటుంది.",
          "एक स्कोर और सुधार के तीन सुझाव पाएँ। चिपकाया गया पाठ इसी ब्राउज़र में रहता है।")}</p>
      </header>
      <FeedbackForm lang={lang} saved={null} />
    </div>
  );
}
