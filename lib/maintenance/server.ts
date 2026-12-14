// Maintenance storage: the repair screen, its actions and the Technician home. Same connection as the rest of the
// app: Neon in production, the in-process Postgres when FL_STORAGE=memory (where the demo work orders are added
// on first use, assigned to the test Maintenance Technician).
import "server-only";
import { and, asc, desc, eq, gte, inArray, isNotNull, lt, ne } from "drizzle-orm";
import { memoryConnection, neonConnection, type AnyDb, type Conn } from "@/db/client";
import * as t from "@/db/schema";
import { ROLE_LABEL } from "@/lib/auth/roles";
import type { CurrentUser } from "@/lib/auth/server";
import { findUser } from "@/lib/auth/users";
import { NotConfigured } from "@/lib/server/repo";
import { plantDay, plantMinutes, shiftOf } from "@/lib/shifts";
import {
  REPAIR_STEP, activeMs, median, ps3Pattern, type Hint, type Pause, type RepairAction, type RepairStatus, type RepairView, type StepKind, type StepView,
} from "./model";
import { seedMaintenanceDemo } from "./seed";

const DAY = 86_400_000;
/** The one guided scenario: Cold press 2, E-217, the E-217 guide. */
export const SCENARIO = { assetId: "cold-press-2", faultCode: "E-217", guideId: "guide-e217" } as const;
/** The test Maintenance Technician the in-memory demo work orders belong to (lib/auth/testUsers.ts). */
const MEMORY_DEMO_EMAIL = "maint-technician@test.local";

export async function maintConn(): Promise<Conn> {
  if (process.env.FL_STORAGE === "memory") {
    const c = await memoryConnection();
    await memoryDemo(c.db);
    return c;
  }
  const c = neonConnection();
  if (!c) throw new NotConfigured();
  return c;
}

export async function maintDb(): Promise<AnyDb> {
  return (await maintConn()).db;
}

function memoryDemo(db: AnyDb): Promise<void> {
  const g = globalThis as unknown as { __flMaintDemo?: Promise<void> };
  g.__flMaintDemo ??= (async () => {
    // The test accounts are created with the auth setup; make sure they exist first.
    const { getAuth } = await import("@/lib/auth/server");
    await getAuth();
    const u = await findUser(db, MEMORY_DEMO_EMAIL);
    if (u) await seedMaintenanceDemo(db, { id: u.id, name: u.name });
  })();
  g.__flMaintDemo.catch(() => delete g.__flMaintDemo);
  return g.__flMaintDemo;
}

const ms = (d: Date | null) => (d ? d.getTime() : null);

// ---------- one repair ----------

async function hintsFor(db: AnyDb, assetId: string, faultCode: string) {
  return db.select().from(t.mntHints).where(and(eq(t.mntHints.assetId, assetId), eq(t.mntHints.faultCode, faultCode)));
}

