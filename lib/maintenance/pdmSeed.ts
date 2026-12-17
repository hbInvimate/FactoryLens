// Demo Predictive maintenance data (docs/maintenance/pdm, screen 01), relative to `now`, only for HU-1, HU-2, HU-3,
// AL-1 and AL-2: the 12 checksheets (reference data, lib/maintenance/pdmChecklists.ts), 14 sensors with 14 days of
// readings each, and the tickets: 2 alarms and 5 warnings assigned to one Maintenance Technician, 7 closed in the last
// 30 days, and 11 older closed cooling-water tickets behind "What usually causes this" (screen 03).
// Tickets and readings are is_sample: Reset demo deletes and adds them again. Sensors and checksheets stay.
import { eq } from "drizzle-orm";
import type { AnyDb } from "@/db/client";
import * as t from "@/db/schema";
import { answersFor, insertChunks, questionsOf } from "./demoAnswers";
import { ensurePdmChecklists } from "./pdmChecklists";

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

type Person = { id: string; name: string };
type Sensor = typeof t.mntPdmSensors.$inferInsert;

const H2O = { measures: "Cooling water flow", unit: "L/min", direction: "low", warningLevel: 6, alarmLevel: 4, checklistId: "pdm-al-h2o", alarmTitle: "Cooling water flow low" } as const;
const VS_BASE = "% vs baseline";

/** The sensors: on the presses by machine, on the lines by station and gun / robot. */
const SENSORS: Sensor[] = [
  { id: "vib-hu2-p1", code: "VIB-HU2-P1", assetId: "hu-2", point: "main pump bearing", measures: "Pump vibration", unit: "mm/s", warningLevel: 4.5, alarmLevel: 7.1, checklistId: "pdm-hu-vib", alarmTitle: "Pump vibration high" },
  { id: "flw-al1-r31", code: "FLW-AL1-R31", assetId: "al-1", station: "ST-30", point: "gun R31", ...H2O },
  { id: "tmp-hu3", code: "TMP-HU3-T1", assetId: "hu-3", point: "oil tank", measures: "Oil temperature", unit: "°C", warningLevel: 55, alarmLevel: 60, checklistId: "pdm-hu-tmp", alarmTitle: "Oil temperature high" },
  { id: "dp-hu1", code: "DP-HU1-F1", assetId: "hu-1", point: "return filter", measures: "Filter pressure drop", unit: "bar", warningLevel: 2.5, alarmLevel: 3.5, alarmText: "3.5 bar (bypass)", checklistId: "pdm-hu-dp", alarmTitle: "Filter ΔP high" },
  { id: "exp-al2-r22", code: "EXP-AL2-R22", assetId: "al-2", station: "ST-20", point: "gun R22", measures: "Weld expulsion", unit: "%", warningLevel: 3, alarmLevel: 6, warningText: "3%", alarmText: "6% of welds", checklistId: "pdm-al-exp", alarmTitle: "Weld expulsion rate high" },
  { id: "j2-al1-r21", code: "J2-AL1-R21", assetId: "al-1", station: "ST-20", point: "robot R21", measures: "Robot J2 gearbox torque", unit: VS_BASE, warningLevel: 15, alarmLevel: 25, checklistId: "pdm-al-j2", alarmTitle: "Robot J2 gearbox torque rising" },
  { id: "amp-hu2", code: "AMP-HU2-M1", assetId: "hu-2", point: "pump motor", measures: "Pump motor current", unit: VS_BASE, warningLevel: 15, alarmLevel: 25, checklistId: "pdm-hu-amp", alarmTitle: "Pump motor current high" },
  { id: "tmp-hu1", code: "TMP-HU1-T1", assetId: "hu-1", point: "oil tank", measures: "Oil temperature", unit: "°C", warningLevel: 55, alarmLevel: 60, checklistId: "pdm-hu-tmp", alarmTitle: "Oil temperature high" },
  { id: "flw-al2-r32", code: "FLW-AL2-R32", assetId: "al-2", station: "ST-30", point: "R32", ...H2O },
  { id: "amp-hu3", code: "AMP-HU3-M1", assetId: "hu-3", point: "pump motor", measures: "Pump motor current", unit: VS_BASE, warningLevel: 15, alarmLevel: 25, checklistId: "pdm-hu-amp", alarmTitle: "Pump motor current high" },
  { id: "air-al1-st10", code: "AIR-AL1-ST10", assetId: "al-1", station: "ST-10", point: "", measures: "Clamp air consumption", unit: VS_BASE, warningLevel: 20, alarmLevel: 40, checklistId: "pdm-al-air", alarmTitle: "Clamp air consumption high" },
  { id: "dp-hu2", code: "DP-HU2-F1", assetId: "hu-2", point: "return filter", measures: "Filter pressure drop", unit: "bar", warningLevel: 2.5, alarmLevel: 3.5, alarmText: "3.5 bar (bypass)", checklistId: "pdm-hu-dp", alarmTitle: "Filter ΔP high" },
  { id: "res-al2-r21", code: "RES-AL2-R21", assetId: "al-2", station: "ST-20", point: "R21", measures: "Secondary resistance", unit: VS_BASE, warningLevel: 20, alarmLevel: 35, checklistId: "pdm-al-res", alarmTitle: "Secondary resistance rising" },
  { id: "prs-hu1", code: "PRS-HU1-P1", assetId: "hu-1", point: "pressure transducer", measures: "Time to full tonnage", unit: VS_BASE, warningLevel: 10, alarmLevel: 20, checklistId: "pdm-hu-prs", alarmTitle: "Slow pressure build-up" },
];
/** A second technician's own warning (in tests, for the close test). */
const SECOND_SENSOR: Sensor = { id: "flw-al2-r22", code: "FLW-AL2-R22", assetId: "al-2", station: "ST-20", point: "gun R22", ...H2O };

