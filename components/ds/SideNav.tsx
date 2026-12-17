"use client";
// The sidebar items. The active one follows the page: SOP management for /quality/engineer/sop and below.
// The Quality Engineer's (/quality/engineer). The Maintenance Engineer has the Maintenance sidebar (MaintShell).
import { usePathname } from "next/navigation";
import { NavItem } from ".";
import { IconChart, IconHistory, IconPlay, IconTarget } from "./icons";

const under = (p: string, base: string) => p === base || p.startsWith(`${base}/`);

/** The Quality Engineer's pages. The check app's pages are not here: they are for Quality Technicians. */
const QUALITY = [
  { href: "/quality/engineer", label: "Dashboard", icon: <IconChart />, match: (p: string) => under(p, "/quality/engineer") && !["/quality/engineer/sop", "/quality/engineer/update-sop", "/quality/engineer/measurements"].some((b) => under(p, b)) },
  { href: "/quality/engineer/update-sop", label: "Update SOP", icon: <IconPlay />, match: (p: string) => under(p, "/quality/engineer/update-sop") },
  { href: "/quality/engineer/sop", label: "SOP history", icon: <IconHistory />, match: (p: string) => under(p, "/quality/engineer/sop") },
  { href: "/quality/engineer/measurements", label: "Measurements", icon: <IconTarget />, match: (p: string) => under(p, "/quality/engineer/measurements") },
];

export type NavSet = "quality";
const NAVS = { quality: QUALITY } as const;

/** The items for a path. With no path (before the URL is known), none is marked active. */
export function NavLinks({ path, set = "quality" }: { path: string; set?: NavSet }) {
  return (
    <nav aria-label="Main" className="flex flex-col gap-1.5 max-lg:flex-row max-lg:flex-wrap">
      {NAVS[set].map((n) => (
        <NavItem key={n.href} href={n.href} icon={n.icon} active={n.match(path)}>
          {n.label}
        </NavItem>
      ))}
    </nav>
  );
}

export function SideNav({ set = "quality" }: { set?: NavSet }) {
  return <NavLinks path={usePathname() ?? ""} set={set} />;
}
