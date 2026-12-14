// Demo TPM data (screens docs/maintenance/tpm/screens 01 and 02), relative to `now`: the machines, the checklists
// and their steps, 60 closed tickets across the plant with their abnormality tags, and 4 open tickets assigned to
// one Maintenance Technician. Every ticket is is_sample; clearing removes only those (and their tags).
import { eq } from "drizzle-orm";
import type { AnyDb } from "@/db/client";
import * as t from "@/db/schema";
import { shiftOf } from "@/lib/shifts";

const MIN = 60_000;
const HOUR = 60 * MIN;

/** The machines on the TPM screens. Added once; left in place by clearing (repairs may point at them). */
const ASSETS = [
  { id: "mp-3", name: "Mechanical press MP-3", shortName: "MP-3", unit: "MP-3", area: "Press shop" },
  { id: "mp-5", name: "Mechanical press MP-5", shortName: "MP-5", unit: "MP-5", area: "Press shop" },
  { id: "tp-1", name: "Transfer press TP-1", shortName: "TP-1", unit: "TP-1", area: "Press shop" },
  { id: "hu-1", name: "Hydraulic press HU-1", shortName: "HU-1", unit: "HU-1", area: "Press shop" },
  { id: "hu-2", name: "Hydraulic press HU-2 (Cold press 2)", shortName: "HU-2", unit: "HU-2", area: "Press shop" },
  { id: "hu-3", name: "Hydraulic press HU-3", shortName: "HU-3", unit: "HU-3", area: "Press shop" },
  { id: "as-1", name: "Assembly station AS-1", shortName: "AS-1", unit: "AS-1", area: "Assembly" },
  { id: "as-2", name: "Assembly station AS-2", shortName: "AS-2", unit: "AS-2", area: "Assembly" },
  { id: "as-4", name: "Assembly station AS-4", shortName: "AS-4", unit: "AS-4", area: "Assembly" },
  { id: "as-6", name: "Assembly station AS-6", shortName: "AS-6", unit: "AS-6", area: "Assembly" },
  { id: "wc-2", name: "Robot weld cell WC-2", shortName: "WC-2", unit: "WC-2", area: "Body shop" },
  { id: "wc-4", name: "Robot weld cell WC-4", shortName: "WC-4", unit: "WC-4", area: "Body shop" },
  { id: "lc-1", name: "Laser cutter LC-1", shortName: "LC-1", unit: "LC-1", area: "Laser cell" },
  { id: "lc-2", name: "Laser cutter LC-2", shortName: "LC-2", unit: "LC-2", area: "Laser cell" },
] as const;
type AssetId = (typeof ASSETS)[number]["id"];

const STEPS = ["Prepare & safety", "Lock-out", "Clean & inspect", "Hydraulic checks", "Lubricate", "Restart & run checks", "Tags & close"];
const LOCKOUT = ["Main isolator", "Hydraulic pump motor", "Accumulator dump valve", "Pneumatic supply"];

/** Checklists: which steps they have (from STEPS, by index) and whether there is a lock-out step. */
const CHECKLISTS = [
  { id: "tpm-hu", code: "TPM-HU-2", revision: "B", name: "Daily TPM", cadence: "daily", steps: [0, 1, 2, 3, 4, 5, 6] },
  { id: "tpm-press", code: "TPM-PRESS", revision: "A", name: "Daily TPM", cadence: "daily", steps: [0, 1, 2, 3, 4, 5, 6] },
  { id: "tpm-weld", code: "TPM-WELD", revision: "A", name: "Daily TPM", cadence: "daily", steps: [0, 1, 2, 3, 4, 5, 6] },
  { id: "tpm-laser", code: "TPM-LASER", revision: "A", name: "Daily TPM", cadence: "daily", steps: [0, 2, 3, 4, 5, 6] },
  { id: "tpm-assembly", code: "TPM-ASSY", revision: "A", name: "Shift TPM", cadence: "shift", steps: [0, 2, 4, 5, 6] },
] as const;

const checklistFor = (asset: AssetId) =>
  asset.startsWith("hu") ? "tpm-hu" : asset.startsWith("mp") || asset.startsWith("tp") ? "tpm-press" : asset.startsWith("wc") ? "tpm-weld" : asset.startsWith("lc") ? "tpm-laser" : "tpm-assembly";
const stepCount = (checklistId: string) => CHECKLISTS.find((c) => c.id === checklistId)!.steps.length;

/** Tags found on closed tickets, cycled through: none, or one or two with a colour. */
const TAGS: { colour: "red" | "yellow"; text: string; step: number }[][] = [
  [],
  [],
  [{ colour: "yellow", text: "loose guard bolt", step: 3 }],
  [],
  [{ colour: "red", text: "light curtain fault", step: 6 }],
  [{ colour: "yellow", text: "filter", step: 4 }, { colour: "yellow", text: "lube line", step: 5 }],
  [],
  [{ colour: "yellow", text: "coolant low", step: 4 }],
  [{ colour: "yellow", text: "lens dirty", step: 3 }],
  [{ colour: "yellow", text: "oil weep at hose", step: 3 }],
  [],
  [],
];

