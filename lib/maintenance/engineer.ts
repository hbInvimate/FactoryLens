// The four maintenance types and the six numbers each shows on the Dashboard (components/maintenance/InsightScreens.tsx).
// Screens only for now: nothing is read, so every tile shows "—".

export const MAINT_TYPES = [
  {
    slug: "breakdown",
    title: "Breakdown repair",
    line: "Machines that stopped and the repairs that got them running again.",
    tiles: ["Open breakdowns", "MTTR", "MTBF", "Downtime (hrs)", "Repeat failures", "Top failing machine"],
  },
  {
    slug: "tpm",
    title: "Total productive maintenance (TPM)",
    line: "Daily checks on each machine, the tags they raise and the repairs that close them.",
    tiles: ["Checks done today", "Overdue checks", "Abnormalities found", "Open tags", "Safety findings", "OEE"],
  },
  {
    slug: "predictive",
    title: "Predictive maintenance",
    line: "Sensor alerts that turn into work orders before a machine fails.",
    tiles: ["Machines monitored", "Active alerts", "Alerts→work orders", "Predicted failures", "Failures avoided", "False alarms"],
  },
  {
    slug: "preventive",
    title: "Preventive maintenance",
    line: "Planned PMs, done on schedule before anything breaks.",
    tiles: ["PM compliance %", "Due this week", "Overdue PMs", "Backlog (hrs)", "Planned vs unplanned", "Parts waiting"],
  },
] as const;

export type MaintTypeSlug = (typeof MAINT_TYPES)[number]["slug"];

export const maintType = (slug: MaintTypeSlug) => MAINT_TYPES.find((t) => t.slug === slug)!;
