import { expect, it } from "vitest";
import { USER_ROLES } from "@/shared/auth/roles";
import { canAttemptExam } from "./attempt-access";

it("limits practice attempts to students, faculty and administrators", () => {
  expect(USER_ROLES.filter(canAttemptExam).sort()).toEqual(["admin", "faculty", "student"]);
});
