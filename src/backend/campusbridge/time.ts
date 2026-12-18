// Calendar-day arithmetic in campus time (Asia/Kolkata). "3 days before the
// deadline" means three calendar days in Amalapuram, not 72 hours in UTC.

export function todayIst(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export function addDaysIso(dateIso: string, days: number): string {
  const d = new Date(`${dateIso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function daysUntilIso(deadline: string | null | undefined, todayIso: string): number | null {
  if (!deadline) return null;
  const a = Date.parse(`${todayIso}T00:00:00Z`);
  const b = Date.parse(`${deadline}T00:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b)) return null;
  return Math.round((b - a) / 86_400_000);
}
