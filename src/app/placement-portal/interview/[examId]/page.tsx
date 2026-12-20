import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { getServiceClient, getSessionUser } from "@/backend/auth/server";
import { canUseHostedInterview, hostedInterviewInvite } from "@/backend/placement/hosted-interview";
import { practiceIdPattern } from "@/backend/placement/practice";
import { authLink } from "@/shared/auth/return-path";
import { canAttemptExam } from "@/shared/placement/attempt-access";

type InterviewPageProps = { params: Promise<{ examId: string }> };

const loadInterview = cache(async (examId: string) => {
  const { data, error } = await getServiceClient().from("exam_definitions")
    .select("name,practice_paper_id,practice_interview_topics").eq("id", examId).eq("status", "published")
    .not("practice_paper_id", "is", null).maybeSingle();
  if (error) throw new Error("The mock interview could not be loaded.");
  return data;
});

export async function generateMetadata({ params }: InterviewPageProps) {
  const { examId } = await params;
  const user = await getSessionUser();
  const pack = user?.isActive && canAttemptExam(user.role) && practiceIdPattern.test(examId) ? await loadInterview(examId) : null;
  return { title: { absolute: pack ? `${pack.name} mock interview` : "Mock interview" }, icons: { icon: [] } };
}

export default async function PlacementInterviewPage({ params }: InterviewPageProps) {
  const { examId } = await params;
  if (!practiceIdPattern.test(examId)) notFound();
  const user = await getSessionUser();
  if (!user) redirect(authLink("/login", `/placement-portal/interview/${examId}`));
  if (!user.isActive || !canAttemptExam(user.role)) redirect("/dashboard?denied=1");

  const pack = await loadInterview(examId);
  if (!pack?.practice_paper_id) notFound();

  const title = `${pack.name} mock interview`;
  if (!hostedInterviewInvite() || !canUseHostedInterview(user)) {
    return <section className="mx-auto max-w-xl space-y-4 px-5 py-12">
      <h1 className="text-2xl font-bold">{title}</h1>
      <p>This account does not currently have access to the interview service. Contact your placement team for access.</p>
      <a href="/placement-portal/exams" className="underline">Back to exams</a>
    </section>;
  }

  const query = new URLSearchParams({
    exam: examId, title,
    topics: `${pack.name} placement interview. Syllabus topics: ${pack.practice_interview_topics.join(", ")}`.slice(0, 1800),
  });
  return <iframe
    title={title}
    src={`/mock-interview-room/index.html?${query}`}
    className="block h-dvh w-full border-0 bg-[#121315]"
    allow="camera; microphone; fullscreen; display-capture; clipboard-write"
    allowFullScreen
    referrerPolicy="no-referrer"
  />;
}
