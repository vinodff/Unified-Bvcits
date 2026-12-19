import type { UserRole } from "./roles";

/**
 * Demo credentials for the login page.
 *
 * These are real accounts with real privileges — the demo administrator can
 * manage every user and open the Marketing Studio. Keep NEXT_PUBLIC_DEMO_LOGINS
 * off on deployments holding real data. A development server can link to a
 * separate loopback demo without enabling demo sign-in on its own backend.
 *
 * Accounts are created by `npm run seed:demo`, which is the source of truth for
 * the email addresses and the password.
 */
export const DEMO_PASSWORD = "BvcitsDemo#2026";

export interface DemoAccount {
  role: UserRole | "hod";
  email: string;
  label: string;
  unlocks: string;
}

export const DEMO_ACCOUNTS: readonly DemoAccount[] = [
  {
    role: "student",
    email: "demo.student@example.com",
    label: "Student",
    unlocks: "Circulars, opportunity matches, résumé feedback and alerts",
  },
  {
    role: "parent",
    email: "demo.parent@example.com",
    label: "Parent",
    unlocks: "Announcements for parents",
  },
  {
    role: "faculty",
    email: "demo.faculty@example.com",
    label: "Faculty / Staff",
    unlocks: "Request circulars and track approval",
  },
  {
    role: "hod",
    email: "demo.hod@example.com",
    label: "HOD",
    unlocks: "Edit, approve or return department circulars",
  },
  {
    role: "admin",
    email: "demo.admin@example.com",
    label: "Administrator",
    unlocks: "Schedule publication, manage roles, feeds and audit log",
  },
];

/**
 * Whether to show the demo panel.
 *
 * Compared against the literal string so any value other than "1" — including
 * "0", "false" or an empty variable — leaves it off. Defaulting to hidden
 * matters more than convenience here.
 */
export function demoLoginsEnabled(): boolean {
  return process.env.NEXT_PUBLIC_DEMO_LOGINS === "1";
}

/** Resolve on the server so credentials stay out of normal production pages. */
export function getLoginDemo(role?: string | string[]) {
  if (demoLoginsEnabled()) {
    const selected = DEMO_ACCOUNTS.find((account) => account.role === role);
    return { accounts: DEMO_ACCOUNTS, password: DEMO_PASSWORD, selected, localLoginUrl: null };
  }

  const port = Number(process.env.LOCAL_DEMO_PORT);
  if (process.env.NODE_ENV !== "development" || !Number.isInteger(port) || port < 1 || port > 65535) {
    return null;
  }
  return {
    accounts: DEMO_ACCOUNTS,
    password: DEMO_PASSWORD,
    selected: undefined,
    localLoginUrl: `http://localhost:${port}/login`,
  };
}

export type LoginDemo = NonNullable<ReturnType<typeof getLoginDemo>>;