/**
 * 14 days of readings every 6 hours, from `from` to `to` (the last one exactly `to`). `bend`: where the change starts,
 * 0 = steadily over 14 days, 0.7 = flat, then the last 30% of the time.
 */
function series(sensorId: string, now: number, from: number, to: number, bend = 0) {
  const n = 14 * 4;
  return Array.from({ length: n + 1 }, (_, i) => {
    const f = Math.max(0, (i / n - bend) / (1 - bend));
    const wobble = i < n ? Math.sin(i * 1.7) * Math.abs(to - from) * 0.03 : 0;
    return { sensorId, at: new Date(now - (n - i) * 6 * HOUR), value: Math.round((from + (to - from) * f + wobble) * 100) / 100, isSample: true };
  });
}

/** The readings of each sensor: where it started 14 days ago, where it is now, and when it began to move. */
const TRENDS: [string, number, number, number?][] = [
  ["vib-hu2-p1", 2.8, 7.4],
  ["flw-al1-r31", 7.6, 3.6, 0.55],
  ["tmp-hu3", 48, 57, 0.85],
  ["dp-hu1", 1.1, 2.8, 0.75],
  ["exp-al2-r22", 1.2, 4.1, 0.8],
  ["j2-al1-r21", 4, 17],
  ["amp-hu2", 6, 16, 0.6],
  // Closed: back to normal after the fix.
  ["tmp-hu1", 49, 47],
  ["flw-al2-r32", 7.4, 7.6],
  ["amp-hu3", 3, 1],
  ["air-al1-st10", 6, 2],
  ["dp-hu2", 0.9, 1],
  ["res-al2-r21", 4, 3],
  ["prs-hu1", 3, 2],
];

/** Closed in the last 30 days (screen 01): sensor, days ago closed, cause, what was done. */
const CLOSED: [number, string, number, string, string][] = [
  [299, "tmp-hu1", 8, "Dirty cooler fins", "Cooler fins cleaned · 49 °C after 30 min"],
  [296, "flw-al2-r32", 10, "Kinked or crushed hose", "Kinked hose replaced · 7.6 L/min"],
  [294, "amp-hu3", 13, "Worn coupling insert", "Coupling insert replaced · current back to baseline"],
  [291, "air-al1-st10", 16, "Leaking push-in fittings", "2 leaking fittings fixed · −24% air"],
  [288, "dp-hu2", 19, "Clogged return filter", "Element replaced · lab sample normal"],
  [285, "res-al2-r21", 22, "Frayed shunt", "Shunt replaced · +3% vs baseline"],
  [281, "prs-hu1", 26, "Relief valve set low", "Relief valve reset · cycle time normal"],
];

/** Older cooling-water tickets, closed 1 to 11 months ago: "What usually causes this" on screen 03. */
const OLDER_H2O: [string, number][] = [
  ["Kinked or crushed hose", 5],
  ["Blocked strainer / scale", 3],
  ["Leaking quick coupling", 2],
  ["Water chiller problem (all guns low)", 1],
];

/** Writes the checksheets and the sensors; adds no tickets or readings. Safe to run again. */
export async function ensurePdmReference(db: AnyDb, withSecond = false): Promise<void> {
  await ensurePdmChecklists(db);
  const sensors = [...SENSORS, ...(withSecond ? [SECOND_SENSOR] : [])].map((s) => ({ ...s, isSample: true }));
  for (const s of sensors) await db.insert(t.mntPdmSensors).values(s).onConflictDoUpdate({ target: t.mntPdmSensors.id, set: s });
}

