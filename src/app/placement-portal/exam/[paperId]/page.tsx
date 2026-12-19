import { redirect } from "next/navigation";
import { getSessionUser } from "@/backend/auth/server";
import { canAttemptExam } from "@/shared/placement/attempt-access";
import { ExamRunner } from "@/frontend/components/placement/ExamRunner";
import { authLink } from "@/shared/auth/return-path";

export const dynamic = "force-dynamic";

export default async function PlacementExamPage({ params }: { params: Promise<{ paperId: string }> }) {
  const { paperId } = await params;
  const user = await getSessionUser();
  if (!user) redirect(authLink("/login", `/placement-portal/exam/${paperId}`));
  if (!user.isActive || !canAttemptExam(user.role)) redirect("/dashboard?denied=1");

  return (
    <div>
      <ExamRunner paperId={paperId} />
    </div>
  );
}
