import { redirect } from "next/navigation";

/** Ask CampusBridge is the campus chat assistant; this address opens it on the dashboard. */
export default function AskPage() {
  redirect("/dashboard?assistant=1");
}
