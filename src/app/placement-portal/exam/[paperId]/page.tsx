import { redirect } from "next/navigation";
import { getSessionUser } from "@/backend/auth/server";
import { canAttemptExam } from "@/shared/placement/attempt-access";
import { ExamRunner } from "@/frontend/components/placement/ExamRunner";

export const dynamic = "force-dynamic";

export default async function PlacementExamPage({ params }: { params: Promise<{ paperId: string }> }) {
  const user = await getSessionUser();
  if (!user) redirect("/login?next=/placement-portal/exams");
  if (!canAttemptExam(user.role)) redirect("/dashboard?denied=1");

  const { paperId } = await params;

  return (
    <div>
      <ExamRunner paperId={paperId} />
    </div>
  );
}
