// One PM ticket (docs/maintenance/pm 02 and 03): read it as the screen shows it, and store each action as the
// technician goes, so a paused ticket continues where it stopped. Only the steps of the ticket's PM type show (the
// PDF's "Applies to"). "Problem found" creates a breakdown ticket; closing records the parts, sets the plan's next due
// date and adds the next ticket for the plan.
import "server-only";
import { asc, eq, like } from "drizzle-orm";
import type { AnyDb } from "@/db/client";
import * as t from "@/db/schema";
import type { CurrentUser } from "@/lib/auth/server";
import { PLANT_TIME_ZONE } from "@/lib/config";
import { plantDay } from "@/lib/shifts";
import { activeMs, fmtTime } from "./model";
import { nextStepOf, pmStepBlock, pmStepDone, problemQuestion, questionApplies, stepApplies, type PmAction, type PmStatus, type PmTicketView } from "./pmModel";
import { ActionError, maintConn } from "./server";
import { dayWord } from "./tpm";
import { answerKey, type QuestionKind } from "./tpmModel";

const DAY = 86_400_000;
/** Running hours a press does in a day (two shifts), to turn an hours interval into a next due date. */
const HOURS_PER_DAY = 16;
/** Parts used rows: kit parts keep their kit number; extra parts are numbered from here. */
const EXTRA_FROM = 100;
const PM_FAULT = { code: "PM", label: "problem found in preventive maintenance", shortLabel: "PM finding" };

const weekdayDay = (at: Date) => at.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: PLANT_TIME_ZONE }).replace(",", "");
const num = (n: number) => Math.round(n).toLocaleString("en-US");
const INTERVAL: Record<number, string> = { 7: "Weekly", 30: "Monthly", 91: "Quarterly", 182: "6-monthly", 365: "Yearly" };

export async function loadPmTicket(db: AnyDb, id: string): Promise<{ view: PmTicketView; userId: string | null } | null> {
  const [r] = await db.select().from(t.mntPmTickets).where(eq(t.mntPmTickets.id, id));
  if (!r) return null;
  const [[asset], [plan], steps, questions, answers, kit, used] = await Promise.all([
    db.select().from(t.mntAssets).where(eq(t.mntAssets.id, r.assetId)),
    db.select().from(t.mntPmPlans).where(eq(t.mntPmPlans.id, r.planId)),
    db.select().from(t.mntTpmChecklistSteps).where(eq(t.mntTpmChecklistSteps.checklistId, r.checklistId)).orderBy(asc(t.mntTpmChecklistSteps.n)),
    db
      .select()
      .from(t.mntTpmChecklistQuestions)
      .where(eq(t.mntTpmChecklistQuestions.checklistId, r.checklistId))
      .orderBy(asc(t.mntTpmChecklistQuestions.step), asc(t.mntTpmChecklistQuestions.n)),
    db.select().from(t.mntPmAnswers).where(eq(t.mntPmAnswers.ticketId, id)),
    db.select().from(t.mntPmPlanParts).where(eq(t.mntPmPlanParts.planId, r.planId)).orderBy(asc(t.mntPmPlanParts.n)),
    db.select().from(t.mntPmPartsUsed).where(eq(t.mntPmPartsUsed.ticketId, id)).orderBy(asc(t.mntPmPartsUsed.n)),
  ]);
  const mine = steps.filter((s) => stepApplies(s.appliesTo, r.pmType));
  const viewSteps = mine.map((s) => {
    const qs = questions.filter((q) => q.step === s.n && questionApplies(r.checklistId, s.n, q.n, r.pmType));
    return {
      n: s.n,
      phase: s.phase,
      title: s.title,
      intro: s.intro,
      station: qs.find((q) => q.station)?.station ?? null,
      questions: qs.map((q) => ({
        n: q.n,
        label: q.label,
        shortLabel: q.shortLabel,
        hint: q.hint,
        kind: q.kind as QuestionKind,
        options: q.options,
        tagAnswers: q.abnormal,
        min: q.min,
        max: q.max,
        unit: q.unit,
        safety: q.safety,
      })),
    };
  });
  // The line's stations: every station any step of the checklist has, and where it is on this ticket.
  const codes = [...new Set(steps.flatMap((s) => s.stations))];
  const stationStep = (code: string) => viewSteps.find((s) => s.station === code)?.n ?? null;
  const when = r.slotStart && r.slotEnd ? `${dayWord(r.slotStart)}–${fmtTime(r.slotEnd.getTime())}` : `Due ${weekdayDay(r.dueAt)}`;
  const view: PmTicketView = {
    id: r.id,
    ticketNo: r.ticketNo,
    machine: asset?.name ?? r.assetId,
    area: asset?.area ?? "",
    pmType: r.pmType,
    pmTypeLabel: r.pmTypeLabel,
    checklistId: r.checklistId,
    plan: { code: plan?.code ?? r.planId, revision: plan?.revision ?? "" },
    technician: r.technicianName ?? "Unassigned",
    status: r.status as PmStatus,
    when,
    due: r.dueHours !== null ? `Due at ${num(r.dueHours)} h` : plan?.intervalDays ? (INTERVAL[plan.intervalDays] ?? `Every ${plan.intervalDays} days`) : `Every ${num(plan?.intervalHours ?? 0)} h`,
    counterHours: r.counterHours,
    lockoutPoints: mine.find((s) => s.kind === "lockout")?.points.length ?? 0,
    stations: codes.map((code) => ({ code, step: stationStep(code) })),
    currentStep: viewSteps.some((s) => s.n === r.currentStep) ? r.currentStep : (viewSteps.find((s) => s.n > r.currentStep)?.n ?? viewSteps[0]?.n ?? 1),
    steps: viewSteps,
    answers: Object.fromEntries(answers.map((a) => [answerKey(a.step, a.question), { value: a.value, number: a.number }])),
    kit: kit.map((p) => ({
      n: p.n,
      name: [p.name, p.partCode].filter(Boolean).join(" "),
      qty: p.qty,
      unit: p.unit,
      step: p.step,
      spare: p.spare,
      used: used.find((u) => u.fromKit && u.n === p.n)?.qty ?? null,
    })),
    extras: used.filter((u) => !u.fromKit).map((u) => ({ n: u.n, name: u.name, qty: u.qty, unit: u.unit })),
    repairWorkOrders: r.repairWorkOrders,
    demo: r.isSample,
  };
  return { view, userId: r.userId };
}

