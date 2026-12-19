// Official links remain usable from Telegram even when the portal runs on localhost.
export const infrastructurePdf = "https://bvcits.edu.in/wp-content/uploads/2025/11/Infrastructure-Data.pdf";
export const officialCollegeSources: Record<string, string> = {
  "/campus-records#college": "https://bvcits.edu.in/contact-us/",
  "/campus-records#fees": "https://bvcits.edu.in/admissions/",
  "/campus-records#transport": infrastructurePdf + "#page=2",
  "/campus-records#departments": "https://bvcits.edu.in/",
  "/campus-records#placements": "https://bvcits.edu.in/",
  "/admissions": "https://bvcits.edu.in/admissions/",
};

export function portalPublicOrigin(raw: string | undefined): string | undefined {
  if (!raw || !URL.canParse(raw)) return;
  const url = new URL(raw);
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  // Require a public HTTPS hostname. Development and LAN addresses cannot serve a phone on Telegram.
  if (url.protocol === "https:" && !url.username && !url.password &&
      /\.[a-z]{2,}$/i.test(host) && !/\.(?:local|localhost|internal|test|invalid|example|lan|home)$/i.test(host)) {
    return url.origin;
  }
}
