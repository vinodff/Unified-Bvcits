import type { Metadata } from "next";
import Link from "next/link";
import { AuthShell } from "@/frontend/components/auth/AuthShell";
import { safeNext, authLink } from "@/shared/auth/return-path";
import { InviteForm } from "./invite-form";

export const metadata: Metadata = {
  title: "Accept placement invitation",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function PlacementInvitePage({ searchParams }: {
  searchParams: Promise<{ next?: string }>;
}) {
  const requested = safeNext((await searchParams).next);
  const next = requested.startsWith("/placement-portal/") ? requested : "/placement-portal/exams";

  return (
    <AuthShell backLabel="BVCITS" title="Accept your placement invitation"
      subtitle="Activate access to your BVCITS practice exams and interviews."
      footer={<Link className="font-semibold text-amber-900 hover:underline" href={authLink("/login", next)}>
        Already set up your account? Sign in
      </Link>}>
      <InviteForm next={next} />
    </AuthShell>
  );
}
