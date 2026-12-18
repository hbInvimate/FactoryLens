// The demo top-up, like a plant that keeps running: run when a Maintenance Technician page loads with Show demo data
// ON (at most once a minute) and every 15 minutes by the Vercel cron (app/api/cron/demo-topup). Only rows marked demo
// are touched, and only on HU-1, HU-2, HU-3, AL-1 and AL-2. A lock row (mnt_demo_locks) keeps two runs apart.
//   1. PdM: a new reading for every demo sensor every 2 hours since its last one. A reading that crosses a level
//      raises a ticket (or turns an open warning into an alarm).
//   2. The demo technician's open demo tickets are refilled up to the targets below, with new tickets "raised just
//      now" / "due today": Breakdown 3, TPM 4, PM 2 due today + 2 past due, PdM 2 alarms + 5 warnings.
// Breakdown refills are E-217 on the presses: it is the only fault with a repair guide, which Start needs.
import "server-only";
import { and, eq, inArray, like, lt, ne, sql } from "drizzle-orm";
import type { AnyDb } from "@/db/client";
import * as t from "@/db/schema";
import { fromPlantLocal, plantDay, shiftOf } from "@/lib/shifts";
import type { CurrentUser } from "@/lib/auth/server";
import { showDemo } from "@/lib/demo";
import { demoPeople } from "./demo";
import { maintDb } from "./server";
import { ticketRow } from "./seed";

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const LOCK = "demo-topup";
const LOCK_MS = 2 * MIN;
const READING_EVERY = 2 * HOUR;

export const DEMO_TARGETS = { breakdown: 3, tpm: 4, pmToday: 2, pmPastDue: 2, pdmAlarm: 2, pdmWarning: 5 } as const;
const MACHINES = ["hu-1", "hu-2", "hu-3", "al-1", "al-2"] as const;
const PRESSES = ["hu-1", "hu-2", "hu-3"] as const;
const OPEN_REPAIR = ["not_started", "in_progress", "paused"];

export interface TopUpResult {
  ran: boolean;
  readings: number;
  added: { breakdown: number; tpm: number; pm: number; pdm: number };
}
const NOTHING: TopUpResult = { ran: false, readings: 0, added: { breakdown: 0, tpm: 0, pm: 0, pdm: 0 } };

/** A steady pseudo-random number in [-1, 1] for a key, so the same reading is the same on every run. */
function noise(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  return ((h >>> 0) % 2001) / 1000 - 1;
}

/** Takes the lock if it is free (and the last run is older than `minGapMs`). */
async function lock(db: AnyDb, now: number, minGapMs: number): Promise<boolean> {
  if (minGapMs > 0) {
    const [r] = await db.select({ last: t.mntDemoLocks.lastRunAt }).from(t.mntDemoLocks).where(eq(t.mntDemoLocks.name, LOCK));
    if (r?.last && now - r.last.getTime() < minGapMs) return false;
  }
  const until = new Date(now + LOCK_MS);
  const got = await db
    .insert(t.mntDemoLocks)
    .values({ name: LOCK, lockedUntil: until })
    .onConflictDoUpdate({ target: t.mntDemoLocks.name, set: { lockedUntil: until }, setWhere: lt(t.mntDemoLocks.lockedUntil, new Date(now)) })
    .returning({ name: t.mntDemoLocks.name });
  return got.length > 0;
}

async function unlock(db: AnyDb, now: number): Promise<void> {
  await db.update(t.mntDemoLocks).set({ lockedUntil: new Date(now), lastRunAt: new Date(now) }).where(eq(t.mntDemoLocks.name, LOCK));
}

/** The next number after the highest "<prefix>-<n>" in a column. */
async function nextNumber(db: AnyDb, column: typeof t.mntTpmTickets.ticketNo | typeof t.mntPmTickets.ticketNo | typeof t.mntPdmTickets.ticketNo | typeof t.mntRepairs.workOrder, prefix: string): Promise<number> {
  const rows = await db.select({ no: column }).from(column.table).where(like(column, `${prefix}-%`));
  return rows.reduce((m, r) => Math.max(m, Number(String(r.no).slice(prefix.length + 1)) || 0), 0) + 1;
}

type Sensor = typeof t.mntPdmSensors.$inferSelect;
type Person = { id: string; name: string };

const RANK = { normal: 0, warning: 1, alarm: 2 } as const;
const zone = (s: Sensor, v: number): "normal" | "warning" | "alarm" => {
  const past = (level: number) => (s.direction === "low" ? v <= level : v >= level);
  return past(s.alarmLevel) ? "alarm" : past(s.warningLevel) ? "warning" : "normal";
};

