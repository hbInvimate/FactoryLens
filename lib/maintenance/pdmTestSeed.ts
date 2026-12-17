// In-memory test database only (FL_STORAGE=memory): the 12 PdM checksheets, three sensors with 14 days of readings and
// three open PdM tickets, so the e2e tests can open and close a ticket. Never written to Neon; the demo data for Neon
// and Reset demo is separate.
//   PDM-311 Hydraulic press HU-2 · Pump vibration high (alarm), for the first test technician
//   PDM-309 Assembly line AL-1 · ST-30 gun R31 · Cooling water flow low (alarm), for the first test technician
//   PDM-312 Assembly line AL-2 · ST-20 gun R22 · Cooling water flow low (warning), for the second one (the close test)
import type { AnyDb } from "@/db/client";
import * as t from "@/db/schema";
import { ensurePdmChecklists } from "./pdmChecklists";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

type Person = { id: string; name: string };

/** Readings every 6 hours for 14 days, from `from` to `to`, with a little wobble; the last one is exactly `to`. */
function series(sensorId: string, now: number, from: number, to: number) {
  const n = 14 * 4;
  return Array.from({ length: n + 1 }, (_, i) => ({
    sensorId,
    at: new Date(now - (n - i) * 6 * HOUR),
    // The last reading is exactly `to`.
    value: Math.round((from + ((to - from) * i) / n + (i < n ? Math.sin(i * 1.7) * Math.abs(to - from) * 0.03 : 0)) * 100) / 100,
    isSample: true,
  }));
}

export async function seedPdmTestTickets(db: AnyDb, tech: Person, second: Person | undefined, now = Date.now()): Promise<void> {
  await ensurePdmChecklists(db);
  const sensors: (typeof t.mntPdmSensors.$inferInsert)[] = [
    { id: "vib-hu2-p1", code: "VIB-HU2-P1", assetId: "hu-2", point: "main pump bearing", measures: "Pump vibration", unit: "mm/s", warningLevel: 4.5, alarmLevel: 7.1, checklistId: "pdm-hu-vib", alarmTitle: "Pump vibration high", isSample: true },
    { id: "flw-al1-r31", code: "FLW-AL1-R31", assetId: "al-1", station: "ST-30", point: "gun R31", measures: "Cooling water flow", unit: "L/min", direction: "low", warningLevel: 6, alarmLevel: 4, checklistId: "pdm-al-h2o", alarmTitle: "Cooling water flow low", isSample: true },
    { id: "flw-al2-r22", code: "FLW-AL2-R22", assetId: "al-2", station: "ST-20", point: "gun R22", measures: "Cooling water flow", unit: "L/min", direction: "low", warningLevel: 6, alarmLevel: 4, checklistId: "pdm-al-h2o", alarmTitle: "Cooling water flow low", isSample: true },
  ];
  await db.insert(t.mntPdmSensors).values(sensors).onConflictDoNothing();
  await db
    .insert(t.mntPdmReadings)
    .values([...series("vib-hu2-p1", now, 2.8, 7.4), ...series("flw-al1-r31", now, 7.6, 3.6), ...series("flw-al2-r22", now, 7.5, 5.4)])
    .onConflictDoNothing();
  const ticket = (no: number, sensor: (typeof sensors)[number], level: "warning" | "alarm", value: number, ago: number, who: Person) => ({
    id: `pdm-test-${no}`,
    ticketNo: `PDM-${no}`,
    sensorId: sensor.id,
    assetId: sensor.assetId,
    station: sensor.station ?? null,
    checklistId: sensor.checklistId,
    title: sensor.alarmTitle,
    level,
    valueAtRaise: value,
    raisedAt: new Date(now - ago),
    userId: who.id,
    technicianName: who.name,
    assignedAt: new Date(now - ago),
    isSample: true,
    createdAt: new Date(now - ago),
    updatedAt: new Date(now - ago),
  });
  await db
    .insert(t.mntPdmTickets)
    .values([
      ticket(311, sensors[0], "alarm", 7.4, 1 * HOUR, tech),
      ticket(309, sensors[1], "alarm", 3.6, 2 * HOUR, tech),
      ...(second ? [ticket(312, sensors[2], "warning", 5.4, 1 * DAY, second)] : []),
    ])
    .onConflictDoNothing();
}
