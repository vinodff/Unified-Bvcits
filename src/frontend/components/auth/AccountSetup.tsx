import Link from "next/link";
import { AuthShell } from "./AuthShell";

export function AccountSetup() {
  return (
    <AuthShell title="Campus accounts are offline"
      subtitle="This installation runs the CampusBridge demo. Campus sign-in needs a Supabase connection."
      footer="Use sample information in the demo.">
      <Link href="/dashboard" className="btn-primary w-full">Open agent dashboard</Link>
    </AuthShell>
  );
}
