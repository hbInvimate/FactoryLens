"use client";
// The sidebar items. The active one follows the page: SOP management for /quality/engineer/sop and below.
// Two sets: the Quality Engineer's (/quality/engineer) and the Maintenance Engineer's (/maintenance/engineer).
import { ROLE_HOME } from "@/lib/auth/roles";
import { usePathname } from "next/navigation";
import { NavItem } from ".";
import { ENGINEER_BASE, MAINT_TYPES, MANAGER_BASE, typeHref } from "@/lib/maintenance/engineer";
import { IconAlert, IconChart, IconChecklist, IconClock, IconHistory, IconHome, IconPlay, IconTarget, IconWrench } from "./icons";

const under = (p: string, base: string) => p === base || p.startsWith(`${base}/`);

/** The Quality Engineer's pages. The check app's pages are not here: they are for Quality Technicians. */
const QUALITY = [
  { href: ROLE_HOME.quality_engineer, label: "Dashboard", icon: <IconChart />, match: (p: string) => under(p, ROLE_HOME.quality_engineer) && ![`${ROLE_HOME.quality_engineer}/sop`, `${ROLE_HOME.quality_engineer}/update-sop`, `${ROLE_HOME.quality_engineer}/measurements`].some((b) => under(p, b)) },
  { href: `${ROLE_HOME.quality_engineer}/update-sop`, label: "Update SOP", icon: <IconPlay />, match: (p: string) => under(p, `${ROLE_HOME.quality_engineer}/update-sop`) },
  { href: `${ROLE_HOME.quality_engineer}/sop`, label: "SOP history", icon: <IconHistory />, match: (p: string) => under(p, `${ROLE_HOME.quality_engineer}/sop`) },
  { href: `${ROLE_HOME.quality_engineer}/measurements`, label: "Measurements", icon: <IconTarget />, match: (p: string) => under(p, `${ROLE_HOME.quality_engineer}/measurements`) },
];

/** The Maintenance Engineer's pages: the Overview, then one page per maintenance type (lib/maintenance/engineer.ts). */
const TYPE_ICON = { breakdown: <IconWrench />, tpm: <IconChecklist />, predictive: <IconAlert />, preventive: <IconClock /> } as const;
const maintTypesNav = (base: string) => [
  { href: base, label: "Overview", icon: <IconHome />, match: (p: string) => p === base },
  ...MAINT_TYPES.map((t) => ({ href: typeHref(t.slug, base), label: t.title, icon: TYPE_ICON[t.slug], match: (p: string) => under(p, typeHref(t.slug, base)) })),
];
const MAINT_ENGINEER = maintTypesNav(ENGINEER_BASE);
/** The Maintenance Manager's pages: the same four types under /maintenance/manager. */
const MAINT_MANAGER = maintTypesNav(MANAGER_BASE);

export type NavSet = "quality" | "maint_engineer" | "maint_manager";
const NAVS = { quality: QUALITY, maint_engineer: MAINT_ENGINEER, maint_manager: MAINT_MANAGER } as const;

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
