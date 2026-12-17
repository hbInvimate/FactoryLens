// Predictive maintenance for the Maintenance Technician (docs/maintenance/pdm, screen 01): their open PdM tickets in
// Alarm (act now) and Warning (plan within 7 days), and every ticket closed in the last 30 days. Tickets come from
// sensor alarms, not a calendar. Each card carries the sensor's last 14 days for the trend line.
// The side panel badge is alarm + warning.
import "server-only";
import { and, asc, count, desc, eq, gte, inArray } from "drizzle-orm";
import type { AnyDb } from "@/db/client";
import * as t from "@/db/schema";
import type { CurrentUser } from "@/lib/auth/server";
import { realOnly, showDemo } from "@/lib/demo";
import { PLANT_TIME_ZONE } from "@/lib/config";
import { plantDay } from "@/lib/shifts";
import { fmtDay, fmtTime } from "./model";
import type { Level } from "@/components/maintenance/LevelBar";
import { maintDb } from "./server";

const DAY = 86_400_000;
const TREND_DAYS = 14;
const CLOSED_DAYS = 30;
const OPEN = ["open", "in_progress", "paused"];

export interface Trend {
  points: { at: number; value: number }[];
  warning: number;
  alarm: number;
}

export interface PdmOpen {
  id: string;
  ticketNo: string;
  level: "warning" | "alarm";
  status: "open" | "in_progress" | "paused";
  /** "Hydraulic press HU-2 (Cold press 2)", "Assembly line AL-1 · ST-30 gun R31" */
  machine: string;
  /** "Pump vibration high" */
  title: string;
  /** "7.4" and "mm/s"; "+17" and "%" for a sensor read against its baseline. */
  value: string;
  unit: string;
  /** "Warning 4.5 · alarm 7.1 mm/s", "Warning below 6 · alarm below 4 L/min" */
  levels: string;
  /** "Rising for 14 days · raised today 05:40", "Falling · since 16 Dec" */
  since: string;
  trend: Trend;
  /** Today's reading against the warning and alarm levels, for the level bar. */
  bar: Level;
}

export interface PdmClosed {
  id: string;
  ticketNo: string;
  /** "closed 10 Dec" */
  closed: string;
  machine: string;
  title: string;
  /** "Kinked hose replaced · 7.6 L/min" */
  outcome: string;
}

export interface PdmPage {
  alarm: PdmOpen[];
  warning: PdmOpen[];
  closed: PdmClosed[];
  todayLabel: string;
  machines: string[];
  demo: boolean;
}

const weekdayDay = (at: Date) => at.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: PLANT_TIME_ZONE }).replace(",", "");
const weekday = (at: Date) => at.toLocaleDateString("en-GB", { weekday: "short", timeZone: PLANT_TIME_ZONE });
/** At most one decimal: 7.4, 57, 2.8. */
const num = (n: number) => (Math.abs(n) >= 100 ? Math.round(n) : Math.round(n * 10) / 10).toLocaleString("en-US");

type Sensor = typeof t.mntPdmSensors.$inferSelect;
/** A sensor read against its baseline: values are "% vs baseline". */
const vsBaseline = (s: Sensor) => /vs baseline/i.test(s.unit);

export function fmtValue(s: Sensor, v: number): { value: string; unit: string } {
  if (vsBaseline(s)) return { value: `${v > 0 ? "+" : ""}${num(v)}`, unit: "%" };
  return { value: num(v), unit: s.unit };
}

export function levelsText(s: Sensor): string {
  if (s.warningText || s.alarmText) return `Warning ${s.warningText ?? num(s.warningLevel)} · alarm ${s.alarmText ?? num(s.alarmLevel)}`;
  if (vsBaseline(s)) return `Warning +${num(s.warningLevel)}% · alarm +${num(s.alarmLevel)}% vs baseline`;
  const below = s.direction === "low" ? "below " : "";
  return `Warning ${below}${num(s.warningLevel)} · alarm ${below}${num(s.alarmLevel)} ${s.unit}`;
}

/** "Rising for 14 days", "Dropping since Tue", "Steady": from the trend, in the direction that matters. */
function trendWord(s: Sensor, points: Trend["points"], now: number): string | null {
  if (points.length < 2) return null;
  const last = points[points.length - 1].value;
  const span = Math.max(Math.abs(s.alarmLevel - s.warningLevel), 1e-9);
  const worse = (a: number, b: number) => (s.direction === "low" ? b < a : b > a);
  // Walk back while the readings keep getting worse: that is where the slide started.
  let i = points.length - 1;
  while (i > 0 && (worse(points[i - 1].value, points[i].value) || Math.abs(points[i - 1].value - points[i].value) < span * 0.15)) i--;
  if (!worse(points[i].value, last) || Math.abs(points[i].value - last) < span * 0.05) return "Steady";
  const word = s.direction === "low" ? "Dropping" : "Rising";
  const days = Math.max(1, Math.round((now - points[i].at) / DAY));
  return days >= 7 ? `${word} for ${days} days` : `${word} since ${weekday(new Date(points[i].at))}`;
}

