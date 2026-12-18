// Demo work orders for Maintenance, relative to `now`. Used by npm run maint:seed (DATABASE_URL) and, in the
// in-memory test database, on first use. Every row is is_sample; clearing removes only those.
//
// WO-DEMO-000 is the finished E-217 repair of screen 04: step times 2, 3, 4, 6, 7, 35, 14 and 2 minutes, line down
// 1:13, repair 35 min, first-time fix, 8 clips. WO-DEMO-001 is the E-217 breakdown in progress at step 4 (screens
// 02 and 03). WO-DEMO-002 and 003 are breakdown tickets assigned to the technician, not started yet; WO-DEMO-201 is
// one for a second technician, when given. The rest is history the homes compute their numbers from.
import { eq } from "drizzle-orm";
import type { AnyDb } from "@/db/client";
import * as t from "@/db/schema";

const MIN = 60_000;
const DAY = 86_400_000;

const GUIDE = "guide-e217";
const LOCKOUT = ["Main isolator", "Hydraulic pump motor", "Accumulator dump valve", "Pneumatic supply"];

interface Done {
  id: string;
  wo: string;
  asset: string;
  fault: string;
  guided: boolean;
  who: { id: string | null; name: string };
  /** When the work order was closed. */
  endedAt: number;
  /** Minutes per step (guided), or [line down, repair] minutes (not guided). */
  minutes: number[];
  visits: number;
  cause: string;
  summary: string;
  part: string | null;
  readings?: { ps3: number; gauge: number; match: boolean };
}

export interface SeedResult {
  added: number;
  skipped: boolean;
}

/** Spread a repair time over the 8 guide steps: the repair step takes `repair`, the rest typical times. */
const guided = (repair: number) => [3, 4, 5, 8, 7, repair, 12, 3];

function plan(tech: { id: string; name: string }, now: number): { done: Done[] } {
  const other = { id: null, name: "R. Alvarez (demo)" };
  const third = { id: null, name: "S. Iyer (demo)" };
  const ps3 = { ps3: 0, gauge: 180, match: true };
  return {
    done: [
      // Screen 04, earlier today.
      { id: "mnt-demo-000", wo: "WO-DEMO-000", asset: "cold-press-2", fault: "E-217", guided: true, who: tech, endedAt: now - 90 * MIN, minutes: [2, 3, 4, 6, 7, 35, 14, 2], visits: 1, cause: "Pressure sensor PS-3", summary: "PS-3 sensor", part: "1 × PS-3 from B-14", readings: ps3 },
      { id: "mnt-demo-101", wo: "WO-DEMO-101", asset: "laser-cell-3", fault: "G-031", guided: false, who: tech, endedAt: now - 1 * DAY, minutes: [41, 22], visits: 1, cause: "Worn switch", summary: "Guard switch", part: "1 × guard switch from A-03" },
      { id: "mnt-demo-102", wo: "WO-DEMO-102", asset: "cold-press-1", fault: "E-104", guided: false, who: third, endedAt: now - 2 * DAY, minutes: [96, 58], visits: 2, cause: "Valve, then seal", summary: "Clamp valve", part: "1 × clamp valve, 1 × seal kit" },
      { id: "mnt-demo-103", wo: "WO-DEMO-103", asset: "cold-press-2", fault: "E-217", guided: true, who: tech, endedAt: now - 18 * DAY, minutes: guided(38), visits: 1, cause: "Pressure sensor PS-3", summary: "PS-3 sensor", part: "1 × PS-3 from B-14", readings: ps3 },
      { id: "mnt-demo-104", wo: "WO-DEMO-104", asset: "cold-press-2", fault: "F-6", guided: false, who: tech, endedAt: now - 33 * DAY, minutes: [92, 64], visits: 2, cause: "Hose F-6, then its fitting", summary: "Hose leak F-6", part: "1 × hose F-6, 1 × fitting" },
      { id: "mnt-demo-105", wo: "WO-DEMO-105", asset: "cold-press-2", fault: "E-217", guided: true, who: other, endedAt: now - 47 * DAY, minutes: guided(51), visits: 1, cause: "Pressure sensor PS-3", summary: "PS-3 sensor", part: "1 × PS-3 from B-14", readings: ps3 },
      { id: "mnt-demo-106", wo: "WO-DEMO-106", asset: "cold-press-2", fault: "E-217", guided: true, who: other, endedAt: now - 80 * DAY, minutes: guided(58), visits: 1, cause: "Pump relief valve", summary: "Relief valve", part: "1 × relief valve", readings: { ps3: 62, gauge: 64, match: false } },
    ],
  };
}

