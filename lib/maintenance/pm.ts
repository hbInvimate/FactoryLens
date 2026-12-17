// Preventive maintenance for the Maintenance Technician (docs/maintenance/pm, screen 01): their open PM tickets in
// Past due, Today and Coming up (next 7 days), and every finished ticket older than a month. A ticket shows 7 days
// before it is due. The side panel badge is past due + today.
import "server-only";
import { and, count, desc, eq, inArray, lt } from "drizzle-orm";
import type { AnyDb } from "@/db/client";
import * as t from "@/db/schema";
import type { CurrentUser } from "@/lib/auth/server";
import { realOnly, showDemo } from "@/lib/demo";
import { PLANT_TIME_ZONE } from "@/lib/config";
import { plantDay } from "@/lib/shifts";
import { fmtDay, fmtTime } from "./model";
import { ActionError, maintDb } from "./server";

const DAY = 86_400_000;
/** Tickets show this many days before they are due. */
export const PM_LEAD_DAYS = 7;
/** Finished tickets older than this many days go in the right-hand column. */
const HISTORY_AFTER_DAYS = 30;
const HISTORY_LIMIT = 120;
const OPEN = ["open", "in_progress", "paused"];

interface Base {
  id: string;
  ticketNo: string;
  /** "Hydraulic press HU-2 (Cold press 2)", "Assembly line AL-1 (Body side) · 5 stations" */
  machine: string;
  /** "500-hour PM", "Monthly PM · lube, hoses, safety tests" */
  type: string;
  status: "open" | "in_progress" | "paused";
}
export interface PmPastDue extends Base {
  daysOverdue: number;
  /** "Was due Tue 15 Dec · ~1.5 h" */
  wasDue: string;
  /** "Supervisor alerted · slot not booked", "Parts reserved: electrode caps ×8, shunt" */
  note: string;
  /** No downtime booked: "Ask for a slot" shows. */
  noSlot: boolean;
}
export interface PmToday extends Base {
  /** "07:00–09:00", or null when no slot is booked. */
  slot: string | null;
  lines: string[];
  /** When the ticket appeared: the newest is on top, with the NEW label. */
  created: number;
}
export interface PmComing extends Base {
  /** "due Sun 20 Dec" */
  due: string;
  days: number;
  /** "Slot: Sun 06:00 · ~1.5 h", "Counter 3,940 / 4,000 h · ~4 h", "Slot not booked yet · ~1 h" */
  info: string;
}
export interface PmDone {
  id: string;
  ticketNo: string;
  machine: string;
  type: string;
  /** "due 17 Nov" */
  due: string;
  outcome: { text: string; tone: "green" | "amber" | "red" };
  /** "A. Kumar · 40 min · 1 repair ticket raised", "Escalated to supervisor · re-planned as PM-1988" */
  who: string;
}
export interface PmPage {
  pastDue: PmPastDue[];
  today: PmToday[];
  coming: PmComing[];
  done: PmDone[];
  doneCount: number;
  /** "Fri 18 Dec" */
  todayLabel: string;
  /** "HU-1, HU-2, HU-3, AL-1, AL-2" */
  machines: string[];
  demo: boolean;
}

// ---------- formatting ----------

const weekdayDay = (at: Date) => at.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: PLANT_TIME_ZONE }).replace(",", "");
const weekday = (at: Date) => at.toLocaleDateString("en-GB", { weekday: "short", timeZone: PLANT_TIME_ZONE });
const num = (n: number) => Math.round(n).toLocaleString("en-US");
/** "~45 min", "~1.5 h", "~2 h", with a no-break space so the value never wraps away from its unit. */
export function approx(minutes: number): string {
  if (minutes < 60) return `~${minutes} min`;
  return `~${Number((minutes / 60).toFixed(1))} h`;
}
/** Whole plant days from `a` to `b`. */
function daysBetween(a: string, b: string): number {
  const d = (s: string) => Date.UTC(Number(s.slice(0, 4)), Number(s.slice(5, 7)) - 1, Number(s.slice(8, 10)));
  return Math.round((d(b) - d(a)) / DAY);
}
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

type Kit = (typeof t.mntPmPlanParts.$inferSelect)[];
/** "return filter, oil sample kit, grease EP2 cartridge ×2" */
function kitText(parts: Kit, withSpares = false): string {
  return parts
    .filter((p) => withSpares || !p.spare)
    .map((p) => `${p.name.charAt(0).toLowerCase()}${p.name.slice(1)}${p.unit ? ` ${num(p.qty)} ${p.unit}` : p.qty > 1 ? ` ×${num(p.qty)}` : ""}`)
    .join(", ");
}

// ---------- the page ----------

