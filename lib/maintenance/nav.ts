// The Maintenance sidebar: the cost centers (only Breakdown repair is built) and each role's own pages.
// Everything not built yet opens one "Coming soon" page, at <role base>/soon/<slug>.
import { ROLE_HOME, type Area } from "@/lib/auth/roles";

export type MaintArea = Extract<Area, "maint" | "maint_supervisor" | "reliability">;

/** Where each Maintenance role's pages start. */
export const MAINT_BASE: Record<MaintArea, string> = {
  maint: ROLE_HOME.maintenance_technician,
  maint_supervisor: ROLE_HOME.maintenance_supervisor,
  reliability: ROLE_HOME.reliability_engineer,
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

/**
 * The cost centers in the sidebar: only Internal labour & overtime, with Breakdown repair and Preventive maintenance
 * under it. Spare parts, contractors and software/sensors are no longer linked; their Coming soon pages stay.
 */
export const LABOUR_CHILDREN = [
  { key: "breakdown", label: "Breakdown repair" },
  { key: "preventive-maintenance", label: "Preventive maintenance" },
] as const;

/**
 * The Maintenance Technician's items under Internal labour & overtime: each shows a red badge with their open tickets.
 * `badge` is the key in OpenCounts.
 */
export const TECH_LABOUR_CHILDREN = [
  { key: "breakdown", label: "Breakdown repair", href: (b: string) => b, badge: "breakdown" },
  { key: "tpm", label: "Total productive maintenance (TPM)", href: (b: string) => `${b}/tpm`, badge: "tpm" },
  { key: "predictive-maintenance", label: "Predictive maintenance", href: (b: string) => `${b}/soon/predictive-maintenance`, badge: "predictive" },
  { key: "preventive-maintenance", label: "Preventive maintenance", href: (b: string) => `${b}/soon/preventive-maintenance`, badge: "preventive" },
] as const;

/** Each role's own pages, under the "Breakdown repair" heading. `soon` pages open the Coming soon page. */
export const ROLE_NAV: Record<MaintArea, { key: string; label: string; href: (base: string) => string }[]> = {
  maint: [
    { key: "repairs", label: "Repairs", href: (b) => b },
    { key: "past", label: "Past repairs", href: (b) => `${b}/past` },
  ],
  maint_supervisor: [
    { key: "home", label: "Home", href: (b) => b },
    { key: "team", label: "Team", href: (b) => `${b}/soon/team` },
    { key: "analytics", label: "Analytics", href: (b) => `${b}/soon/analytics` },
    { key: "tasks", label: "Tasks", href: (b) => `${b}/soon/tasks` },
  ],
  reliability: [{ key: "home", label: "Home", href: (b) => b }],
};

/** Which sidebar items a page marks: the cost center and the role page. */
export interface MaintCurrent {
  costCenter: "breakdown" | "tpm" | SoonSlug;
  page?: string;
}

export function soonCurrent(slug: SoonSlug): MaintCurrent {
  if (slug === "team" || slug === "analytics" || slug === "tasks") return { costCenter: "breakdown", page: slug };
  if (slug === "live-view" || slug === "replay") return { costCenter: "breakdown", page: "home" };
  return { costCenter: slug };
}