/** The repair as the screen shows it, and whose it is (users.id). */
export async function loadRepair(db: AnyDb, id: string): Promise<{ view: RepairView; userId: string | null } | null> {
  const [r] = await db.select().from(t.mntRepairs).where(eq(t.mntRepairs.id, id));
  if (!r || !r.guideId) return null;
  const [[asset], [fault], [guide], defs, runs, points, hints, earlier] = await Promise.all([
    db.select().from(t.mntAssets).where(eq(t.mntAssets.id, r.assetId)),
    db.select().from(t.mntFaults).where(eq(t.mntFaults.code, r.faultCode)),
    db.select().from(t.mntGuides).where(eq(t.mntGuides.id, r.guideId)),
    db.select().from(t.mntGuideSteps).where(eq(t.mntGuideSteps.guideId, r.guideId)).orderBy(asc(t.mntGuideSteps.n)),
    db.select().from(t.mntRepairSteps).where(eq(t.mntRepairSteps.repairId, id)),
    db.select().from(t.mntLockoutPoints).where(eq(t.mntLockoutPoints.repairId, id)).orderBy(asc(t.mntLockoutPoints.point)),
    hintsFor(db, r.assetId, r.faultCode),
    // The same fault, finished before this andon call: the median and the fastest (its video is the guide video).
    db
      .select({ seconds: t.mntRepairs.repairSeconds, endedAt: t.mntRepairs.endedAt })
      .from(t.mntRepairs)
      .where(and(eq(t.mntRepairs.faultCode, r.faultCode), eq(t.mntRepairs.status, "complete"), lt(t.mntRepairs.endedAt, r.andonAt), ne(t.mntRepairs.id, id), isNotNull(t.mntRepairs.repairSeconds))),
  ]);
  if (!asset || !fault || !guide) return null;
  const byN = new Map(runs.map((s) => [s.n, s]));
  const steps: StepView[] = defs.map((d) => {
    const run = byN.get(d.n);
    const data = run?.data as { ps3?: unknown; gauge?: unknown; match?: unknown } | null | undefined;
    return {
      n: d.n,
      phase: d.phase,
      title: d.title,
      todo: d.todo,
      correct: d.correct,
      targetSeconds: d.targetSeconds,
      kind: d.kind as StepKind,
      points: d.points,
      startedAt: ms(run?.startedAt ?? null),
      doneAt: ms(run?.doneAt ?? null),
      activeSeconds: run?.activeSeconds ?? 0,
      redone: run?.redone ?? false,
      readings: data && typeof data.ps3 === "number" && typeof data.gauge === "number" ? { ps3: data.ps3, gauge: data.gauge, match: data.match === true } : null,
    };
  });
  const stepHints: Record<number, Hint> = {};
  for (const h of hints) if (h.kind === "step" && h.step !== null) stepHints[h.step] = { lead: h.lead, text: h.text };
  const cause = hints.find((h) => h.kind === "cause_confirmed");
  const fastest = earlier.filter((e) => e.seconds !== null).sort((a, b) => a.seconds! - b.seconds!)[0];
  const readings = steps.find((s) => s.kind === "readings")?.readings;
  const view: RepairView = {
    id: r.id,
    workOrder: r.workOrder,
    status: r.status as RepairStatus,
    technician: r.technicianName ?? "Unassigned",
    asset: { name: asset.name, shortName: asset.shortName, unit: asset.unit },
    fault: { code: fault.code, label: fault.label, shortLabel: fault.shortLabel },
    guide: { name: guide.name, revision: guide.revision },
    andonAt: r.andonAt.getTime(),
    startedAt: ms(r.startedAt),
    endedAt: ms(r.endedAt),
    currentStep: r.currentStep,
    pauses: r.pauses,
    steps,
    lockout: points.map((p) => ({ point: p.point, label: p.label, confirmedAt: ms(p.confirmedAt) })),
    stepHints,
    causeHint: cause && readings?.match ? { lead: cause.lead, text: cause.text } : null,
    medianSeconds: median(earlier.map((e) => e.seconds!).filter((s) => s !== null)),
    fastestAt: ms(fastest?.endedAt ?? null),
    visits: r.visits,
    lineDownSeconds: r.lineDownSeconds,
    repairSeconds: r.repairSeconds,
    cause: r.cause,
    partUsed: r.partUsed,
    clips: r.clips,
    discrepancies: r.discrepancies,
  };
  return { view, userId: r.userId };
}

/** A Maintenance Technician opens their own repairs; an admin any. */
export function canOpenRepair(user: CurrentUser, ownerId: string | null): boolean {
  return user.role === "admin" || (ownerId !== null && ownerId === user.id);
}