const MACHINES: AssetId[] = ["mp-3", "as-1", "wc-4", "mp-5", "as-2", "hu-1", "tp-1", "as-4", "hu-2", "lc-1", "as-6", "hu-3", "lc-2", "wc-2", "mp-3", "as-1", "wc-4", "mp-5"];
const PEOPLE = ["A. Kumar", "R. Okafor", "S. Haddad", "J. Silva", "L. Chen", "P. Ramos", "M. Novak", "D. Weber"];
const area = (id: AssetId) => ASSETS.find((a) => a.id === id)!.area;

export async function seedTpmDemo(db: AnyDb, tech: { id: string; name: string }, now = Date.now()): Promise<{ added: number; skipped: boolean }> {
  const [has] = await db.select({ id: t.mntTpmTickets.id }).from(t.mntTpmTickets).where(eq(t.mntTpmTickets.isSample, true)).limit(1);
  if (has) return { added: 0, skipped: true };

  await db.insert(t.mntAssets).values(ASSETS.map((a) => ({ ...a }))).onConflictDoNothing();
  await db
    .insert(t.mntTpmChecklists)
    .values(CHECKLISTS.map((c) => ({ id: c.id, code: c.code, revision: c.revision, name: c.name, cadence: c.cadence, assetId: c.id === "tpm-hu" ? "hu-2" : null })))
    .onConflictDoNothing();
  await db
    .insert(t.mntTpmChecklistSteps)
    .values(
      CHECKLISTS.flatMap((c) =>
        c.steps.map((s, i) => ({ checklistId: c.id, n: i + 1, phase: STEPS[s], title: STEPS[s], kind: s === 1 ? "lockout" : "questions", points: s === 1 ? LOCKOUT : [] })),
      ),
    )
    .onConflictDoNothing();

  type Ticket = typeof t.mntTpmTickets.$inferInsert;
  type Tag = typeof t.mntTpmTags.$inferInsert;
  const tickets: Ticket[] = [];
  const tags: Tag[] = [];

  // 60 closed tickets, TPM-1180 (most recent, about 8 hours ago) back to TPM-1121, roughly 8 to 16 hours apart.
  let at = now - 8 * HOUR;
  for (let i = 0; i < 60; i++) {
    const no = 1180 - i;
    const asset = MACHINES[i % MACHINES.length];
    const checklistId = checklistFor(asset);
    const minutes = 18 + ((i * 7) % 27);
    const id = `tpm-demo-${no}`;
    const created = new Date(at);
    const steps = stepCount(checklistId);
    tickets.push({
      id,
      ticketNo: `TPM-${no}`,
      assetId: asset,
      area: area(asset),
      shift: shiftOf(created),
      checklistId,
      userId: null,
      technicianName: PEOPLE[i % PEOPLE.length],
      status: "closed",
      currentStep: steps,
      stepsDone: steps,
      createdAt: created,
      startedAt: created,
      closedAt: new Date(at + minutes * MIN),
      durationSeconds: minutes * 60,
      isSample: true,
      updatedAt: new Date(at + minutes * MIN),
    });
    TAGS[i % TAGS.length].forEach((g, j) =>
      tags.push({ id: `${id}-tag-${j + 1}`, ticketId: id, n: j + 1, colour: g.colour, text: g.text, step: Math.min(g.step, steps), photos: [] }),
    );
    at -= (8 + ((i * 5) % 9)) * HOUR;
  }

  // 4 open tickets for this technician: three from this shift's start, one paused at step 3 since last night.
  const open: { no: number; asset: AssetId; ago: number; paused?: boolean }[] = [
    { no: 1184, asset: "hu-2", ago: 10 * MIN },
    { no: 1183, asset: "lc-1", ago: 12 * MIN },
    { no: 1182, asset: "as-4", ago: 12 * MIN + 30_000 },
    { no: 1181, asset: "mp-5", ago: 8 * HOUR, paused: true },
  ];
  for (const o of open) {
    const created = new Date(now - o.ago);
    const checklistId = checklistFor(o.asset);
    tickets.push({
      id: `tpm-demo-${o.no}`,
      ticketNo: `TPM-${o.no}`,
      assetId: o.asset,
      area: area(o.asset),
      shift: shiftOf(created),
      checklistId,
      userId: tech.id,
      technicianName: tech.name,
      status: o.paused ? "paused" : "not_started",
      currentStep: o.paused ? 3 : 1,
      stepsDone: o.paused ? 2 : 0,
      pauses: o.paused ? [{ from: created.getTime() + 15 * MIN, to: null }] : [],
      createdAt: created,
      startedAt: o.paused ? created : null,
      isSample: true,
      updatedAt: created,
    });
  }

  await db.insert(t.mntTpmTickets).values(tickets);
  if (tags.length) await db.insert(t.mntTpmTags).values(tags);
  return { added: tickets.length, skipped: false };
}

/** Removes the demo TPM tickets (and their answers and tags). Real tickets, the machines and the checklists stay. */
export async function clearTpmDemo(db: AnyDb): Promise<number> {
  const gone = await db.delete(t.mntTpmTickets).where(eq(t.mntTpmTickets.isSample, true)).returning({ id: t.mntTpmTickets.id });
  return gone.length;
}
