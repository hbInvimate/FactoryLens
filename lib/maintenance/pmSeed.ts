// Demo Preventive maintenance data (docs/maintenance/pm, screen 01), relative to `now`: the PM checklists for the
// hydraulic presses and the assembly lines (lib/maintenance/pmChecklists.ts, from the PDF), the PM plans
// and their parts kits, and the tickets: 2 past due, 2 today, 5 coming up (assigned to one Maintenance Technician)
// and 56 finished tickets older than a month by other people. Only the tickets are is_sample: Reset demo deletes
// and adds them again. The machines, checklists and plans are added once and left in place.
import { eq } from "drizzle-orm";
import type { AnyDb } from "@/db/client";
import * as t from "@/db/schema";
import { fromPlantLocal, plantDay } from "@/lib/shifts";
import { answersFor, insertChunks, questionsOf } from "./demoAnswers";
import { ensurePmChecklists } from "./pmChecklists";
import { questionApplies, stepApplies } from "./pmModel";

const MIN = 60_000;

/** The machines. HU-1..3 are also TPM machines; AL-1 and AL-2 are new, with two single-station PM targets. */
const ASSETS = [
  { id: "hu-1", name: "Hydraulic press HU-1 (Cold press 1)", shortName: "HU-1", unit: "HU-1", area: "Press shop", hourCounter: 7_312 },
  { id: "hu-2", name: "Hydraulic press HU-2 (Cold press 2)", shortName: "HU-2", unit: "HU-2", area: "Press shop", hourCounter: 9_986 },
  { id: "hu-3", name: "Hydraulic press HU-3 (Cold press 3)", shortName: "HU-3", unit: "HU-3", area: "Press shop", hourCounter: 3_940 },
  { id: "al-1", name: "Assembly line AL-1 (Body side)", shortName: "AL-1", unit: "AL-1", area: "Body shop", hourCounter: null },
  { id: "al-2", name: "Assembly line AL-2 (Rear floor)", shortName: "AL-2", unit: "AL-2", area: "Body shop", hourCounter: null },
  { id: "al-1-st20", name: "Assembly line AL-1 · ST-20 Spot weld 1", shortName: "AL-1 ST-20", unit: "AL-1", area: "Body shop", hourCounter: null },
  { id: "al-2-st30", name: "Assembly line AL-2 (Rear floor) · ST-30", shortName: "AL-2 ST-30", unit: "AL-2", area: "Body shop", hourCounter: null },
] as const;
type AssetId = (typeof ASSETS)[number]["id"];

type Part = { partCode?: string; name: string; qty: number; unit?: string; step?: number; spare?: boolean };
const HU_500_KIT: Part[] = [
  { partCode: "HF-R-25", name: "Return filter", qty: 1, step: 3 },
  { name: "Oil sample kit", qty: 1, step: 3 },
  { name: "Hydraulic oil ISO VG 46", qty: 4, unit: "L", step: 3 },
  { name: "Grease EP2 cartridge", qty: 2, step: 4 },
];
const WELD_KIT: Part[] = [
  { name: "Electrode caps", qty: 20, step: 3 },
  { name: "Tip-dresser blades", qty: 2, step: 3 },
  { name: "Shunt", qty: 1, spare: true },
];

