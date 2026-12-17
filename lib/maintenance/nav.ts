// The Maintenance sidebar: Dashboard, Update SOP, SOP history and Measurements, and each role's own pages.
// The maintenance types are tabs in the page header (components/maintenance/TypeHeader.tsx).
// Everything not built yet opens one "Coming soon" page, at <role base>/soon/<slug>.
import type { Area } from "@/lib/auth/roles";
import { MAINT_TYPES, type MaintTypeSlug } from "./engineer";

export type MaintArea = Extract<Area, "maint" | "maint_supervisor" | "reliability" | "maint_engineer">;

/** Where each Maintenance role's pages start. */
export const MAINT_BASE: Record<MaintArea, string> = {
  maint: "/maintenance/technician",
  maint_supervisor: "/maintenance/supervisor",
  reliability: "/maintenance/reliability",
  maint_engineer: "/maintenance/engineer",
};

/** The pages that are not built yet. The title is the page heading; `line` says what it will be for. */
export const SOON = {
  "predictive-maintenance": { title: "Predictive maintenance", line: "Sensor alerts that turn into work orders before a machine fails." },
  "preventive-maintenance": { title: "Preventive maintenance", line: "Planned PMs, guided step by step like a breakdown repair." },
  "spare-parts": { title: "Spare parts & MRO inventory", line: "Stock, bins and parts used against each job." },
  contractors: { title: "External contractors & OEM services", line: "Contractor visits and OEM service work, recorded against each asset." },
  "software-sensors": { title: "Software, sensors & compliance", line: "Sensor data, software licences and compliance checks." },
  team: { title: "Team", line: "Who is on shift, their skills and their jobs." },
  analytics: { title: "Analytics", line: "Downtime, repair time and first-time fix over time." },
  tasks: { title: "Tasks", line: "Every work order, assigned and finished." },
  "live-view": { title: "Live view", line: "Watch a repair as it happens, through the technician's glasses." },
  replay: { title: "Replay", line: "Watch a finished repair again, step by step." },
} as const;

export type SoonSlug = keyof typeof SOON;

export const isSoonSlug = (s: string): s is SoonSlug => Object.hasOwn(SOON, s);

/** Each role's own pages, below the four pages. `soon` pages open the Coming soon page. */
export const ROLE_NAV: Record<MaintArea, { key: string; label: string; href: (base: string) => string }[]> = {
  maint: [
    // Open tickets and past repairs, on one page.
    { key: "repairs", label: "Repairs", href: (b) => b },
  ],
  maint_supervisor: [
    { key: "home", label: "Home", href: (b) => b },
    { key: "team", label: "Team", href: (b) => `${b}/soon/team` },
    { key: "analytics", label: "Analytics", href: (b) => `${b}/soon/analytics` },
    { key: "tasks", label: "Tasks", href: (b) => `${b}/soon/tasks` },
  ],
  reliability: [{ key: "home", label: "Home", href: (b) => b }],
  // The Maintenance Engineer's home is the Dashboard.
  maint_engineer: [],
};

/**
 * The pages every Maintenance role has, for each maintenance type: the sidebar shows them under the type that is
 * picked (Breakdown repair first), and each page switches between the types with cards (Dashboard) or tabs.
 */
export const INSIGHT_PAGES = [
  { key: "dashboard", label: "Dashboard" },
  { key: "update-sop", label: "Update SOP" },
  { key: "sop", label: "SOP history" },
  { key: "measurements", label: "Measurements" },
] as const;

export type InsightKey = (typeof INSIGHT_PAGES)[number]["key"];

export const DEFAULT_TYPE: MaintTypeSlug = "breakdown";

export const isMaintType = (s: unknown): s is MaintTypeSlug => MAINT_TYPES.some((t) => t.slug === s);

/** An insight page of a role, for one type. The Maintenance Engineer's Dashboard is their home. Breakdown needs no ?type. */
export function insightHref(area: MaintArea, page: InsightKey, type: MaintTypeSlug = DEFAULT_TYPE): string {
  const base = MAINT_BASE[area];
  const path = page === "dashboard" ? (area === "maint_engineer" ? base : `${base}/dashboard`) : `${base}/${page}`;
  return type === DEFAULT_TYPE ? path : `${path}?type=${type}`;
}

/** The cost center a type is: what a page is about. */
const TYPE_CC: Record<MaintTypeSlug, MaintCurrent["costCenter"]> = {
  breakdown: "breakdown",
  tpm: "tpm",
  predictive: "predictive-maintenance",
  preventive: "preventive-maintenance",
};

export const typeCurrent = (type: MaintTypeSlug, insight: InsightKey): MaintCurrent => ({ costCenter: TYPE_CC[type], insight });

/** The type a page is about: from its cost center, Breakdown repair for everything else. */
export function currentType(c: MaintCurrent): MaintTypeSlug {
  return (Object.keys(TYPE_CC) as MaintTypeSlug[]).find((t) => TYPE_CC[t] === c.costCenter) ?? DEFAULT_TYPE;
}

/** Which sidebar items a page marks: the cost center and the role page. */
export interface MaintCurrent {
  costCenter: "breakdown" | "tpm" | SoonSlug;
  page?: string;
  /** On a Dashboard, Update SOP, SOP history or Measurements page. */
  insight?: InsightKey;
}

export function soonCurrent(slug: SoonSlug): MaintCurrent {
  if (slug === "team" || slug === "analytics" || slug === "tasks") return { costCenter: "breakdown", page: slug };
  if (slug === "live-view" || slug === "replay") return { costCenter: "breakdown", page: "home" };
  return { costCenter: slug };
}