/** A Maintenance Technician opens their own PM tickets; an admin any. */
export function canOpenPm(user: CurrentUser, ownerId: string | null): boolean {
  return user.role === "admin" || (ownerId !== null && ownerId === user.id);
}

async function nextNo(db: AnyDb, column: typeof t.mntRepairs.workOrder | typeof t.mntPmTickets.ticketNo, prefix: string, pad: number): Promise<string> {
  const rows = await db.select({ no: column }).from(column.table).where(like(column, `${prefix}-%`));
  const max = rows.reduce((m, r) => Math.max(m, Number(String(r.no).slice(prefix.length + 1)) || 0), 0);
  return `${prefix}-${String(max + 1).padStart(pad, "0")}`;
}

/** Applies one action from the ticket screen. Throws ActionError when it does not fit the ticket's state. */
export async function applyPmAction(user: CurrentUser, view: PmTicketView, a: PmAction): Promise<void> {
  const { db, batch } = await maintConn();
  const id = view.id;
  const now = Date.now();
  const at = new Date(now);
  const touch = (extra: Partial<typeof t.mntPmTickets.$inferInsert> = {}) => db.update(t.mntPmTickets).set({ ...extra, updatedAt: at }).where(eq(t.mntPmTickets.id, id));
  // The first answer (or Next) starts the ticket.
  const start = view.status === "open" ? { status: "in_progress", startedAt: at } : {};

  if (view.status === "completed" || view.status === "missed") throw new ActionError("This ticket is closed.");
  if (a.type === "pause") {
    if (view.status !== "in_progress") throw new ActionError("The ticket is not running.");
    const [r] = await db.select({ pauses: t.mntPmTickets.pauses }).from(t.mntPmTickets).where(eq(t.mntPmTickets.id, id));
    await touch({ status: "paused", pauses: [...(r?.pauses ?? []), { from: now, to: null }] });
    return;
  }
  if (a.type === "resume") {
    if (view.status !== "paused") return;
    const [r] = await db.select({ pauses: t.mntPmTickets.pauses }).from(t.mntPmTickets).where(eq(t.mntPmTickets.id, id));
    await touch({ status: "in_progress", pauses: (r?.pauses ?? []).map((p) => (p.to === null ? { ...p, to: now } : p)) });
    return;
  }
  if (view.status === "paused") throw new ActionError("Continue the ticket first.");

  if (a.type === "answer") {
    const q = view.steps.find((s) => s.n === a.step)?.questions.find((x) => x.n === a.question);
    if (!q) throw new ActionError("No such question.");
    const value = q.kind === "number" ? null : a.value;
    const number = q.kind === "number" ? a.number : null;
    if (q.kind !== "number" && value !== null && !q.options.includes(value)) throw new ActionError("Not an answer to this question.");
    const next = { ...view, answers: { ...view.answers, [answerKey(a.step, a.question)]: { value, number } } };
    await batch([
      db
        .insert(t.mntPmAnswers)
        .values({ ticketId: id, step: a.step, question: a.question, value, number, answeredAt: at, userId: user.id })
        .onConflictDoUpdate({ target: [t.mntPmAnswers.ticketId, t.mntPmAnswers.step, t.mntPmAnswers.question], set: { value, number, answeredAt: at, userId: user.id } }),
      touch({ ...start, stepsDone: next.steps.filter((s) => pmStepDone(next, s.n)).length }),
    ]);
    return;
  }
  if (a.type === "next") {
    const why = pmStepBlock(view, a.step);
    if (why) throw new ActionError(why);
    const to = nextStepOf(view, a.step);
    if (to === null) throw new ActionError("This is the last step: close the ticket.");
    // The kit parts of this step count as used, unless already recorded; they can be changed in the last step.
    const parts = view.kit.filter((p) => p.step === a.step && !p.spare && p.used === null);
    const w: PromiseLike<unknown>[] = [touch({ ...start, currentStep: Math.max(view.currentStep, to), stepsDone: view.steps.filter((s) => pmStepDone(view, s.n)).length })];
    if (parts.length) {
      w.push(
        db
          .insert(t.mntPmPartsUsed)
          .values(parts.map((p) => ({ ticketId: id, n: p.n, name: p.name, qty: p.qty, unit: p.unit, fromKit: true, step: p.step, userId: user.id, createdAt: at })))
          .onConflictDoNothing(),
      );
    }
    await batch(w);
    return;
  }
  if (a.type === "part") {
    const p = view.kit.find((x) => x.n === a.kit);
    if (!p) throw new ActionError("No such part in the kit.");
    const row = { ticketId: id, n: p.n, name: p.name, qty: a.qty, unit: p.unit, fromKit: true, step: p.step, userId: user.id, createdAt: at };
    await batch([
      db.insert(t.mntPmPartsUsed).values(row).onConflictDoUpdate({ target: [t.mntPmPartsUsed.ticketId, t.mntPmPartsUsed.n], set: { qty: a.qty, userId: user.id } }),
      touch(start),
    ]);
    return;
  }
  if (a.type === "extra") {
    const n = Math.max(EXTRA_FROM - 1, ...view.extras.map((x) => x.n)) + 1;
    await batch([db.insert(t.mntPmPartsUsed).values({ ticketId: id, n, name: a.name, qty: a.qty, unit: a.unit, fromKit: false, userId: user.id, createdAt: at }), touch(start)]);
    return;
  }
  if (a.type === "repair") {
    const asked = view.steps.some((s) => {
      const p = problemQuestion(s);
      return p && view.answers[answerKey(s.n, p.n)]?.value === "Yes";
    });
    if (!asked) throw new ActionError('Answer "Yes" to Problem found first.');
    const [r] = await db.select({ assetId: t.mntPmTickets.assetId, isSample: t.mntPmTickets.isSample, orders: t.mntPmTickets.repairWorkOrders }).from(t.mntPmTickets).where(eq(t.mntPmTickets.id, id));
    await db.insert(t.mntFaults).values(PM_FAULT).onConflictDoNothing();
    const workOrder = await nextNo(db, t.mntRepairs.workOrder, "BR", 4);
    await batch([
      db.insert(t.mntRepairs).values({
        id: crypto.randomUUID(),
        workOrder,
        assetId: r!.assetId,
        faultCode: PM_FAULT.code,
        guideId: null,
        userId: user.id,
        technicianName: user.name,
        status: "not_started",
        priority: "high",
        assignedBy: user.id,
        assignedAt: at,
        andonAt: at,
        summary: a.text,
        // From a demo PM ticket: demo too, so it hides with the switch OFF and Reset demo removes it.
        isSample: r!.isSample,
        createdAt: at,
        updatedAt: at,
      }),
      touch({ ...start, repairWorkOrders: [...(r?.orders ?? []), workOrder] }),
    ]);
    return;
  }

  // close
  const open = view.steps.find((s) => !pmStepDone(view, s.n));
  if (open) throw new ActionError(`Step ${view.steps.indexOf(open) + 1} is not finished: ${pmStepBlock(view, open.n)}.`);
  const [r] = await db.select().from(t.mntPmTickets).where(eq(t.mntPmTickets.id, id));
  const [plan] = await db.select().from(t.mntPmPlans).where(eq(t.mntPmPlans.id, r!.planId));
  const started = r!.startedAt?.getTime() ?? now;
  const late = Math.round((Date.parse(plantDay(now)) - Date.parse(plantDay(r!.dueAt))) / DAY);
  // The hour counter at close (the last step asks for it), else what the ticket had.
  const counterQ = view.steps.flatMap((s) => s.questions.map((q) => ({ s: s.n, q }))).find((x) => x.q.unit === "h" && x.q.shortLabel === "Hour counter");
  const counter = (counterQ && view.answers[answerKey(counterQ.s, counterQ.q.n)]?.number) ?? r!.counterHours;

  // When the plan is next due: by days from today, or by running hours from the counter.
  let nextDueAt: Date;
  let nextDueHours: number | null = null;
  if (plan?.intervalKind === "hours" && plan.intervalHours) {
    const from = counter ?? r!.dueHours ?? 0;
    nextDueHours = from + plan.intervalHours;
    nextDueAt = new Date(now + Math.ceil(plan.intervalHours / HOURS_PER_DAY) * DAY);
  } else {
    nextDueAt = new Date(now + (plan?.intervalDays ?? 30) * DAY);
  }
  const nextNoText = await nextNo(db, t.mntPmTickets.ticketNo, "PM", 4);
  const w: PromiseLike<unknown>[] = [
    touch({
      status: "completed",
      completedAt: at,
      currentStep: view.steps[view.steps.length - 1]?.n ?? r!.currentStep,
      stepsDone: view.steps.length,
      durationSeconds: Math.round(activeMs(started, now, r!.pauses) / 1000),
      daysLate: late > 0 ? late : null,
      counterHoursAtClose: counter,
      ...(view.status === "open" ? { startedAt: at } : {}),
    }),
    db.insert(t.mntPmTickets).values({
      id: crypto.randomUUID(),
      ticketNo: nextNoText,
      planId: r!.planId,
      assetId: r!.assetId,
      checklistId: r!.checklistId,
      pmType: r!.pmType,
      pmTypeLabel: r!.pmTypeLabel,
      dueAt: nextDueAt,
      dueHours: nextDueHours,
      counterHours: counter,
      userId: r!.userId,
      technicianName: r!.technicianName,
      assignedBy: r!.assignedBy,
      assignedAt: at,
      isSample: r!.isSample,
      createdAt: at,
      updatedAt: at,
    }),
  ];
  if (plan) {
    w.push(
      db
        .update(t.mntPmPlans)
        .set({ lastDoneAt: at, lastDoneHours: counter, nextDueAt, nextDueHours, updatedAt: at })
        .where(eq(t.mntPmPlans.id, plan.id)),
    );
  }
  if (counter !== null) w.push(db.update(t.mntAssets).set({ hourCounter: counter, hourCounterAt: at }).where(eq(t.mntAssets.id, r!.assetId)));
  await batch(w);
}