export function machineName(s: Sensor, asset: typeof t.mntAssets.$inferSelect | undefined): string {
  const name = asset?.name ?? s.assetId;
  return s.station ? `${name} · ${s.station}${s.point ? ` ${s.point}` : ""}` : name;
}

export async function pdmPage(user: CurrentUser, now = Date.now()): Promise<PdmPage> {
  const [db, demo] = await Promise.all([maintDb(), showDemo(user.id)]);
  const closedWhere = and(eq(t.mntPdmTickets.status, "closed"), gte(t.mntPdmTickets.closedAt, new Date(now - CLOSED_DAYS * DAY)), realOnly(t.mntPdmTickets.isSample, demo));
  const [open, closed, sensors, assets] = await Promise.all([
    db
      .select()
      .from(t.mntPdmTickets)
      .where(and(eq(t.mntPdmTickets.userId, user.id), inArray(t.mntPdmTickets.status, OPEN), realOnly(t.mntPdmTickets.isSample, demo)))
      .orderBy(desc(t.mntPdmTickets.raisedAt)),
    db.select().from(t.mntPdmTickets).where(closedWhere).orderBy(desc(t.mntPdmTickets.closedAt)),
    db.select().from(t.mntPdmSensors),
    db.select().from(t.mntAssets),
  ]);
  const ids = [...new Set(open.map((r) => r.sensorId))];
  const readings = ids.length
    ? await db
        .select()
        .from(t.mntPdmReadings)
        .where(and(inArray(t.mntPdmReadings.sensorId, ids), gte(t.mntPdmReadings.at, new Date(now - TREND_DAYS * DAY)), realOnly(t.mntPdmReadings.isSample, demo)))
        .orderBy(asc(t.mntPdmReadings.at))
    : [];
  const sensor = new Map(sensors.map((s) => [s.id, s]));
  const asset = new Map(assets.map((a) => [a.id, a]));
  const today = plantDay(now);

  const card = (r: (typeof open)[number]): PdmOpen => {
    const s = sensor.get(r.sensorId)!;
    const points = readings.filter((x) => x.sensorId === r.sensorId).map((x) => ({ at: x.at.getTime(), value: x.value }));
    const current = points.at(-1)?.value ?? r.valueAtRaise;
    const raised = plantDay(r.raisedAt) === today ? `raised today ${fmtTime(r.raisedAt.getTime())}` : `since ${fmtDay(r.raisedAt.getTime())}`;
    return {
      id: r.id,
      ticketNo: r.ticketNo,
      level: r.level as PdmOpen["level"],
      status: r.status as PdmOpen["status"],
      machine: machineName(s, asset.get(r.assetId)),
      title: r.title,
      ...fmtValue(s, current),
      levels: levelsText(s),
      since: [trendWord(s, points, now), raised].filter(Boolean).join(" · "),
      trend: { points, warning: s.warningLevel, alarm: s.alarmLevel },
      bar: {
        current,
        warning: s.warningLevel,
        alarm: s.alarmLevel,
        low: s.direction === "low",
        warningLabel: fmtValue(s, s.warningLevel).value,
        alarmLabel: fmtValue(s, s.alarmLevel).value,
      },
    };
  };
  const cards = open.filter((r) => sensor.has(r.sensorId)).map(card);
  const machines = [...new Set(sensors.filter((s) => s.active).map((s) => asset.get(s.assetId)?.unit).filter((u): u is string => !!u))];
  machines.sort((a, b) => (a.startsWith("HU") === b.startsWith("HU") ? a.localeCompare(b, "en", { numeric: true }) : a.startsWith("HU") ? -1 : 1));

  return {
    alarm: cards.filter((c) => c.level === "alarm"),
    warning: cards.filter((c) => c.level === "warning"),
    closed: closed.map((r) => {
      const s = sensor.get(r.sensorId);
      return {
        id: r.id,
        ticketNo: r.ticketNo,
        closed: `closed ${fmtDay((r.closedAt ?? r.updatedAt).getTime())}`,
        machine: s ? machineName(s, asset.get(r.assetId)) : (asset.get(r.assetId)?.name ?? r.assetId),
        title: r.title,
        outcome: r.outcome ?? "",
      };
    }),
    todayLabel: weekdayDay(new Date(now)),
    machines,
    demo: [...open, ...closed].some((r) => r.isSample),
  };
}

/** The side panel badge: this person's open alarm + warning tickets. */
export async function pdmBadge(db: AnyDb, user: CurrentUser, demo: boolean): Promise<number> {
  const [r] = await db
    .select({ n: count() })
    .from(t.mntPdmTickets)
    .where(and(eq(t.mntPdmTickets.userId, user.id), inArray(t.mntPdmTickets.status, OPEN), realOnly(t.mntPdmTickets.isSample, demo)));
  return r?.n ?? 0;
}