/** The open tickets of this person that are due within the next 7 days or overdue. */
function openWhere(user: CurrentUser, demo: boolean, now: number) {
  return and(
    eq(t.mntPmTickets.userId, user.id),
    inArray(t.mntPmTickets.status, OPEN),
    lt(t.mntPmTickets.dueAt, new Date(now + (PM_LEAD_DAYS + 1) * DAY)),
    realOnly(t.mntPmTickets.isSample, demo),
  );
}

export async function pmPage(user: CurrentUser, now = Date.now()): Promise<PmPage> {
  const [db, demo] = await Promise.all([maintDb(), showDemo(user.id)]);
  const doneWhere = and(
    inArray(t.mntPmTickets.status, ["completed", "missed"]),
    lt(t.mntPmTickets.dueAt, new Date(now - HISTORY_AFTER_DAYS * DAY)),
    realOnly(t.mntPmTickets.isSample, demo),
  );
  const [open, done, [{ n: doneCount }], assets, plans, parts, steps] = await Promise.all([
    db.select().from(t.mntPmTickets).where(openWhere(user, demo, now)).orderBy(t.mntPmTickets.dueAt),
    db.select().from(t.mntPmTickets).where(doneWhere).orderBy(desc(t.mntPmTickets.dueAt)).limit(HISTORY_LIMIT),
    db.select({ n: count() }).from(t.mntPmTickets).where(doneWhere),
    db.select().from(t.mntAssets),
    db.select().from(t.mntPmPlans),
    db.select().from(t.mntPmPlanParts).orderBy(t.mntPmPlanParts.planId, t.mntPmPlanParts.n),
    db.select({ checklistId: t.mntTpmChecklistSteps.checklistId, stations: t.mntTpmChecklistSteps.stations }).from(t.mntTpmChecklistSteps),
  ]);
  const asset = new Map(assets.map((a) => [a.id, a]));
  const plan = new Map(plans.map((p) => [p.id, p]));
  const kit = (planId: string) => parts.filter((p) => p.planId === planId);
  const stationsOf = (checklistId: string) => steps.find((s) => s.checklistId === checklistId && s.stations.length)?.stations ?? [];
  type Row = (typeof open)[number];
  /** Open tickets on a whole line (not one station) with a stations step add "· 5 stations". */
  const machine = (r: Row, stations = true) => {
    const a = asset.get(r.assetId);
    const st = stationsOf(r.checklistId);
    const whole = stations && a && a.unit === a.shortName && st.length > 0;
    return `${a?.name ?? r.assetId}${whole ? ` · ${st.length} stations` : ""}`;
  };
  const type = (r: Row) => [r.pmTypeLabel, plan.get(r.planId)?.summary].filter(Boolean).join(" · ");
  const minutes = (r: Row) => plan.get(r.planId)?.estimatedMinutes ?? 60;
  const today = plantDay(now);
  const base = (r: Row): Base => ({ id: r.id, ticketNo: r.ticketNo, machine: machine(r), type: type(r), status: r.status as Base["status"] });

  const pastDue: PmPastDue[] = [];
  const todays: PmToday[] = [];
  const coming: PmComing[] = [];
  for (const r of open) {
    const days = daysBetween(today, plantDay(r.dueAt));
    if (days < 0) {
      const k = kit(r.planId);
      pastDue.push({
        ...base(r),
        daysOverdue: -days,
        wasDue: `Was due ${weekdayDay(r.dueAt)} · ${approx(minutes(r))}`,
        note: r.supervisorAlertedAt
          ? `Supervisor alerted · ${r.slotStart ? `slot ${fmtTime(r.slotStart.getTime())}` : "slot not booked"}`
          : k.length
            ? `Parts reserved: ${kitText(k, true)}`
            : r.slotStart
              ? `Slot was ${weekday(r.slotStart)} ${fmtTime(r.slotStart.getTime())}`
              : "Slot not booked",
        noSlot: !r.slotStart,
      });
    } else if (days === 0) {
      const a = asset.get(r.assetId);
      const st = stationsOf(r.checklistId);
      const whole = a && a.unit === a.shortName && st.length > 0;
      const k = kit(r.planId);
      const lines = [
        r.dueHours !== null && r.counterHours !== null ? `Hour counter ${num(r.counterHours)} h · due at ${num(r.dueHours)} h` : null,
        whole
          ? `${st[0]} → ${st[st.length - 1]} · ${r.slotStart ? "line stop booked at shift change" : "line stop not booked"} · ${approx(minutes(r))}`
          : `${r.slotStart ? "Downtime booked with production" : "Downtime not booked yet"} · ${approx(minutes(r))}`,
        k.length ? (whole ? `Parts: ${kitText(k)}` : `Parts kit ready at stores: ${kitText(k)}`) : null,
      ].filter((x): x is string => !!x);
      todays.push({
        ...base(r),
        slot: r.slotStart && r.slotEnd ? `${fmtTime(r.slotStart.getTime())}–${fmtTime(r.slotEnd.getTime())}` : null,
        lines,
        created: r.createdAt.getTime(),
      });
    } else {
      coming.push({
        ...base(r),
        due: `due ${weekdayDay(r.dueAt)}`,
        days,
        info:
          r.dueHours !== null && r.counterHours !== null
            ? `Counter ${num(r.counterHours)} / ${num(r.dueHours)} h · ${approx(minutes(r))}`
            : r.slotStart
              ? `Slot: ${weekday(r.slotStart)} ${fmtTime(r.slotStart.getTime())} · ${approx(minutes(r))}`
              : `Slot not booked yet · ${approx(minutes(r))}`,
      });
    }
  }
  // Today: the newest ticket on top (it carries the NEW label).
  todays.sort((a, b) => b.created - a.created);

  // The machines with a PM plan: presses (HU) first, then lines, as on the screen.
  const machines = [...new Set(plans.filter((p) => p.active).map((p) => asset.get(p.assetId)?.unit).filter((u): u is string => !!u))];
  machines.sort((a, b) => (a.startsWith("HU") === b.startsWith("HU") ? a.localeCompare(b, "en", { numeric: true }) : a.startsWith("HU") ? -1 : 1));

  return {
    pastDue,
    today: todays,
    coming,
    done: done.map((r) => ({
      id: r.id,
      ticketNo: r.ticketNo,
      machine: machine(r, false),
      type: type(r),
      due: `due ${fmtDay(r.dueAt.getTime())}`,
      outcome:
        r.status === "missed"
          ? { text: "Missed · not done", tone: "red" }
          : r.daysLate
            ? { text: `Done ${plural(r.daysLate, "day")} late`, tone: "amber" }
            : { text: "Completed on time", tone: "green" },
      who:
        r.status === "missed"
          ? ["Escalated to supervisor", r.replannedAs ? `re-planned as ${r.replannedAs}` : null].filter(Boolean).join(" · ")
          : [
              r.technicianName ?? "Unassigned",
              r.durationSeconds === null ? null : `${Math.round(r.durationSeconds / 60)} min`,
              r.repairWorkOrders.length ? `${plural(r.repairWorkOrders.length, "repair ticket")} raised` : null,
            ]
              .filter(Boolean)
              .join(" · "),
    })),
    doneCount,
    todayLabel: weekdayDay(new Date(now)),
    machines,
    demo: [...open, ...done].some((r) => r.isSample),
  };
}