/** The demo PdM tickets and readings, for `tech` (and one for `second`). Does nothing if demo tickets are there. */
export async function seedPdmDemo(db: AnyDb, tech: Person, now = Date.now(), second?: Person): Promise<{ added: number; readings: number; skipped: boolean }> {
  await ensurePdmReference(db, !!second);
  const [has] = await db.select({ id: t.mntPdmTickets.id }).from(t.mntPdmTickets).where(eq(t.mntPdmTickets.isSample, true)).limit(1);
  if (has) return { added: 0, readings: 0, skipped: true };

  const sensor = (id: string) => [...SENSORS, SECOND_SENSOR].find((s) => s.id === id)!;
  type Ticket = typeof t.mntPdmTickets.$inferInsert;
  const row = (no: number, sensorId: string, o: Partial<Ticket> & { raisedAt: Date; level: "warning" | "alarm"; valueAtRaise: number }): Ticket => {
    const s = sensor(sensorId);
    return {
      id: `pdm-demo-${no}`,
      ticketNo: `PDM-${no}`,
      sensorId,
      assetId: s.assetId,
      station: s.station ?? null,
      checklistId: s.checklistId,
      title: s.alarmTitle,
      status: "open",
      isSample: true,
      createdAt: o.raisedAt,
      updatedAt: new Date(now),
      ...o,
    };
  };
  const mine = { userId: tech.id, technicianName: tech.name, assignedAt: new Date(now - 10 * MIN) };
  const tickets: Ticket[] = [
    // Alarms: act now. PDM-311 is the newest.
    row(311, "vib-hu2-p1", { ...mine, level: "alarm", valueAtRaise: 7.2, raisedAt: new Date(now - 20 * MIN) }),
    row(309, "flw-al1-r31", { ...mine, level: "alarm", valueAtRaise: 3.9, raisedAt: new Date(now - 50 * MIN) }),
    // Warnings: plan within 7 days.
    row(307, "tmp-hu3", { ...mine, level: "warning", valueAtRaise: 55.4, raisedAt: new Date(now - 2 * DAY) }),
    row(305, "dp-hu1", { ...mine, level: "warning", valueAtRaise: 2.6, raisedAt: new Date(now - 3 * DAY) }),
    row(304, "exp-al2-r22", { ...mine, level: "warning", valueAtRaise: 3.2, raisedAt: new Date(now - 3 * DAY - 6 * HOUR) }),
    row(302, "j2-al1-r21", { ...mine, level: "warning", valueAtRaise: 15.3, raisedAt: new Date(now - 4 * DAY) }),
    row(300, "amp-hu2", { ...mine, level: "warning", valueAtRaise: 15.2, raisedAt: new Date(now - 5 * DAY) }),
    ...(second ? [row(312, "flw-al2-r22", { userId: second.id, technicianName: second.name, level: "warning", valueAtRaise: 5.6, raisedAt: new Date(now - DAY) })] : []),
  ];
  const PEOPLE = ["A. Kumar", "J. Silva", "R. Okafor", "L. Chen"];
  const closedRow = (no: number, sensorId: string, closedAgo: number, cause: string, outcome: string, i: number): Ticket => {
    const closedAt = new Date(now - closedAgo * DAY);
    const s = sensor(sensorId);
    return row(no, sensorId, {
      level: i % 3 === 0 ? "alarm" : "warning",
      valueAtRaise: s.direction === "low" ? s.warningLevel - 0.5 : s.warningLevel * 1.05,
      raisedAt: new Date(closedAt.getTime() - (1 + (i % 3)) * DAY),
      userId: null,
      technicianName: PEOPLE[i % PEOPLE.length],
      status: "closed",
      currentStep: 5,
      stepsDone: 5,
      startedAt: new Date(closedAt.getTime() - 3 * HOUR),
      closedAt,
      durationSeconds: (40 + ((i * 17) % 80)) * 60,
      cause,
      outcome,
    });
  };
  CLOSED.forEach(([no, sensorId, ago, cause, outcome], i) => tickets.push(closedRow(no, sensorId, ago, cause, outcome, i)));
  let no = 279;
  let ago = 40;
  for (const [cause, n] of OLDER_H2O) {
    for (let k = 0; k < n; k++) {
      tickets.push(closedRow(no, k % 2 ? "flw-al1-r31" : "flw-al2-r32", ago, cause, `${cause.split(" (")[0]} fixed`, no));
      no -= 3;
      ago += 27;
    }
  }

  const readings = [
    ...TRENDS.flatMap(([id, from, to, bend]) => series(id, now, from, to, bend ?? 0)),
    ...(second ? series("flw-al2-r22", now, 7.5, 5.4, 0.6) : []),
  ];
  await db.insert(t.mntPdmTickets).values(tickets);
  // The answers of the tickets closed in the last 30 days (Compliance ring): all passed, except one on PDM-291.
  const recent = tickets.filter((x) => x.status === "closed" && (x.closedAt as Date).getTime() >= now - 30 * DAY);
  const questions = await questionsOf(db, [...new Set(recent.map((x) => x.checklistId))]);
  const answers = recent.flatMap((x) => answersFor(x.id!, questions.filter((q) => q.checklistId === x.checklistId), x.closedAt as Date, x.ticketNo === "PDM-291"));
  await insertChunks(answers, (c) => db.insert(t.mntPdmAnswers).values(c));
  await db.insert(t.mntPdmReadings).values(readings).onConflictDoNothing();
  return { added: tickets.length, readings: readings.length, skipped: false };
}

/** Removes the demo PdM tickets (with their answers) and readings. Sensors and checksheets stay. */
export async function clearPdmDemo(db: AnyDb): Promise<number> {
  await db.delete(t.mntPdmReadings).where(eq(t.mntPdmReadings.isSample, true));
  const gone = await db.delete(t.mntPdmTickets).where(eq(t.mntPdmTickets.isSample, true)).returning({ id: t.mntPdmTickets.id });
  return gone.length;
}