/** A reading that sits in a zone: normal (well clear of warning), warning (between the levels) or alarm (past it). */
function valueIn(s: Sensor, z: "normal" | "warning" | "alarm", key: string): number {
  const span = Math.abs(s.alarmLevel - s.warningLevel) || 1;
  const dir = s.direction === "low" ? -1 : 1;
  const at = z === "alarm" ? s.alarmLevel + dir * span * (0.1 + 0.1 * Math.abs(noise(key))) : z === "warning" ? s.warningLevel + dir * span * (0.3 + 0.3 * Math.abs(noise(key))) : s.warningLevel - dir * span * (0.8 + 0.3 * Math.abs(noise(key)));
  return Math.round(at * 100) / 100;
}

async function newPdmTicket(db: AnyDb, s: Sensor, level: "warning" | "alarm", value: number, at: Date, tech: Person): Promise<void> {
  const no = await nextNumber(db, t.mntPdmTickets.ticketNo, "PDM");
  await db.insert(t.mntPdmTickets).values({
    id: `pdm-demo-${no}`,
    ticketNo: `PDM-${no}`,
    sensorId: s.id,
    assetId: s.assetId,
    station: s.station,
    checklistId: s.checklistId,
    title: s.alarmTitle,
    level,
    valueAtRaise: value,
    raisedAt: at,
    userId: tech.id,
    technicianName: tech.name,
    assignedAt: at,
    isSample: true,
    createdAt: at,
    updatedAt: at,
  });
}

/** 1. New readings every 2 hours for the demo sensors; a crossing raises a ticket or turns a warning into an alarm. */
async function pdmReadings(db: AnyDb, tech: Person, now: number): Promise<{ readings: number; raised: number }> {
  const sensors = await db.select().from(t.mntPdmSensors).where(and(eq(t.mntPdmSensors.isSample, true), inArray(t.mntPdmSensors.assetId, [...MACHINES])));
  if (!sensors.length) return { readings: 0, raised: 0 };
  const [lasts, open] = await Promise.all([
    db
      .select({ sensorId: t.mntPdmReadings.sensorId, at: sql<Date>`max(${t.mntPdmReadings.at})`.mapWith((v) => new Date(v)) })
      .from(t.mntPdmReadings)
      .where(inArray(t.mntPdmReadings.sensorId, sensors.map((s) => s.id)))
      .groupBy(t.mntPdmReadings.sensorId),
    db.select().from(t.mntPdmTickets).where(and(eq(t.mntPdmTickets.isSample, true), ne(t.mntPdmTickets.status, "closed"))),
  ]);
  let readings = 0;
  let raised = 0;
  for (const s of sensors) {
    const last = lasts.find((l) => l.sensorId === s.id)?.at;
    const [lastRow] = last ? await db.select({ value: t.mntPdmReadings.value }).from(t.mntPdmReadings).where(and(eq(t.mntPdmReadings.sensorId, s.id), eq(t.mntPdmReadings.at, last))) : [];
    let at = Math.max(last ? last.getTime() + READING_EVERY : now - 14 * DAY, now - 14 * DAY);
    let value = lastRow?.value ?? valueIn(s, "normal", s.id);
    const ticket = open.find((r) => r.sensorId === s.id);
    const rows: (typeof t.mntPdmReadings.$inferInsert)[] = [];
    const span = Math.abs(s.alarmLevel - s.warningLevel) || 1;
    for (; at <= now; at += READING_EVERY) {
      const prev = value;
      // With an open ticket the reading stays where it is (the fault is still there); without one it settles back
      // towards normal. A small wobble either way.
      const settle = ticket ? 0 : (valueIn(s, "normal", `${s.id}-mid`) - value) * 0.15;
      value = Math.round((value + settle + noise(`${s.id}-${at}`) * span * 0.03) * 100) / 100;
      if (ticket && zone(s, value) !== zone(s, prev)) value = prev; // keep an open ticket in its zone
      rows.push({ sensorId: s.id, at: new Date(at), value, isSample: true });
      const before = zone(s, prev);
      const after = zone(s, value);
      // Only a reading that gets worse raises a ticket; one recovering towards normal does not.
      if (RANK[after] > RANK[before]) {
        if (!ticket) {
          await newPdmTicket(db, s, after === "alarm" ? "alarm" : "warning", value, new Date(at), tech);
          raised++;
        } else if (ticket.level === "warning" && after === "alarm") {
          await db.update(t.mntPdmTickets).set({ level: "alarm", updatedAt: new Date(at) }).where(eq(t.mntPdmTickets.id, ticket.id));
        }
      }
    }
    if (rows.length) {
      await db.insert(t.mntPdmReadings).values(rows).onConflictDoNothing();
      readings += rows.length;
    }
  }
  return { readings, raised };
}