/** Starts a new E-217 repair on Cold press 2 for `user`: the andon call is now. Returns its id. */
export async function startRepair(user: CurrentUser): Promise<string> {
  const { db, batch } = await maintConn();
  const defs = await db.select().from(t.mntGuideSteps).where(eq(t.mntGuideSteps.guideId, SCENARIO.guideId)).orderBy(asc(t.mntGuideSteps.n));
  const lock = defs.find((d) => d.kind === "lockout");
  const now = new Date();
  const id = crypto.randomUUID();
  const workOrder = `WO-${now.getTime().toString(36).toUpperCase()}`;
  // The repair, its steps and its lock-out points: one round trip, one transaction.
  await batch([
    db.insert(t.mntRepairs).values({
      id,
      workOrder,
      assetId: SCENARIO.assetId,
      faultCode: SCENARIO.faultCode,
      guideId: SCENARIO.guideId,
      userId: user.id,
      technicianName: user.name,
      status: "in_progress",
      andonAt: now,
      startedAt: now,
      currentStep: 1,
      createdAt: now,
      updatedAt: now,
    }),
    db.insert(t.mntRepairSteps).values(defs.map((d) => ({ repairId: id, n: d.n, startedAt: d.n === 1 ? now : null, activeSeconds: 0 }))),
    ...(lock ? [db.insert(t.mntLockoutPoints).values(lock.points.map((label, i) => ({ repairId: id, point: i + 1, label })))] : []),
  ]);
  return id;
}

export class ActionError extends Error {}

/** Applies one action from the repair screen. Throws ActionError when it does not fit the repair's state. */
export async function applyAction(user: CurrentUser, view: RepairView, a: RepairAction): Promise<void> {
  const { db, batch } = await maintConn();
  const w: PromiseLike<unknown>[] = [];
  plan(db, w, user, view, a);
  // Every write of the action in one round trip, one transaction.
  await batch(w);
}

