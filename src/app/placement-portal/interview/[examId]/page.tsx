import { notFound, redirect } from "next/navigation";
import { getServiceClient, getSessionUser } from "@/backend/auth/server";
import { practiceIdPattern } from "@/backend/placement/practice";
import { rehearseMeeting } from "@/backend/placement/rehearse";
import { MockInterview } from "@/frontend/components/placement/MockInterview";
import { authLink } from "@/shared/auth/return-path";
import { canAttemptExam } from "@/shared/placement/attempt-access";

export const metadata = { title: "Mock interview | BVCITS Placement Portal" };

export default async function PlacementInterviewPage({ params }: { params: Promise<{ examId: string }> }) {
  const { examId } = await params;
  if (!practiceIdPattern.test(examId)) notFound();
  const user = await getSessionUser();
  if (!user) redirect(authLink("/login", `/placement-portal/interview/${examId}`));
  if (!user.isActive || !canAttemptExam(user.role)) redirect("/dashboard?denied=1");

  const { data: pack, error } = await getServiceClient().from("exam_definitions")
    .select("name,practice_paper_id,practice_interview_topics").eq("id", examId).eq("status", "published")
    .not("practice_paper_id", "is", null).maybeSingle();
  if (error) throw new Error("The mock interview could not be loaded.");
  if (!pack?.practice_paper_id) notFound();

  return <MockInterview examId={examId} company={pack.name} name={user.fullName ?? ""}
    paperId={pack.practice_paper_id} topics={pack.practice_interview_topics}
    canJoinRehearse={Boolean(rehearseMeeting(user))}
    aiFeedback={Boolean(process.env.OPENAI_API_KEY || process.env.GEMINI_API_KEY)} />;
}