/** 2a. Breakdown: E-217 tickets on the presses, raised just now. */
async function refillBreakdown(db: AnyDb, tech: Person, now: number): Promise<number> {
  const open = await db
    .select({ assetId: t.mntRepairs.assetId })
    .from(t.mntRepairs)
    .where(and(eq(t.mntRepairs.isSample, true), eq(t.mntRepairs.userId, tech.id), inArray(t.mntRepairs.status, OPEN_REPAIR)));
  let need = DEMO_TARGETS.breakdown - open.length;
  if (need <= 0) return 0;
  let no = await nextNumber(db, t.mntRepairs.workOrder, "WO-DEMO");
  const priorities = ["urgent", "high", "normal"];
  const rows = [];
  for (let i = 0; need > 0; i++, need--, no++) {
    const asset = PRESSES[(no + i) % PRESSES.length];
    const wo = `WO-DEMO-${String(no).padStart(3, "0")}`;
    rows.push(ticketRow(`mnt-demo-${String(no).padStart(3, "0")}`, wo, asset, priorities[no % priorities.length], tech, now - i * MIN));
  }
  await db.insert(t.mntRepairs).values(rows);
  return rows.length;
}

/** 2b. TPM: a ticket on a machine that has none open, raised just now in this shift. */
async function refillTpm(db: AnyDb, tech: Person, now: number): Promise<number> {
  const open = await db
    .select({ assetId: t.mntTpmTickets.assetId })
    .from(t.mntTpmTickets)
    .where(and(eq(t.mntTpmTickets.isSample, true), eq(t.mntTpmTickets.userId, tech.id), ne(t.mntTpmTickets.status, "closed")));
  let need = DEMO_TARGETS.tpm - open.length;
  if (need <= 0) return 0;
  const assets = await db.select().from(t.mntAssets).where(inArray(t.mntAssets.id, [...MACHINES]));
  const taken = new Set(open.map((r) => r.assetId));
  const order = [...MACHINES].sort((a, b) => Number(taken.has(a)) - Number(taken.has(b)));
  let no = await nextNumber(db, t.mntTpmTickets.ticketNo, "TPM");
  const rows: (typeof t.mntTpmTickets.$inferInsert)[] = [];
  for (let i = 0; need > 0; i++, need--, no++) {
    const id = order[i % order.length];
    const created = new Date(now - i * MIN);
    rows.push({
      id: `tpm-demo-${no}`,
      ticketNo: `TPM-${no}`,
      assetId: id,
      area: assets.find((a) => a.id === id)?.area ?? "Press shop",
      shift: shiftOf(created),
      checklistId: id.startsWith("hu") ? "tpm-hu" : "tpm-weld",
      userId: tech.id,
      technicianName: tech.name,
      status: "not_started",
      createdAt: created,
      isSample: true,
      updatedAt: created,
    });
  }
  await db.insert(t.mntTpmTickets).values(rows);
  return rows.length;
}

/** 2c. PM: tickets due today (with a slot later today) and past due, from plans with no open ticket. */
async function refillPm(db: AnyDb, tech: Person, now: number): Promise<number> {
  const open = await db
    .select()
    .from(t.mntPmTickets)
    .where(and(eq(t.mntPmTickets.isSample, true), eq(t.mntPmTickets.userId, tech.id), inArray(t.mntPmTickets.status, ["open", "in_progress", "paused"])));
  const today = plantDay(now);
  const dueToday = open.filter((r) => plantDay(r.dueAt) === today).length;
  const pastDue = open.filter((r) => plantDay(r.dueAt) < today).length;
  const wanted: ("today" | "past")[] = [
    ...Array(Math.max(0, DEMO_TARGETS.pmToday - dueToday)).fill("today"),
    ...Array(Math.max(0, DEMO_TARGETS.pmPastDue - pastDue)).fill("past"),
  ];
  if (!wanted.length) return 0;
  const plans = await db.select().from(t.mntPmPlans).where(and(eq(t.mntPmPlans.isSample, true), eq(t.mntPmPlans.active, true)));
  const assets = await db.select({ id: t.mntAssets.id, unit: t.mntAssets.unit, counter: t.mntAssets.hourCounter }).from(t.mntAssets);
  const unit = (id: string) => assets.find((a) => a.id === id)?.unit ?? "";
  const busy = new Set(open.map((r) => r.planId));
  const free = plans.filter((p) => !busy.has(p.id) && MACHINES.some((m) => unit(p.assetId) === unit(m)));
  const no = await nextNumber(db, t.mntPmTickets.ticketNo, "PM");
  const yesterday = new Date(Date.UTC(+today.slice(0, 4), +today.slice(5, 7) - 1, +today.slice(8, 10) - 1)).toISOString().slice(0, 10);
  const rows: (typeof t.mntPmTickets.$inferInsert)[] = [];
  // A slot in an hour, on the half hour; none when that would be tomorrow.
  const slot = new Date(Math.ceil((now + HOUR) / (30 * MIN)) * 30 * MIN);
  const slotToday = plantDay(slot) === today;
  const start = free.length ? no % free.length : 0;
  wanted.forEach((w, i) => {
    const p = free[(start + i) % Math.max(free.length, 1)];
    if (!p || rows.some((r) => r.planId === p.id)) return;
    const slotStart = slot;
    const counter = assets.find((a) => a.id === p.assetId)?.counter ?? null;
    rows.push({
      id: `pm-demo-${no + i}`,
      ticketNo: `PM-${no + i}`,
      planId: p.id,
      assetId: p.assetId,
      checklistId: p.checklistId,
      pmType: p.pmType,
      pmTypeLabel: p.pmTypeLabel,
      dueAt: w === "today" ? (slotToday ? slotStart : new Date(now)) : new Date(fromPlantLocal(yesterday, "08:00")),
      dueHours: p.intervalKind === "hours" && counter !== null ? Math.ceil(counter / 100) * 100 + 100 : null,
      counterHours: p.intervalKind === "hours" ? counter : null,
      ...(w === "today" && slotToday ? { slotStart, slotEnd: new Date(slotStart.getTime() + p.estimatedMinutes * MIN) } : {}),
      userId: tech.id,
      technicianName: tech.name,
      assignedAt: new Date(now),
      status: "open",
      isSample: true,
      createdAt: new Date(now - i * MIN),
      updatedAt: new Date(now),
    });
  });
  if (rows.length) await db.insert(t.mntPmTickets).values(rows);
  return rows.length;
}