type Row = typeof t.mntRepairs.$inferInsert;
type StepRow = typeof t.mntRepairSteps.$inferInsert;
type PointRow = typeof t.mntLockoutPoints.$inferInsert;

function doneRows(d: Done) {
  const lineDown = d.guided ? d.minutes.reduce((a, b) => a + b, 0) : d.minutes[0];
  const andon = d.endedAt - lineDown * MIN;
  const repair: Row = {
    id: d.id,
    workOrder: d.wo,
    assetId: d.asset,
    faultCode: d.fault,
    guideId: d.guided ? GUIDE : null,
    userId: d.who.id,
    technicianName: d.who.name,
    status: "complete",
    andonAt: new Date(andon),
    startedAt: new Date(andon),
    endedAt: new Date(d.endedAt),
    currentStep: 8,
    stepsDone: 8,
    deviations: 0,
    discrepancies: 0,
    visits: d.visits,
    lineDownSeconds: lineDown * 60,
    repairSeconds: (d.guided ? d.minutes[5] : d.minutes[1]) * 60,
    cause: d.cause,
    summary: d.summary,
    partUsed: d.part,
    clips: d.guided ? 8 : 0,
    isSample: true,
    createdAt: new Date(andon),
    updatedAt: new Date(d.endedAt),
  };
  const steps: StepRow[] = [];
  const points: PointRow[] = [];
  let at = andon;
  if (d.guided) {
    d.minutes.forEach((m, i) => {
      const n = i + 1;
      steps.push({ repairId: d.id, n, startedAt: new Date(at), doneAt: new Date(at + m * MIN), activeSeconds: m * 60, redone: false, data: n === 4 && d.readings ? { ...d.readings } : null });
      if (n === 3) LOCKOUT.forEach((label, j) => points.push({ repairId: d.id, point: j + 1, label, confirmedAt: new Date(at + ((j + 1) * m * MIN) / 5), confirmedBy: d.who.name }));
      at += m * MIN;
    });
  } else {
    LOCKOUT.forEach((label, j) => points.push({ repairId: d.id, point: j + 1, label, confirmedAt: new Date(andon + (5 + j) * MIN), confirmedBy: d.who.name }));
  }
  return { repair, steps, points };
}

/** WO-DEMO-001: the E-217 breakdown 10 minutes ago, at step 4 (Find the cause) for 6 minutes. */
function runningRows(tech: { id: string; name: string }, now: number) {
  const id = "mnt-demo-001";
  const andon = now - 10 * MIN;
  const secs = [60, 90, 90];
  const repair: Row = {
    id,
    workOrder: "WO-DEMO-001",
    assetId: "cold-press-2",
    faultCode: "E-217",
    guideId: GUIDE,
    userId: tech.id,
    technicianName: tech.name,
    status: "in_progress",
    priority: "high",
    andonAt: new Date(andon),
    startedAt: new Date(andon),
    currentStep: 4,
    stepsDone: 3,
    isSample: true,
    createdAt: new Date(andon),
    updatedAt: new Date(now),
  };
  const steps: StepRow[] = [];
  const points: PointRow[] = [];
  let at = andon;
  secs.forEach((s, i) => {
    steps.push({ repairId: id, n: i + 1, startedAt: new Date(at), doneAt: new Date(at + s * 1000), activeSeconds: s, redone: false });
    if (i === 2) LOCKOUT.forEach((label, j) => points.push({ repairId: id, point: j + 1, label, confirmedAt: new Date(at + (j + 1) * 20_000), confirmedBy: tech.name }));
    at += s * 1000;
  });
  steps.push({ repairId: id, n: 4, startedAt: new Date(at), activeSeconds: 0, redone: false });
  for (let n = 5; n <= 8; n++) steps.push({ repairId: id, n, activeSeconds: 0, redone: false });
  return { repair, steps, points };
}

