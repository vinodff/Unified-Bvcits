import type { Metadata } from "next";
import { createClient, getSessionUser } from "@/backend/auth/server";
import { CalendarClock, MapPin, User as UserIcon } from "@/frontend/components/ui/icons";
import { SectionCard, EmptyState } from "@/frontend/components/dashboard/ui";
import { pageLanguage, type Translate } from "@/backend/i18n/page";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Timetable | BVCITS",
  robots: { index: false, follow: false },
};

interface SlotRow {
  id: string;
  day_of_week: number;
  start_time: string;
  end_time: string;
  room: string | null;
  subjects: { code: string; name: string } | { code: string; name: string }[] | null;
  profiles: { full_name: string | null } | { full_name: string | null }[] | null;
}

function dayName(day: number, t: Translate): string {
  return [
    "",
    t("Monday", "సోమవారం", "सोमवार"),
    t("Tuesday", "మంగళవారం", "मंगलवार"),
    t("Wednesday", "బుధవారం", "बुधवार"),
    t("Thursday", "గురువారం", "गुरुवार"),
    t("Friday", "శుక్రవారం", "शुक्रवार"),
    t("Saturday", "శనివారం", "शनिवार"),
  ][day] ?? "";
}

function one<T>(value: T | T[] | null): T | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

function formatTime(value: string): string {
  const [h, m] = value.split(":").map(Number);
  const period = h >= 12 ? "PM" : "AM";
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, "0")} ${period}`;
}

export default async function TimetablePage() {
  const user = await getSessionUser();
  if (!user) return null;
  const { lang, t } = await pageLanguage();

  if (user.role !== "student") {
    return <EmptyState icon={<CalendarClock className="h-8 w-8" />} text={t("A personal timetable is shown for student accounts.", "వ్యక్తిగత టైమ్‌టేబుల్ విద్యార్థి ఖాతాలకు మాత్రమే చూపబడుతుంది.", "व्यक्तिगत समय सारणी केवल विद्यार्थी खातों के लिए दिखती है।")} />;
  }

  const supabase = await createClient();

  if (!user.department) {
    return (
      <EmptyState
        icon={<CalendarClock className="h-8 w-8" />}
        text={t("Add your department and section on your profile to see your class timetable.", "మీ తరగతి టైమ్‌టేబుల్ చూడటానికి ప్రొఫైల్‌లో మీ విభాగం, సెక్షన్ జోడించండి.", "अपनी कक्षा की समय सारणी देखने के लिए प्रोफ़ाइल में विभाग और सेक्शन जोड़ें।")}
      />
    );
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("study_year, section")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile?.study_year || !profile.section) {
    return (
      <EmptyState
        icon={<CalendarClock className="h-8 w-8" />}
        text={t("Add your year and section on your profile to see your class timetable.", "మీ తరగతి టైమ్‌టేబుల్ చూడటానికి ప్రొఫైల్‌లో మీ సంవత్సరం, సెక్షన్ జోడించండి.", "अपनी कक्षा की समय सारणी देखने के लिए प्रोफ़ाइल में वर्ष और सेक्शन जोड़ें।")}
      />
    );
  }

  const { data, error } = await supabase
    .from("timetable_slots")
    .select("id, day_of_week, start_time, end_time, room, subjects(code, name), profiles(full_name)")
    .eq("department", user.department)
    .eq("study_year", profile.study_year)
    .eq("section", profile.section)
    .order("day_of_week")
    .order("start_time");

  const rows = (data ?? []) as unknown as SlotRow[];
  const byDay = new Map<number, SlotRow[]>();
  for (const row of rows) {
    const list = byDay.get(row.day_of_week) ?? [];
    list.push(row);
    byDay.set(row.day_of_week, list);
  }

  return (
    <div lang={lang} className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-navy">{t("Timetable", "టైమ్‌టేబుల్", "समय सारणी")}</h1>
        <p className="mt-1 text-sm text-ink-muted">
          {user.department} · {t("Year", "సంవత్సరం", "वर्ष")} {profile.study_year} · {t("Section", "సెక్షన్", "सेक्शन")} {profile.section}
        </p>
      </div>

      {error && (
        <p role="alert" className="rounded-md border border-red-100 bg-red-50 px-3 py-2 text-sm text-red-700">
          {t("Could not load the timetable. Try again shortly.", "టైమ్‌టేబుల్ లోడ్ కాలేదు. కాసేపటి తర్వాత ప్రయత్నించండి.", "समय सारणी लोड नहीं हो सकी। थोड़ी देर बाद प्रयास करें।")}
        </p>
      )}

      {!error && rows.length === 0 ? (
        <EmptyState icon={<CalendarClock className="h-8 w-8" />} text={t("No timetable has been published for your class yet.", "మీ తరగతికి ఇంకా టైమ్‌టేబుల్ ప్రచురించలేదు.", "आपकी कक्षा की समय सारणी अभी प्रकाशित नहीं हुई है।")} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((day) => {
            const slots = byDay.get(day);
            if (!slots?.length) return null;
            return (
              <SectionCard key={day} title={dayName(day, t)} icon={<CalendarClock className="h-4 w-4" />}>
                <ul className="space-y-3">
                  {slots.map((slot) => {
                    const subject = one(slot.subjects);
                    const faculty = one(slot.profiles);
                    return (
                      <li key={slot.id} className="rounded-xl border border-surface-border bg-surface-subtle p-3">
                        <p className="text-xs font-semibold text-crimson">
                          {formatTime(slot.start_time)} – {formatTime(slot.end_time)}
                        </p>
                        <p className="mt-1 font-medium text-navy">
                          {subject ? `${subject.code} — ${subject.name}` : t("Subject removed", "సబ్జెక్ట్ తొలగించబడింది", "विषय हटाया गया")}
                        </p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-muted">
                          {faculty?.full_name && (
                            <span className="inline-flex items-center gap-1">
                              <UserIcon className="h-3.5 w-3.5" /> {faculty.full_name}
                            </span>
                          )}
                          {slot.room && (
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="h-3.5 w-3.5" /> {slot.room}
                            </span>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </SectionCard>
            );
          })}
        </div>
      )}
    </div>
  );
}
