// Single source of truth for site-wide constants and navigation.
// Grounded in docs/SITEMAP.md + docs/NAVIGATION.md (live bvcits.edu.in).

export const site = {
  // Exact branding as used on the live site / crest.
  name: "BVC Institute of Technology & Science",
  shortName: "BVCITS",
  tagline: "Autonomous · NAAC 'A' Grade · Amalapuram",
  location: "Amalapuram, Andhra Pradesh",
  counsellingCode: "BVTS",
  phone: "+91 99854 22678",
  phoneHref: "tel:+919985422678",
  email: "principal@bvcits.edu.in",
  liveUrl: "https://bvcits.edu.in",
  applyUrl: "/admissions#enquiry",
  internationalApplyUrl: "https://apply.bvcits.edu.in/",
} as const;

export type NavLink = { label: string; href: string; external?: boolean };
export type NavColumn = { heading?: string; links: NavLink[] };
export type NavItem = {
  label: string;
  href: string;
  columns?: NavColumn[];
};

// Departments used by the mega-menu (kept in sync with src/shared/data/departments.ts).
import { departmentList } from "@/shared/data/departments";
import { portals } from "@/shared/data/portals";
import { legacySections, publishedLink } from "@/shared/data/legacy-index";

const audienceLinks = portals.map(p => ({ label: p.navLabel, href: "/" + p.slug }));

export const primaryNav: NavItem[] = [
  { label: "Home", href: "/campus" },
  { label: "Portals", href: "/students", columns: [{links: audienceLinks}] },
  {
    label: "About",
    href: "/about-us",
    columns: [
      {
        heading: "Institute",
        links: [
          { label: "About BVCITS", href: "/about-us#about-bvcits" },
          { label: "Vision & Mission", href: "/about-us#vision-mission" },
          { label: "Core Values", href: "/about-us#core-values" },
          { label: "Organisation Structure", href: "/about-us#organisation" },
          { label: "Principal's Message", href: "/about-us#principals-message" },
          publishedLink({ label: "MoUs", href: "/about-us/mous" }),
          { label: "Admissions", href: "/admissions" },
          { label: "Placements", href: "/placements-cell" },
          publishedLink({ label: "Campus Life", href: "/campus-life" }),
          { label: "3D Campus Map", href: "/campus-map" },
          { label: "Contact Us", href: "/contact-us" },
        ],
      },
      {
        heading: "Departments",
        links: [
          ...departmentList.map((d) => ({
            label: d.name,
            href: `/departments/${d.slug}`,
          })),
          { label: "All Departments", href: "/departments" },
        ],
      },
    ],
  },
  // Editorial content sits at the top level rather than inside "Others": it is
  // the section prospective students and parents are most likely to reach from
  // a search result, and burying it under an archive index would waste that.
  { label: "Blog", href: "/blog" },
  {
    label: "Directory", href: "/others",
  },
];

export const footerColumns: NavColumn[] = [
  {
    heading: "For You",
    links: audienceLinks,
  },
  {
    heading: "Academics",
    links: [
      { label: "Departments", href: "/departments" },
      { label: "Admissions", href: "/admissions" },
      { label: "Examinations", href: "/others#examinations-autonomous" },
      publishedLink({ label: "IQAC", href: "/iqac/naac-ssr" }),
      publishedLink({ label: "NIRF", href: "/nirf" }),
      publishedLink({ label: "Polytechnic", href: "/polytechnic" }),
    ],
  },
  {
    heading: "Institute",
    links: [
      { label: "About Us", href: "/about-us" },
      { label: "3D Campus Map", href: "/campus-map" },
      { label: "Placements", href: "/placements-cell" },
      { label: "Contact Us", href: "/contact-us" },
      { label: "Full Site Index", href: "/others" },
      { label: "International Admissions", href: site.internationalApplyUrl, external: true },
      publishedLink({ label: "Privacy Policy", href: "/privacy-policy" }),
    ],
  },
];

// Rotating headlines for the notifications ticker (home).
export const notifications: string[] = [
  "Admissions open for 2026–27 — Apply now under counselling code BVTS",
  "Autonomous B.Tech I Semester examination results published",
  "Faculty Development Programme on AI & Machine Learning — register at the IQAC cell",
  "Campus placements 2026: 1256+ offers across 58+ MNCs · highest package 38 LPA",
];