/** 2d. PdM: an alarm or warning on a sensor with no open ticket: a reading past the level now, and its ticket. */
async function refillPdm(db: AnyDb, tech: Person, now: number): Promise<number> {
  const [sensors, open] = await Promise.all([
    db.select().from(t.mntPdmSensors).where(and(eq(t.mntPdmSensors.isSample, true), eq(t.mntPdmSensors.active, true), inArray(t.mntPdmSensors.assetId, [...MACHINES]))),
    db.select().from(t.mntPdmTickets).where(and(eq(t.mntPdmTickets.isSample, true), ne(t.mntPdmTickets.status, "closed"))),
  ]);
  const mine = open.filter((r) => r.userId === tech.id);
  const wanted: ("alarm" | "warning")[] = [
    ...Array(Math.max(0, DEMO_TARGETS.pdmAlarm - mine.filter((r) => r.level === "alarm").length)).fill("alarm"),
    ...Array(Math.max(0, DEMO_TARGETS.pdmWarning - mine.filter((r) => r.level === "warning").length)).fill("warning"),
  ];
  const busy = new Set(open.map((r) => r.sensorId));
  const free = sensors.filter((s) => !busy.has(s.id)).sort((a, b) => noise(`${a.id}-${plantDay(now)}`) - noise(`${b.id}-${plantDay(now)}`));
  let added = 0;
  for (const level of wanted) {
    const s = free.shift();
    if (!s) break;
    const at = new Date(now - added * MIN);
    const value = valueIn(s, level, `${s.id}-${now}`);
    await db.insert(t.mntPdmReadings).values({ sensorId: s.id, at, value, isSample: true }).onConflictDoNothing();
    await newPdmTicket(db, s, level, value, at, tech);
    added++;
  }
  return added;
}

/**
 * Runs the top-up if no other run holds the lock (and, for page loads, the last run is older than `minGapMs`).
 * Returns what it added. Never throws for "nothing to do": no demo technician, or the lock taken.
 */
export async function demoTopUp(db: AnyDb, { now = Date.now(), minGapMs = 0 }: { now?: number; minGapMs?: number } = {}): Promise<TopUpResult> {
  if (!(await lock(db, now, minGapMs))) return NOTHING;
  try {
    const { tech } = await demoPeople(db).catch(() => ({ tech: null }));
    if (!tech) return { ...NOTHING, ran: true };
    const pdm = await pdmReadings(db, tech, now);
    const added = {
      breakdown: await refillBreakdown(db, tech, now),
      tpm: await refillTpm(db, tech, now),
      pm: await refillPm(db, tech, now),
      pdm: pdm.raised + (await refillPdm(db, tech, now)),
    };
    return { ran: true, readings: pdm.readings, added };
  } finally {
    await unlock(db, Date.now());
  }
}

/**
 * On a Maintenance Technician page with Show demo data ON: the top-up, at most once a minute. A failure (for example
 * the lock table not migrated yet) is logged and the page carries on.
 */
export async function topUpOnPageLoad(user: CurrentUser): Promise<void> {
  try {
    if (!(await showDemo(user.id))) return;
    await demoTopUp(await maintDb(), { minGapMs: MIN });
  } catch (e) {
    console.error("Demo top-up skipped:", e instanceof Error ? e.message : e);
  }
}
