import "server-only";
import type { SessionUser } from "@/backend/auth/server";

const rehearseOrigin = "https://rehearse-student-interviews.vercel.app";
const invitePattern = /^[a-z]{3}-[a-z]{4}-[a-z]{3}\/[A-Za-z0-9_-]{32}$/;

/** Resolve the private meeting invitation only for an approved signed-in account. */
export function rehearseMeeting(user: Pick<SessionUser, "email" | "isActive" | "role">): string | null {
  const invite = process.env.REHEARSE_INVITE?.trim();
  if (!invite || !invitePattern.test(invite) || !user.isActive) return null;

  if (user.role !== "admin") {
    if (user.role !== "student") return null;
    const approved = process.env.REHEARSE_STUDENT_EMAILS?.split(",").map((email) => email.trim().toLowerCase()) ?? [];
    if (!approved.includes(user.email.trim().toLowerCase())) return null;
  }

  return `${rehearseOrigin}/#/meet/${invite}`;
}