/** Collects the writes for one action in `w`. Throws ActionError when it does not fit the repair's state. */
function plan(db: AnyDb, w: PromiseLike<unknown>[], user: CurrentUser, view: RepairView, a: RepairAction): void {
  const id = view.id;
  const now = Date.now();
  const at = new Date(now);
  const cur = view.steps[view.currentStep - 1];
  const open = view.status === "in_progress";
  const touch = (extra: Partial<typeof t.mntRepairs.$inferInsert> = {}) => db.update(t.mntRepairs).set({ ...extra, updatedAt: at }).where(eq(t.mntRepairs.id, id));
  const spent = (s: StepView) => s.activeSeconds + (s.startedAt !== null && s.doneAt === null ? Math.round(activeMs(s.startedAt, now, view.pauses) / 1000) : 0);

  if (a.type === "discrepancy") {
    w.push(db.insert(t.mntDiscrepancies).values({ id: crypto.randomUUID(), repairId: id, step: view.status === "complete" ? null : view.currentStep, text: a.text, userId: user.id }));
    w.push(touch({ discrepancies: view.discrepancies + 1 }));
    return;
  }
  if (view.status === "complete") throw new ActionError("This repair is complete.");
  if (a.type === "pause") {
    if (!open) throw new ActionError("The repair is not running.");
    w.push(touch({ status: "paused", pauses: [...view.pauses, { from: now, to: null }] }));
    return;
  }
  if (a.type === "resume") {
    if (view.status !== "paused") return;
    const pauses: Pause[] = view.pauses.map((p) => (p.to === null ? { ...p, to: now } : p));
    w.push(touch({ status: "in_progress", pauses }));
    return;
  }
  if (!open) throw new ActionError("Resume the repair first.");

  if (a.type === "lockout") {
    if (cur.kind !== "lockout") throw new ActionError("Lock-out points are confirmed at the lock-out step.");
    w.push(db
      .update(t.mntLockoutPoints)
      .set({ confirmedAt: at, confirmedBy: user.name })
      .where(and(eq(t.mntLockoutPoints.repairId, id), eq(t.mntLockoutPoints.point, a.point))));
    w.push(touch());
    return;
  }
  if (a.type === "readings") {
    if (cur.kind !== "readings") throw new ActionError("Readings are recorded at the Find the cause step.");
    const data = { ps3: a.ps3, gauge: a.gauge, match: ps3Pattern(a.ps3, a.gauge) };
    w.push(db.update(t.mntRepairSteps).set({ data }).where(and(eq(t.mntRepairSteps.repairId, id), eq(t.mntRepairSteps.n, cur.n))));
    w.push(touch());
    return;
  }
  if (a.type === "back") {
    if (a.step !== view.currentStep - 1 || a.step < 1) throw new ActionError("You can go back one step at a time.");
    const prev = view.steps[a.step - 1];
    w.push(db.update(t.mntRepairSteps).set({ activeSeconds: spent(cur), startedAt: null }).where(and(eq(t.mntRepairSteps.repairId, id), eq(t.mntRepairSteps.n, cur.n))));
    w.push(db.update(t.mntRepairSteps).set({ doneAt: null, startedAt: at, redone: true }).where(and(eq(t.mntRepairSteps.repairId, id), eq(t.mntRepairSteps.n, prev.n))));
    const deviations = view.steps.filter((s) => s.redone || s.n === prev.n).length;
    w.push(touch({ currentStep: a.step, stepsDone: view.steps.filter((s) => s.doneAt !== null).length - 1, deviations }));
    return;
  }
  // next
  if (a.step !== view.currentStep) throw new ActionError("That step is not the current one.");
  if (cur.kind === "lockout" && view.lockout.some((p) => p.confirmedAt === null)) throw new ActionError("Confirm every lock-out point first.");
  if (cur.kind === "readings" && !cur.readings) throw new ActionError("Record both readings first.");
  const seconds = spent(cur);
  w.push(db.update(t.mntRepairSteps).set({ doneAt: at, activeSeconds: seconds }).where(and(eq(t.mntRepairSteps.repairId, id), eq(t.mntRepairSteps.n, cur.n))));
  const stepsDone = view.steps.filter((s) => s.doneAt !== null).length + 1;
  if (cur.n < view.steps.length) {
    w.push(db.update(t.mntRepairSteps).set({ startedAt: at }).where(and(eq(t.mntRepairSteps.repairId, id), eq(t.mntRepairSteps.n, cur.n + 1))));
    w.push(touch({ currentStep: cur.n + 1, stepsDone }));
    return;
  }
  // The last step: the repair is complete.
  const match = view.steps.find((s) => s.kind === "readings")?.readings?.match === true;
  const repairStep = view.steps[REPAIR_STEP - 1];
  w.push(touch({
    status: "complete",
    endedAt: at,
    stepsDone,
    lineDownSeconds: Math.round((now - view.andonAt) / 1000),
    repairSeconds: repairStep ? repairStep.activeSeconds : null,
    visits: 1,
    cause: match ? "Pressure sensor PS-3" : "Not confirmed by the readings",
    summary: match ? "PS-3 sensor" : view.fault.code,
    partUsed: match ? "1 × PS-3 from B-14" : null,
    clips: view.steps.length,
  }));
}

// ---------- the Technician home ----------

export interface MaintTechHome {
  greeting: string;
  sub: string;
  scenario: { asset: string; unit: string; fault: string; faultLabel: string; guide: string; steps: number; lockoutPoints: number };
  today: { total: number; complete: number };
  ftf: { first: number; of: number };
  avgRepairSeconds: number | null;
  faultMedianSeconds: number | null;
  lockout: { all: number; of: number };
  assigned: { id: string; title: string; status: RepairStatus; stepsDone: number; steps: number; line: string; startedAt: number | null; updatedAt: number }[];
  recent: { id: string; linked: boolean; endedAt: number; title: string; repairSeconds: number | null; visits: number }[];
  hint: Hint | null;
  guide: { revision: string; changedSinceLast: boolean };
}

