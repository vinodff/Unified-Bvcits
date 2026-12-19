import type { Metadata } from "next";
import { getSessionUser } from "@/backend/auth/server";
import { EmptyState } from "@/frontend/components/dashboard/ui";
import { FileText } from "@/frontend/components/ui/icons";
import { ResumeOptimizer } from "./optimizer";
import { pageLanguage } from "@/backend/i18n/page";
import { createClient } from "@/backend/auth/server";
import { resumeFeedback } from "@/backend/bridge/matches-feedback";
import { sanitizeSections } from "@/shared/resume/types";
import { FeedbackForm } from "../feedback/FeedbackForm";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Resume Optimizer | BVCITS",
  robots: { index: false, follow: false },
};

export default async function ResumePage() {
  const user = await getSessionUser();
  if (!user) return null;
  const { lang, t } = await pageLanguage();

  if (user.role !== "student") {
    return <EmptyState icon={<FileText className="h-8 w-8" />} text={t("The resume optimizer is available for student accounts.", "రెజ్యూమే మెరుగుపరిచే సాధనం విద్యార్థి ఖాతాలకు మాత్రమే.", "रिज़्यूमे सुधारक केवल विद्यार्थी खातों के लिए उपलब्ध है।")} />;
  }

  // The optimizer is a one-shot flow — paste, run, read — so it is not prefilled.
  // The quick score below (R2: score out of 100 and three improvements) reads the
  // latest saved résumé, and can also score pasted text without saving it.
  const saved = await (await createClient()).from("resumes").select("sections")
    .eq("student_id", user.id).order("updated_at", { ascending: false }).limit(1).maybeSingle();
  const report = saved.data?.sections ? resumeFeedback(sanitizeSections(saved.data.sections), lang) : null;
  return (
    <div className="space-y-10">
      <ResumeOptimizer lang={lang} />
      <section id="feedback" aria-labelledby="feedback-heading" className="scroll-mt-6 space-y-3">
        <h2 id="feedback-heading" className="text-xl font-bold text-navy">
          {t("Quick score and three improvements", "త్వరిత స్కోరు, మూడు సూచనలు", "त्वरित स्कोर और तीन सुधार")}
        </h2>
        <FeedbackForm lang={lang} saved={report} />
      </section>
    </div>
  );
}