/** After closing a ticket: "PM-2050 closed · next due Mon 28 Dec at 10,500 h", or null if it is not a closed ticket. */
export async function pmClosedText(ticketNo: string): Promise<string | null> {
  const db = await maintDb();
  const [r] = await db.select({ planId: t.mntPmTickets.planId, status: t.mntPmTickets.status }).from(t.mntPmTickets).where(eq(t.mntPmTickets.ticketNo, ticketNo));
  if (!r || r.status !== "completed") return null;
  const [p] = await db.select({ at: t.mntPmPlans.nextDueAt, hours: t.mntPmPlans.nextDueHours }).from(t.mntPmPlans).where(eq(t.mntPmPlans.id, r.planId));
  if (!p?.at) return `${ticketNo} closed`;
  return `${ticketNo} closed · next due ${weekdayDay(p.at)}${p.hours !== null ? ` at ${num(p.hours)} h` : ""}`;
}

/** The side panel badge: past due + today. */
export async function pmBadge(db: AnyDb, user: CurrentUser, demo: boolean, now = Date.now()): Promise<number> {
  const rows = await db.select({ dueAt: t.mntPmTickets.dueAt }).from(t.mntPmTickets).where(openWhere(user, demo, now));
  const today = plantDay(now);
  return rows.filter((r) => daysBetween(today, plantDay(r.dueAt)) <= 0).length;
}

/** "Ask for a slot" on a past due ticket: the supervisor is alerted (the first time is kept). */
export async function askForSlot(user: CurrentUser, id: string): Promise<void> {
  const db = await maintDb();
  const [r] = await db.select().from(t.mntPmTickets).where(eq(t.mntPmTickets.id, id));
  if (!r || r.userId !== user.id) throw new ActionError("This PM ticket is not yours.");
  if (!OPEN.includes(r.status)) throw new ActionError("This PM ticket is closed.");
  if (r.supervisorAlertedAt) return;
  await db.update(t.mntPmTickets).set({ supervisorAlertedAt: new Date(), updatedAt: new Date() }).where(eq(t.mntPmTickets.id, id));
}