export async function maintTechHome(user: CurrentUser, now = Date.now()): Promise<MaintTechHome> {
  const db = await maintDb();
  const since8w = new Date(now - 56 * DAY);
  const [mine, assets, faults, [guide], defs, hints, faultDone] = await Promise.all([
    db.select().from(t.mntRepairs).where(eq(t.mntRepairs.userId, user.id)).orderBy(desc(t.mntRepairs.andonAt)),
    db.select().from(t.mntAssets),
    db.select().from(t.mntFaults),
    db.select().from(t.mntGuides).where(eq(t.mntGuides.id, SCENARIO.guideId)),
    db.select().from(t.mntGuideSteps).where(eq(t.mntGuideSteps.guideId, SCENARIO.guideId)).orderBy(asc(t.mntGuideSteps.n)),
    hintsFor(db, SCENARIO.assetId, SCENARIO.faultCode),
    db.select({ s: t.mntRepairs.repairSeconds }).from(t.mntRepairs).where(and(eq(t.mntRepairs.faultCode, SCENARIO.faultCode), eq(t.mntRepairs.status, "complete"))),
  ]);
  const asset = new Map(assets.map((a) => [a.id, a]));
  const fault = new Map(faults.map((f) => [f.code, f]));
  const scen = asset.get(SCENARIO.assetId);
  const scenFault = fault.get(SCENARIO.faultCode);
  const today = plantDay(now);
  const done = mine.filter((r) => r.status === "complete" && r.endedAt);
  const recent8w = done.filter((r) => r.endedAt! >= since8w);
  const last20 = done.slice(0, 20);
  const points = last20.length
    ? await db.select({ repairId: t.mntLockoutPoints.repairId, confirmedAt: t.mntLockoutPoints.confirmedAt }).from(t.mntLockoutPoints).where(inArray(t.mntLockoutPoints.repairId, last20.map((r) => r.id)))
    : [];
  const allConfirmed = last20.filter((r) => {
    const ps = points.filter((p) => p.repairId === r.id);
    return ps.length > 0 && ps.every((p) => p.confirmedAt !== null);
  }).length;
  const open = mine.filter((r) => r.status !== "complete");
  const order = (s: string) => (s === "in_progress" ? 0 : s === "paused" ? 1 : 2);
  const title = (r: (typeof mine)[number]) => `Breakdown repair · ${asset.get(r.assetId)?.shortName ?? r.assetId}`;
  const stepName = (n: number) => defs.find((d) => d.n === n)?.title ?? `Step ${n}`;
  const repairs = recent8w.map((r) => r.repairSeconds).filter((s): s is number => s !== null);
  const hour = Math.floor(plantMinutes(now) / 60);
  const before = hints.find((h) => h.kind === "before_start");
  const lastStart = mine.find((r) => r.guideId === SCENARIO.guideId && r.status === "complete");

  return {
    greeting: hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening",
    sub: `${ROLE_LABEL[user.role]} · ${scen?.area ?? "Press shop"} · Shift ${shiftOf(now)}`,
    scenario: {
      asset: scen?.shortName ?? SCENARIO.assetId,
      unit: scen?.unit ?? "",
      fault: SCENARIO.faultCode,
      faultLabel: scenFault?.shortLabel ?? "",
      guide: guide ? `${guide.name}, rev ${guide.revision}` : "",
      steps: defs.length,
      lockoutPoints: defs.find((d) => d.kind === "lockout")?.points.length ?? 0,
    },
    today: {
      total: mine.filter((r) => plantDay(r.andonAt) === today).length,
      complete: mine.filter((r) => r.status === "complete" && plantDay(r.andonAt) === today).length,
    },
    ftf: { first: recent8w.filter((r) => r.visits === 1).length, of: recent8w.length },
    avgRepairSeconds: repairs.length ? repairs.reduce((a, b) => a + b, 0) / repairs.length : null,
    faultMedianSeconds: median(faultDone.map((x) => x.s).filter((s): s is number => s !== null)),
    lockout: { all: allConfirmed, of: last20.length },
    assigned: open
      .sort((a, b) => order(a.status) - order(b.status) || b.andonAt.getTime() - a.andonAt.getTime())
      .map((r) => ({
        id: r.id,
        title: title(r),
        status: r.status as RepairStatus,
        stepsDone: r.stepsDone,
        steps: defs.length,
        line: `${asset.get(r.assetId)?.unit || asset.get(r.assetId)?.shortName || ""} · ${r.workOrder} · step ${r.currentStep}: ${stepName(r.currentStep)}`,
        startedAt: ms(r.startedAt),
        updatedAt: r.updatedAt.getTime(),
      })),
    recent: done.slice(0, 6).map((r) => ({
      id: r.id,
      linked: r.guideId !== null,
      endedAt: r.endedAt!.getTime(),
      title: `${r.summary ?? r.faultCode} · ${asset.get(r.assetId)?.shortName ?? r.assetId}`,
      repairSeconds: r.repairSeconds,
      visits: r.visits,
    })),
    hint: before ? { lead: before.lead, text: before.text } : null,
    guide: { revision: guide?.revision ?? "", changedSinceLast: !!(guide && lastStart && guide.updatedAt > lastStart.andonAt) },
  };
}

