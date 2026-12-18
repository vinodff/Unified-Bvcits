import { HomeScreen } from "@/frontend/components/campusbridge/home";
import { DEMO_USERS, demoPassword } from "@/backend/campusbridge/seed";

/**
 * Demo accounts are FICTIONAL (example.com) and are listed on the sign-in screen so
 * judges and teammates can switch roles quickly. Set CB_DEMO_LOGINS=0 to hide them.
 */
export default function CampusBridgeHome() {
  const show = process.env.CB_DEMO_LOGINS !== "0";
  const demo = show ? DEMO_USERS.filter((u) => ["admin", "hod", "staff"].includes(u.role) || ["ananya.cse@example.com", "ravi.ece@example.com"].includes(u.email)).map((u) => ({ email: u.email, role: u.role, fullName: u.fullName })) : [];
  return <HomeScreen demo={demo} demoPassword={show ? demoPassword() : null} />;
}