/** A breakdown ticket assigned to `tech`, not started: its steps and lock-out points are added at Start. */
export function ticketRow(id: string, wo: string, asset: string, priority: string, tech: { id: string; name: string }, andon: number): Row {
  return {
    id,
    workOrder: wo,
    assetId: asset,
    faultCode: "E-217",
    guideId: GUIDE,
    userId: tech.id,
    technicianName: tech.name,
    status: "not_started",
    priority,
    assignedAt: new Date(andon),
    andonAt: new Date(andon),
    currentStep: 1,
    isSample: true,
    createdAt: new Date(andon),
    updatedAt: new Date(andon),
  };
}

/**
 * Adds the demo work orders, assigned to `tech` (a Maintenance Technician), and one ticket for `second` when given.
 * Does nothing if they are there.
 */
export async function seedMaintenanceDemo(db: AnyDb, tech: { id: string; name: string }, now = Date.now(), second?: { id: string; name: string }): Promise<SeedResult> {
  const [has] = await db.select({ id: t.mntRepairs.id }).from(t.mntRepairs).where(eq(t.mntRepairs.isSample, true)).limit(1);
  if (has) return { added: 0, skipped: true };
  const all = [...plan(tech, now).done.map(doneRows), runningRows(tech, now)];
  const tickets = [
    ticketRow("mnt-demo-002", "WO-DEMO-002", "cold-press-2", "urgent", tech, now - 5 * MIN),
    ticketRow("mnt-demo-003", "WO-DEMO-003", "cold-press-1", "normal", tech, now - 30 * MIN),
    ...(second ? [ticketRow("mnt-demo-201", "WO-DEMO-201", "cold-press-2", "urgent", second, now - 3 * MIN)] : []),
  ];
  await db.insert(t.mntRepairs).values([...all.map((x) => x.repair), ...tickets]);
  await db.insert(t.mntRepairSteps).values(all.flatMap((x) => x.steps));
  await db.insert(t.mntLockoutPoints).values(all.flatMap((x) => x.points));
  return { added: all.length, skipped: false };
}

/** Removes the demo work orders (and their steps, points and discrepancies). Real repairs are untouched. */
export async function clearMaintenanceDemo(db: AnyDb): Promise<number> {
  const gone = await db.delete(t.mntRepairs).where(eq(t.mntRepairs.isSample, true)).returning({ id: t.mntRepairs.id });
  return gone.length;
}

/**
 * Three open breakdown tickets for `tech` (WO-DEMO-002 urgent, WO-DEMO-004 high, WO-DEMO-003 normal), all E-217 so
 * Start opens the E-217 guide. For a database that already has the older demo work orders. Skips any already there.
 */
export async function seedOpenBreakdownTickets(db: AnyDb, tech: { id: string; name: string }, now = Date.now(), second?: { id: string; name: string }): Promise<number> {
  const rows = [
    ticketRow("mnt-demo-002", "WO-DEMO-002", "cold-press-2", "urgent", tech, now - 5 * MIN),
    ticketRow("mnt-demo-004", "WO-DEMO-004", "cold-press-2", "high", tech, now - 60 * MIN),
    ticketRow("mnt-demo-003", "WO-DEMO-003", "cold-press-1", "normal", tech, now - 30 * MIN),
    ...(second ? [ticketRow("mnt-demo-201", "WO-DEMO-201", "cold-press-2", "urgent", second, now - 3 * MIN)] : []),
  ];
  const added = await db.insert(t.mntRepairs).values(rows).onConflictDoNothing().returning({ id: t.mntRepairs.id });
  return added.length;
}

/** The finished demo repairs (Recent repairs, the Supervisor's week). Skips any already there. */
export async function seedRepairHistory(db: AnyDb, tech: { id: string; name: string }, now = Date.now()): Promise<number> {
  const all = plan(tech, now).done.map(doneRows);
  const added = await db.insert(t.mntRepairs).values(all.map((x) => x.repair)).onConflictDoNothing().returning({ id: t.mntRepairs.id });
  const ids = new Set(added.map((r) => r.id));
  const fresh = all.filter((x) => ids.has(x.repair.id!));
  const steps = fresh.flatMap((x) => x.steps);
  const points = fresh.flatMap((x) => x.points);
  if (steps.length) await db.insert(t.mntRepairSteps).values(steps).onConflictDoNothing();
  if (points.length) await db.insert(t.mntLockoutPoints).values(points).onConflictDoNothing();
  return added.length;
}