type Plan = {
  id: string;
  asset: AssetId;
  checklist: "pm-hu" | "pm-al";
  pmType: string;
  label: string;
  summary?: string;
  days?: number;
  hours?: number;
  minutes: number;
  parts?: Part[];
};
const PLANS: Plan[] = [
  { id: "pm-hu1-monthly", asset: "hu-1", checklist: "pm-hu", pmType: "monthly", label: "Monthly PM", days: 30, minutes: 90, parts: [{ name: "Grease EP2 cartridge", qty: 2, step: 4 }] },
  { id: "pm-hu1-6month", asset: "hu-1", checklist: "pm-hu", pmType: "6month", label: "6-month", summary: "accumulator check", days: 182, minutes: 105 },
  { id: "pm-hu2-monthly", asset: "hu-2", checklist: "pm-hu", pmType: "monthly", label: "Monthly PM", days: 30, minutes: 90 },
  { id: "pm-hu2-500h", asset: "hu-2", checklist: "pm-hu", pmType: "500h", label: "500-hour PM", hours: 500, minutes: 120, parts: HU_500_KIT },
  { id: "pm-hu2-2000h", asset: "hu-2", checklist: "pm-hu", pmType: "2000h", label: "2,000-hour PM", summary: "oil change", hours: 2000, minutes: 240 },
  { id: "pm-hu2-6month", asset: "hu-2", checklist: "pm-hu", pmType: "6month", label: "6-month", summary: "accumulator pre-charge", days: 182, minutes: 105 },
  { id: "pm-hu3-monthly", asset: "hu-3", checklist: "pm-hu", pmType: "monthly", label: "Monthly PM", summary: "lube, hoses, safety tests", days: 30, minutes: 90 },
  { id: "pm-hu3-500h", asset: "hu-3", checklist: "pm-hu", pmType: "500h", label: "500-hour PM", hours: 500, minutes: 120, parts: HU_500_KIT },
  { id: "pm-hu3-2000h", asset: "hu-3", checklist: "pm-hu", pmType: "2000h", label: "2,000-hour PM", summary: "oil change + lab sample", hours: 2000, minutes: 240 },
  { id: "pm-al1-weekly", asset: "al-1", checklist: "pm-al", pmType: "weekly", label: "Weekly weld PM", summary: "all auto-welders", days: 7, minutes: 90, parts: WELD_KIT },
  { id: "pm-al1-monthly", asset: "al-1", checklist: "pm-al", pmType: "monthly", label: "Monthly PM", summary: "all 5 stations", days: 30, minutes: 150 },
  { id: "pm-al2-weekly", asset: "al-2", checklist: "pm-al", pmType: "weekly", label: "Weekly weld PM", summary: "all auto-welders", days: 7, minutes: 90, parts: WELD_KIT },
  { id: "pm-al1-st20-quarterly", asset: "al-1-st20", checklist: "pm-al", pmType: "quarterly", label: "Quarterly", summary: "servo gun force calibration", days: 91, minutes: 60 },
  {
    id: "pm-al2-st30-monthly",
    asset: "al-2-st30",
    checklist: "pm-al",
    pmType: "monthly",
    label: "Weld gun monthly PM",
    summary: "servo gun 2",
    days: 30,
    minutes: 45,
    parts: [{ name: "Electrode caps", qty: 8, step: 4 }, { name: "Shunt", qty: 1, step: 4 }],
  },
];
const plan = (id: string) => PLANS.find((p) => p.id === id)!;

/** Adds the machines (hour counters on the presses), writes the PM checklists, and adds the plans once. */
export async function ensurePmPlans(db: AnyDb, now = Date.now()): Promise<void> {
  await db
    .insert(t.mntAssets)
    .values(ASSETS.map((a) => ({ ...a, hourCounterAt: a.hourCounter === null ? null : new Date(now) })))
    .onConflictDoNothing();
  // The presses may have been added by the TPM demo: give them the screen's names ("(Cold press 1)") and a counter.
  for (const a of ASSETS) {
    if (a.hourCounter !== null) {
      await db.update(t.mntAssets).set({ name: a.name, hourCounter: a.hourCounter, hourCounterAt: new Date(now) }).where(eq(t.mntAssets.id, a.id));
    }
  }
  await ensurePmChecklists(db);
  const parts = PLANS.flatMap((p) =>
    (p.parts ?? []).map((x, i) => ({ planId: p.id, n: i + 1, partCode: x.partCode ?? "", name: x.name, qty: x.qty, unit: x.unit ?? "", step: x.step ?? null, spare: x.spare === true })),
  );
  const [has] = await db.select({ id: t.mntPmPlans.id }).from(t.mntPmPlans).limit(1);
  if (has) {
    // The kits may have changed since the plans were added: write them again.
    for (const x of parts) {
      await db.insert(t.mntPmPlanParts).values(x).onConflictDoUpdate({ target: [t.mntPmPlanParts.planId, t.mntPmPlanParts.n], set: x });
    }
    return;
  }
  await db.insert(t.mntPmPlans).values(
    PLANS.map((p) => ({
      id: p.id,
      code: p.id.toUpperCase(),
      revision: p.checklist === "pm-hu" ? "C" : "B",
      assetId: p.asset,
      checklistId: p.checklist,
      pmType: p.pmType,
      pmTypeLabel: p.label,
      summary: p.summary ?? "",
      intervalKind: p.hours ? "hours" : "days",
      intervalDays: p.days ?? null,
      intervalHours: p.hours ?? null,
      estimatedMinutes: p.minutes,
      isSample: true,
    })),
  );
  if (parts.length) await db.insert(t.mntPmPlanParts).values(parts);
}