// ---------- the Supervisor home ----------

export interface MaintSupervisorHome {
  /** When it was read: line-down times count from here. */
  now: number;
  running: {
    id: string;
    title: string;
    asset: string;
    stepsDone: number;
    steps: number;
    andonAt: number;
    line: string;
  }[];
  week: { complete: number; firstFix: number; lockoutAll: number; avgRepairSeconds: number | null };
  faultMedianSeconds: number | null;
  /** The AI line about the floor, when the scenario's breakdown is running. */
  floor: { lead: string; text: string } | null;
  alerts: { lead: string; text: string }[];
  recent: { id: string; endedAt: number; technician: string; assetFault: string; visits: number; repairSeconds: number | null; cause: string }[];
}

const ORDINAL = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th"}`;

/** Every technician's breakdowns: the ones running now and the last 7 days. Read-only. */
export async function maintSupervisorHome(now = Date.now()): Promise<MaintSupervisorHome> {
  const db = await maintDb();
  const since = new Date(now - 7 * DAY);
  const [open, done, assets, faults, defs, hints, faultDone, scenario90] = await Promise.all([
    db.select().from(t.mntRepairs).where(ne(t.mntRepairs.status, "complete")).orderBy(asc(t.mntRepairs.andonAt)),
    db.select().from(t.mntRepairs).where(and(eq(t.mntRepairs.status, "complete"), isNotNull(t.mntRepairs.endedAt), gte(t.mntRepairs.endedAt, since))).orderBy(desc(t.mntRepairs.endedAt)),
    db.select().from(t.mntAssets),
    db.select().from(t.mntFaults),
    db.select().from(t.mntGuideSteps).where(eq(t.mntGuideSteps.guideId, SCENARIO.guideId)).orderBy(asc(t.mntGuideSteps.n)),
    hintsFor(db, SCENARIO.assetId, SCENARIO.faultCode),
    db.select({ s: t.mntRepairs.repairSeconds }).from(t.mntRepairs).where(and(eq(t.mntRepairs.faultCode, SCENARIO.faultCode), eq(t.mntRepairs.status, "complete"))),
    db.select({ id: t.mntRepairs.id }).from(t.mntRepairs).where(and(eq(t.mntRepairs.assetId, SCENARIO.assetId), eq(t.mntRepairs.faultCode, SCENARIO.faultCode), gte(t.mntRepairs.andonAt, new Date(now - 90 * DAY)))),
  ]);
  const ids = [...open, ...done].map((r) => r.id);
  const points = ids.length ? await db.select({ repairId: t.mntLockoutPoints.repairId, confirmedAt: t.mntLockoutPoints.confirmedAt }).from(t.mntLockoutPoints).where(inArray(t.mntLockoutPoints.repairId, ids)) : [];
  const allConfirmed = (id: string) => {
    const ps = points.filter((p) => p.repairId === id);
    return ps.length > 0 && ps.every((p) => p.confirmedAt !== null);
  };
  const asset = new Map(assets.map((a) => [a.id, a]));
  const fault = new Map(faults.map((f) => [f.code, f]));
  const stepName = (n: number) => defs.find((d) => d.n === n)?.title ?? `Step ${n}`;
  const repairs = done.map((r) => r.repairSeconds).filter((s): s is number => s !== null);
  const scen = open.find((r) => r.assetId === SCENARIO.assetId && r.faultCode === SCENARIO.faultCode);
  const floor = hints.find((h) => h.kind === "floor");
  const alert = hints.find((h) => h.kind === "alert");
  const scenAsset = asset.get(SCENARIO.assetId);

  return {
    now,
    running: open.map((r) => {
      const a = asset.get(r.assetId);
      const ps = points.filter((p) => p.repairId === r.id);
      const lock = allConfirmed(r.id) ? "lock-out verified" : `lock-out ${ps.filter((p) => p.confirmedAt).length} of ${ps.length}`;
      return {
        id: r.id,
        title: [a?.shortName ?? r.assetId, a?.unit, r.faultCode].filter(Boolean).join(" · "),
        asset: a?.shortName ?? r.assetId,
        stepsDone: r.stepsDone,
        steps: defs.length,
        andonAt: r.andonAt.getTime(),
        line: `${r.technicianName ?? "Unassigned"} · ${r.status === "paused" ? "paused at " : ""}step ${r.currentStep}: ${stepName(r.currentStep)} · ${lock}`,
      };
    }),
    week: {
      complete: done.length,
      firstFix: done.filter((r) => r.visits === 1).length,
      lockoutAll: done.filter((r) => allConfirmed(r.id)).length,
      avgRepairSeconds: repairs.length ? repairs.reduce((a, b) => a + b, 0) / repairs.length : null,
    },
    faultMedianSeconds: median(faultDone.map((x) => x.s).filter((s): s is number => s !== null)),
    floor:
      scen && floor
        ? {
            lead: `${open.length} ${open.length === 1 ? floor.lead : floor.lead.replace("breakdown", "breakdowns")}`,
            text: `${scenAsset?.shortName ?? SCENARIO.assetId} is down with ${SCENARIO.faultCode}; the technician is at step ${scen.currentStep}, ${stepName(scen.currentStep).toLowerCase()}. ${floor.text}`,
          }
        : null,
    alerts:
      alert && scenario90.length >= 2
        ? [{ lead: alert.lead, text: `${alert.text}: ${ORDINAL(scenario90.length)} time in 90 days.` }]
        : [],
    recent: done.map((r) => ({
      id: r.id,
      endedAt: r.endedAt!.getTime(),
      technician: r.technicianName ?? "Unassigned",
      assetFault: `${asset.get(r.assetId)?.shortName ?? r.assetId} · ${r.guideId ? r.faultCode : (fault.get(r.faultCode)?.shortLabel ?? r.faultCode)}`,
      visits: r.visits,
      repairSeconds: r.repairSeconds,
      cause: r.cause ?? "—",
    })),
  };
}

/** The Technician's finished repairs, newest first. */
export async function pastRepairs(user: CurrentUser) {
  const db = await maintDb();
  const [rows, assets, faults] = await Promise.all([
    db
      .select()
      .from(t.mntRepairs)
      .where(and(eq(t.mntRepairs.userId, user.id), eq(t.mntRepairs.status, "complete")))
      .orderBy(desc(t.mntRepairs.endedAt)),
    db.select().from(t.mntAssets),
    db.select().from(t.mntFaults),
  ]);
  const asset = new Map(assets.map((a) => [a.id, a]));
  const fault = new Map(faults.map((f) => [f.code, f]));
  return rows.map((r) => ({
    id: r.id,
    linked: r.guideId !== null,
    workOrder: r.workOrder,
    endedAt: r.endedAt!.getTime(),
    asset: asset.get(r.assetId)?.shortName ?? r.assetId,
    fault: `${r.faultCode} · ${fault.get(r.faultCode)?.shortLabel ?? ""}`,
    cause: r.cause ?? "—",
    visits: r.visits,
    repairSeconds: r.repairSeconds,
    lineDownSeconds: r.lineDownSeconds,
  }));
}
