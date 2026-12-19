import type { UserRole } from "@/lib/auth/roles";

/** Starting a practice exam is separate from managing or reviewing papers. */
export function canAttemptExam(role: UserRole): boolean {
  return role === "student" || role === "faculty" || role === "admin";
}