const PEOPLE = ["A. Kumar", "J. Silva", "R. Okafor", "L. Chen"];
/** Which plans the history cycles through. */
/** Days between one history ticket and the next older one. */
const GAPS = [2, 2, 2, 1, 2, 2, 1];
const HISTORY_PLANS = ["pm-hu1-monthly", "pm-al1-monthly", "pm-hu2-2000h", "pm-al2-weekly", "pm-hu3-500h", "pm-hu1-6month", "pm-al1-weekly", "pm-hu2-monthly"];

/**
 * The demo PM tickets: the open ones are assigned to `tech`; `second` (another Maintenance Technician, in tests)
 * gets one of their own due today, PM-2052. Writes the checklists and plans first; adds no tickets if they are there.
 */
export async function seedPmDemo(db: AnyDb, tech: { id: string; name: string }, now = Date.now(), second?: { id: string; name: string }): Promise<{ added: number; skipped: boolean }> {
  await ensurePmPlans(db, now);
  const [has] = await db.select({ id: t.mntPmTickets.id }).from(t.mntPmTickets).where(eq(t.mntPmTickets.isSample, true)).limit(1);
  if (has) return { added: 0, skipped: true };

  const today = plantDay(now);
  const day = (offset: number) => {
    const [y, m, d] = today.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, d + offset)).toISOString().slice(0, 10);
  };
  const at = (offset: number, hhmm: string) => new Date(fromPlantLocal(day(offset), hhmm));

  type Ticket = typeof t.mntPmTickets.$inferInsert;
  const row = (no: number, planId: string, o: Partial<Ticket> & { dueAt: Date }): Ticket => {
    const p = plan(planId);
    return {
      id: `pm-demo-${no}`,
      ticketNo: `PM-${no}`,
      planId,
      assetId: p.asset,
      checklistId: p.checklist,
      pmType: p.pmType,
      pmTypeLabel: p.label,
      status: "open",
      isSample: true,
      createdAt: new Date(o.dueAt.getTime() - 7 * 86_400_000),
      updatedAt: new Date(now),
      ...o,
    };
  };
  const mine = { userId: tech.id, technicianName: tech.name, assignedAt: new Date(now - 7 * 86_400_000) };
  const slot = (offset: number, from: string, minutes: number) => ({ slotStart: at(offset, from), slotEnd: new Date(at(offset, from).getTime() + minutes * MIN) });

  const tickets: Ticket[] = [
    // Past due.
    row(2041, "pm-hu3-monthly", { ...mine, dueAt: at(-3, "08:00"), supervisorAlertedAt: at(-2, "08:00") }),
    row(2038, "pm-al2-st30-monthly", { ...mine, dueAt: at(-2, "13:00"), ...slot(-2, "13:00", 45) }),
    // Today: PM-2050 is the newest.
    row(2051, "pm-al1-weekly", { ...mine, dueAt: at(0, "13:00"), ...slot(0, "13:00", 90), createdAt: at(-7, "06:00") }),
    row(2050, "pm-hu2-500h", { ...mine, dueAt: at(0, "07:00"), dueHours: 10_000, counterHours: 9_986, ...slot(0, "07:00", 120), createdAt: at(-7, "07:00") }),
    ...(second ? [row(2052, "pm-al2-weekly", { userId: second.id, technicianName: second.name, dueAt: at(0, "10:00"), ...slot(0, "10:00", 90) })] : []),
    // Coming up, next 7 days.
    row(2056, "pm-hu1-monthly", { ...mine, dueAt: at(2, "06:00"), ...slot(2, "06:00", 90) }),
    row(2058, "pm-al2-weekly", { ...mine, dueAt: at(3, "13:00"), ...slot(3, "13:00", 90) }),
    row(2060, "pm-al1-st20-quarterly", { ...mine, dueAt: at(5, "08:00") }),
    row(2061, "pm-hu3-2000h", { ...mine, dueAt: at(6, "08:00"), dueHours: 4_000, counterHours: 3_940 }),
    row(2062, "pm-hu2-6month", { ...mine, dueAt: at(7, "08:00") }),
  ];

  // History: 56 finished tickets, PM-2000 (due 31 days ago) back to PM-1945, every day or two.
  let off = -31;
  let person = 0;
  for (let i = 0; i < 56; i++) {
    const no = 2000 - i;
    const planId = HISTORY_PLANS[i % HISTORY_PLANS.length];
    const due = at(off, "08:00");
    const missed = no === 1998;
    const late = no === 1997 ? 4 : 0;
    const minutes = 40 + ((i * 13) % 80);
    const done = new Date(due.getTime() + late * 86_400_000 + 60 * MIN);
    tickets.push(
      row(no, planId, {
        dueAt: due,
        userId: null,
        technicianName: missed ? null : PEOPLE[person++ % PEOPLE.length],
        status: missed ? "missed" : "completed",
        missedAt: missed ? new Date(due.getTime() + 7 * 86_400_000) : null,
        supervisorAlertedAt: missed ? new Date(due.getTime() + 86_400_000) : null,
        replannedAs: missed ? "PM-1988" : null,
        startedAt: missed ? null : new Date(done.getTime() - minutes * MIN),
        completedAt: missed ? null : done,
        durationSeconds: missed ? null : minutes * 60,
        daysLate: late || null,
        stepsDone: missed ? 0 : 7,
        currentStep: missed ? 1 : 7,
        repairWorkOrders: no === 2000 || no === 1994 ? [`BR-0${400 + i}`] : [],
      }),
    );
    off -= GAPS[i % GAPS.length];
  }

  // Completed in the last 30 days by other technicians (the rings on the page; not in the list columns, which show
  // only finished tickets older than a month): PM-2001 to PM-2028, 3 done late.
  const recent: Ticket[] = [];
  for (let k = 0; k < 28; k++) {
    const no = 2001 + k;
    const planId = PLANS[k % PLANS.length].id;
    const due = at(-(1 + Math.floor((k * 22) / 27)), "08:00");
    const late = k === 4 ? 2 : k === 13 || k === 21 ? 1 : 0;
    const minutes = 45 + ((k * 11) % 70);
    const done = new Date(due.getTime() + late * 86_400_000 + 90 * MIN);
    recent.push(
      row(no, planId, {
        dueAt: due,
        userId: null,
        technicianName: PEOPLE[k % PEOPLE.length],
        status: "completed",
        startedAt: new Date(done.getTime() - minutes * MIN),
        completedAt: done,
        durationSeconds: minutes * 60,
        daysLate: late || null,
        stepsDone: 7,
        currentStep: 7,
      }),
    );
  }
  tickets.push(...recent);
  await db.insert(t.mntPmTickets).values(tickets);

  // Their answers (Compliance ring): the steps and questions of each PM type, all passed, one left out on every 12th.
  const ids = [...new Set(recent.map((x) => x.checklistId))];
  const [questions, steps] = await Promise.all([questionsOf(db, ids), db.select().from(t.mntTpmChecklistSteps)]);
  const answers = recent.flatMap((x, i) => {
    const mine = steps.filter((s) => s.checklistId === x.checklistId && stepApplies(s.appliesTo, x.pmType)).map((s) => s.n);
    const qs = questions.filter((q) => q.checklistId === x.checklistId && mine.includes(q.step) && questionApplies(x.checklistId, q.step, q.n, x.pmType));
    return answersFor(x.id!, qs, x.completedAt as Date, i % 12 === 5);
  });
  await insertChunks(answers, (c) => db.insert(t.mntPmAnswers).values(c));
  return { added: tickets.length, skipped: false };
}

/** Removes the demo PM tickets (and their answers and parts used). Plans, checklists and machines stay. */
export async function clearPmDemo(db: AnyDb): Promise<number> {
  const gone = await db.delete(t.mntPmTickets).where(eq(t.mntPmTickets.isSample, true)).returning({ id: t.mntPmTickets.id });
  return gone.length;
}
