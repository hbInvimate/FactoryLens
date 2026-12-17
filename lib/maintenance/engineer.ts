import { ROLE_HOME } from "@/lib/auth/roles";
// The Maintenance Engineer's and the Maintenance Manager's pages: one per maintenance type, plus the Overview with all four.
// Screens only for now: nothing is read, so every tile shows "—".

export const ENGINEER_BASE = ROLE_HOME.maintenance_engineer;
export const MANAGER_BASE = ROLE_HOME.maintenance_manager;

export const MAINT_TYPES = [
  {
    slug: "breakdown",
    title: "Breakdown repair",
    tiles: ["Open breakdowns", "MTTR", "MTBF", "Downtime (hrs)", "Repeat failures", "Top failing machine"],
  },
  {
    slug: "tpm",
    title: "Total productive maintenance (TPM)",
    tiles: ["Checks done today", "Overdue checks", "Abnormalities found", "Open tags", "Safety findings", "OEE"],
  },
  {
    slug: "predictive",
    title: "Predictive maintenance",
    tiles: ["Machines monitored", "Active alerts", "Alerts→work orders", "Predicted failures", "Failures avoided", "False alarms"],
  },
  {
    slug: "preventive",
    title: "Preventive maintenance",
    tiles: ["PM compliance %", "Due this week", "Overdue PMs", "Backlog (hrs)", "Planned vs unplanned", "Parts waiting"],
  },
] as const;

export type MaintTypeSlug = (typeof MAINT_TYPES)[number]["slug"];

export const maintType = (slug: MaintTypeSlug) => MAINT_TYPES.find((t) => t.slug === slug)!;

export const typeHref = (slug: MaintTypeSlug, base: string = ENGINEER_BASE) => `${base}/${slug}`;
