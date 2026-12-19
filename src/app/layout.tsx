import type { Metadata } from "next";
// Bundle the portal fonts so a cold start works without access to Google Fonts.
import "@fontsource-variable/inter/index.css";
import "@fontsource-variable/manrope/index.css";
import "@fontsource-variable/fraunces/index.css";
import "./globals.css";
import AppChrome from "@/components/layout/AppChrome";
import SmoothScroll from "@/components/motion/SmoothScroll";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: {
    default: `${site.shortName} — ${site.name}`,
    template: `%s · ${site.shortName}`,
  },
  description:
    "BVC Institute of Technology & Science (BVCITS), Amalapuram — Autonomous, NAAC 'A' Grade, NBA accredited, affiliated to JNTUK.",
  metadataBase: new URL("https://bvcits.edu.in"),
  icons: { icon: "/assets/logos/cropped-logo.png" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-scroll-behavior="smooth">
      <body className="min-h-screen bg-white font-sans">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded focus:bg-gold focus:px-4 focus:py-2 focus:text-black"
        >
          Skip to content
        </a>
        <SmoothScroll />
        <AppChrome>{children}</AppChrome>
      </body>
    </html>
  );
}
