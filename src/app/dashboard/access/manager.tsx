"use client";

import { useState, type FormEvent } from "react";
import { DEPARTMENT_OPTIONS } from "@/shared/auth/roles";
import { type Lang, tri, roleLabel } from "@/shared/bridge/shared";

type Assignment = { role: "student" | "faculty"; assignment: "staff" | "hod" | null; department: string | null };
type Option = { id: string; full_name: string | null; role: string };

export function AccessManager({ users, lang }: { users: Option[]; lang: Lang }) {
  const t = (en: string, te: string, hi: string) => tri(lang, en, te, hi);
  const [id, setId] = useState("");
  const [access, setAccess] = useState<Assignment | null>(null);
  const [department, setDepartment] = useState("");
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");

  async function request(id: string, body?: Assignment) {
    setFeedback("");
    setError("");
    setPending(true);
    try {
      const response = body
        ? await fetch("/api/bridge/access", {
          method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, ...body }),
        })
        : await fetch("/api/bridge/access?id=" + encodeURIComponent(id), { cache: "no-store" });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error || t("Could not load access.", "అనుమతులు అందుబాటులో లేవు.", "अनुमतियाँ उपलब्ध नहीं हैं।"));
        return;
      }
      setAccess(result);
      setDepartment(result.department ?? "");
      if (body) setFeedback(t("Campus access updated.", "అనుమతులు మార్చాం.", "अनुमतियाँ बदल दी गई हैं।"));
    } catch {
      setError(t("Check your connection and try again.", "కనెక్షన్ తనిఖీ చేసి మళ్ళీ ప్రయత్నించండి.", "कनेक्शन जाँचकर फिर प्रयास करें।"));
    } finally {
      setPending(false);
    }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!access || pending) return;
    const role = new FormData(event.currentTarget).get("assignment");
    const assignment = department && access.role === "faculty" ? role === "hod" ? "hod" : "staff" : null;
    void request(id, { role: access.role, department: department || null, assignment });
  }

  const field = "mt-1 block w-full rounded-lg border border-surface-border bg-white px-3 py-3 text-base font-normal";
  return (
    <form onSubmit={save} className="space-y-5 rounded-xl border border-surface-border bg-white p-5 shadow-card">
      <label className="block text-sm font-semibold">
        {t("Active account", "సక్రియ ఖాతా", "सक्रिय खाता")}
        <select required value={id} className={field} disabled={pending} onChange={event => {
          const value = event.target.value;
          setId(value);
          setAccess(null);
          setError("");
          setFeedback("");
          if (value) void request(value);
        }}>
          <option value="">{t("Choose an account", "ఖాతా ఎంచుకోండి", "खाता चुनें")}</option>
          {users.map(user => <option key={user.id} value={user.id}>
            {user.full_name || "—"} · {user.role === "student" ? roleLabel("student", lang) : t("Faculty", "అధ్యాపకులు", "संकाय")} · {user.id.slice(-8)}
          </option>)}
        </select>
      </label>
      {access && <>
        <p className="text-sm text-ink-muted">
          {t("Current access", "ప్రస్తుత అనుమతి", "वर्तमान अनुमति")} · {access.department
            ? access.department + " · " + roleLabel(access.assignment ?? "student", lang)
            : t("Unassigned", "కేటాయించలేదు", "आवंटित नहीं")}
        </p>
        <label className="block text-sm font-semibold">
          {t("Verified department", "ధృవీకరించిన విభాగం", "सत्यापित विभाग")}
          <select className={field} disabled={pending} value={department} onChange={event => {
            setDepartment(event.target.value);
            setFeedback("");
          }}>
            <option value="">{t("No department access", "విభాగ అనుమతి లేదు", "विभाग की अनुमति नहीं")}</option>
            {DEPARTMENT_OPTIONS.map(d => <option key={d} value={d}>{d}</option>)}
          </select>
        </label>
        {access.role === "faculty" && department && <label className="block text-sm font-semibold">
          {t("Circular workflow role", "సర్క్యులర్ బాధ్యత", "परिपत्र की भूमिका")}
          <select name="assignment" key={department} className={field} disabled={pending}
            defaultValue={department === access.department ? access.assignment ?? "staff" : "staff"}
            onChange={() => setFeedback("")}>
            <option value="staff">{roleLabel("staff", lang)}</option>
            <option value="hod">{roleLabel("hod", lang)}</option>
          </select>
        </label>}
        <button disabled={pending} className="rounded-lg bg-gold px-5 py-3 text-sm font-semibold text-navy disabled:opacity-50">
          {t("Save access", "అనుమతులు సేవ్ చేయండి", "अनुमति सहेजें")}
        </button>
      </>}
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <p role="status" className="text-sm font-medium text-emerald-800">{pending ? t("Please wait…", "వేచి ఉండండి…", "कृपया प्रतीक्षा करें…") : feedback}</p>
    </form>
  );
}
