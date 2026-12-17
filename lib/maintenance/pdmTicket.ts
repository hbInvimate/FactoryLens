// One PdM ticket (docs/maintenance/pdm 02 and 03): read it as the screen shows it, and store each action as the
// technician goes, so a paused ticket keeps its answers. A "Repair ticket" answer of Yes creates a Breakdown repair
// ticket linked to this one. Closing needs step 5 back in range (lib/maintenance/pdmModel.ts).
import "server-only";
import { and, asc, eq, gte, isNotNull, like } from "drizzle-orm";
import type { AnyDb } from "@/db/client";
import * as t from "@/db/schema";
import type { CurrentUser } from "@/lib/auth/server";
import { activeMs } from "./model";
import { fmtValue, levelsText, machineName } from "./pdm";
import { nextPdmStep, pdmStepBlock, pdmStepDone, repairQuestion, type PdmAction, type PdmStatus, type PdmTicketView } from "./pdmModel";
import { ActionError, maintConn } from "./server";
import { dayWord } from "./tpm";
import { answerKey, type QuestionKind } from "./tpmModel";

const DAY = 86_400_000;
const TREND_DAYS = 14;
const PDM_FAULT = { code: "PDM", label: "problem found by a sensor alarm", shortLabel: "PdM finding" };

export async function loadPdmTicket(db: AnyDb, id: string, now = Date.now()): Promise<{ view: PdmTicketView; userId: string | null } | null> {
  const [r] = await db.select().from(t.mntPdmTickets).where(eq(t.mntPdmTickets.id, id));
  if (!r) return null;
  const [[s], [asset], [checklist], steps, questions, answers, readings, repairs, causes] = await Promise.all([
    db.select().from(t.mntPdmSensors).where(eq(t.mntPdmSensors.id, r.sensorId)),
    db.select().from(t.mntAssets).where(eq(t.mntAssets.id, r.assetId)),
    db.select().from(t.mntTpmChecklists).where(eq(t.mntTpmChecklists.id, r.checklistId)),
    db.select().from(t.mntTpmChecklistSteps).where(eq(t.mntTpmChecklistSteps.checklistId, r.checklistId)).orderBy(asc(t.mntTpmChecklistSteps.n)),
    db
      .select()
      .from(t.mntTpmChecklistQuestions)
      .where(eq(t.mntTpmChecklistQuestions.checklistId, r.checklistId))
      .orderBy(asc(t.mntTpmChecklistQuestions.step), asc(t.mntTpmChecklistQuestions.n)),
    db.select().from(t.mntPdmAnswers).where(eq(t.mntPdmAnswers.ticketId, id)),
    db
      .select()
      .from(t.mntPdmReadings)
      .where(and(eq(t.mntPdmReadings.sensorId, r.sensorId), gte(t.mntPdmReadings.at, new Date(now - TREND_DAYS * DAY))))
      .orderBy(asc(t.mntPdmReadings.at)),
    r.repairId ? db.select({ status: t.mntRepairs.status }).from(t.mntRepairs).where(eq(t.mntRepairs.id, r.repairId)) : Promise.resolve([]),
    db
      .select({ cause: t.mntPdmTickets.cause })
      .from(t.mntPdmTickets)
      .where(and(eq(t.mntPdmTickets.checklistId, r.checklistId), eq(t.mntPdmTickets.status, "closed"), isNotNull(t.mntPdmTickets.cause), gte(t.mntPdmTickets.closedAt, new Date(now - 365 * DAY)))),
  ]);
  if (!s || !checklist) return null;
  const points = readings.map((x) => ({ at: x.at.getTime(), value: x.value }));
  const nowValue = fmtValue(s, points.at(-1)?.value ?? r.valueAtRaise);
  const [warn, alarm] = levelsText(s).replace(/^Warning /, "").split(" · alarm ");
  const tally = new Map<string, number>();
  for (const c of causes) if (c.cause) tally.set(c.cause, (tally.get(c.cause) ?? 0) + 1);
  // The line's stations: the station row shows on a line ticket.
  const lineStations = r.station ? ["ST-10", "ST-20", "ST-30", "ST-40", "ST-50"] : [];
  const view: PdmTicketView = {
    id: r.id,
    ticketNo: r.ticketNo,
    machine: machineName(s, asset),
    title: r.title,
    level: r.level as PdmTicketView["level"],
    status: r.status as PdmStatus,
    raised: dayWord(r.raisedAt, now),
    sensor: {
      code: s.code,
      point: s.point,
      measures: s.measures,
      unit: s.unit,
      now: `${nowValue.value} ${nowValue.unit}`,
      warningText: `warning ${warn}`,
      alarmText: `alarm ${alarm}`,
    },
    checklist: { code: checklist.code, revision: checklist.revision },
    technician: r.technicianName ?? "Unassigned",
    stations: lineStations,
    station: r.station,
    stationLabel: r.station ? `${r.station}${/^(gun|robot) /i.test(s.point) ? ` · ${s.point.split(" ").slice(1).join(" ")}` : ""}` : null,
    trend: { points, warning: s.warningLevel, alarm: s.alarmLevel },
    currentStep: Math.min(Math.max(r.currentStep, 1), Math.max(steps.length, 1)),
    steps: steps.map((st) => ({
      n: st.n,
      phase: st.phase,
      title: st.title,
      intro: st.intro,
      questions: questions
        .filter((q) => q.step === st.n)
        .map((q) => ({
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
    })),
    answers: Object.fromEntries(answers.map((a) => [answerKey(a.step, a.question), { value: a.value, number: a.number }])),
    repair: r.repairWorkOrder ? { workOrder: r.repairWorkOrder, done: repairs[0]?.status === "complete" } : null,
    cause: r.cause ?? "",
    outcome: r.outcome ?? "",
    usualCauses: [...tally].map(([cause, n]) => ({ cause, n })).sort((a, b) => b.n - a.n).slice(0, 5),
    demo: r.isSample,
  };
  return { view, userId: r.userId };
}

/** A Maintenance Technician opens their own PdM tickets; an admin any. */
export function canOpenPdm(user: CurrentUser, ownerId: string | null): boolean {
  return user.role === "admin" || (ownerId !== null && ownerId === user.id);
}

async function nextRepairNo(db: AnyDb): Promise<string> {
  const rows = await db.select({ wo: t.mntRepairs.workOrder }).from(t.mntRepairs).where(like(t.mntRepairs.workOrder, "BR-%"));
  const max = rows.reduce((m, x) => Math.max(m, Number(x.wo.slice(3)) || 0), 0);
  return `BR-${String(max + 1).padStart(4, "0")}`;
}

/** Applies one action from the ticket screen. Throws ActionError when it does not fit the ticket's state. */
export async function applyPdmAction(user: CurrentUser, view: PdmTicketView, a: PdmAction): Promise<void> {
  const { db, batch } = await maintConn();
  const id = view.id;
  const now = Date.now();
  const at = new Date(now);
  const touch = (extra: Partial<typeof t.mntPdmTickets.$inferInsert> = {}) => db.update(t.mntPdmTickets).set({ ...extra, updatedAt: at }).where(eq(t.mntPdmTickets.id, id));
  const start = view.status === "open" ? { status: "in_progress", startedAt: at } : {};

  if (view.status === "closed") throw new ActionError("This ticket is closed.");
  if (a.type === "pause") {
    if (view.status !== "in_progress") throw new ActionError("The ticket is not running.");
    const [r] = await db.select({ pauses: t.mntPdmTickets.pauses }).from(t.mntPdmTickets).where(eq(t.mntPdmTickets.id, id));
    await touch({ status: "paused", pauses: [...(r?.pauses ?? []), { from: now, to: null }] });
    return;
  }
  if (a.type === "resume") {
    if (view.status !== "paused") return;
    const [r] = await db.select({ pauses: t.mntPdmTickets.pauses }).from(t.mntPdmTickets).where(eq(t.mntPdmTickets.id, id));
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
        .insert(t.mntPdmAnswers)
        .values({ ticketId: id, step: a.step, question: a.question, value, number, answeredAt: at, userId: user.id })
        .onConflictDoUpdate({ target: [t.mntPdmAnswers.ticketId, t.mntPdmAnswers.step, t.mntPdmAnswers.question], set: { value, number, answeredAt: at, userId: user.id } }),
      touch({ ...start, stepsDone: next.steps.filter((s) => pdmStepDone(next, s.n)).length }),
    ]);
    return;
  }
  if (a.type === "note") {
    await touch({ ...start, cause: a.cause || null, outcome: a.outcome || null });
    return;
  }
  if (a.type === "next") {
    const why = pdmStepBlock(view, a.step);
    if (why) throw new ActionError(why);
    const to = nextPdmStep(view, a.step);
    if (to === null) throw new ActionError("This is the last step: close the ticket.");
    await touch({ ...start, currentStep: Math.max(view.currentStep, to), stepsDone: view.steps.filter((s) => pdmStepDone(view, s.n)).length });
    return;
  }
  if (a.type === "repair") {
    if (view.repair) return;
    const asked = view.steps.some((s) => {
      const q = repairQuestion(s);
      return q && view.answers[answerKey(s.n, q.n)]?.value === "Yes";
    });
    if (!asked) throw new ActionError('Answer "Yes" to the repair ticket question first.');
    const [r] = await db.select({ assetId: t.mntPdmTickets.assetId, isSample: t.mntPdmTickets.isSample }).from(t.mntPdmTickets).where(eq(t.mntPdmTickets.id, id));
    await db.insert(t.mntFaults).values(PDM_FAULT).onConflictDoNothing();
    const workOrder = await nextRepairNo(db);
    const repairId = crypto.randomUUID();
    await batch([
      db.insert(t.mntRepairs).values({
        id: repairId,
        workOrder,
        assetId: r!.assetId,
        faultCode: PDM_FAULT.code,
        guideId: null,
        userId: user.id,
        technicianName: user.name,
        status: "not_started",
        priority: view.level === "alarm" ? "urgent" : "high",
        assignedBy: user.id,
        assignedAt: at,
        andonAt: at,
        summary: a.text,
        // From a demo PdM ticket: demo too, so it hides with the switch OFF and Reset demo removes it.
        isSample: r!.isSample,
        createdAt: at,
        updatedAt: at,
      }),
      touch({ ...start, repairId, repairWorkOrder: workOrder }),
    ]);
    return;
  }

  // close
  const open = view.steps.find((s) => !pdmStepDone(view, s.n));
  if (open) throw new ActionError(`Step ${view.steps.indexOf(open) + 1} is not finished: ${pdmStepBlock(view, open.n)}.`);
  const [r] = await db.select({ pauses: t.mntPdmTickets.pauses, startedAt: t.mntPdmTickets.startedAt }).from(t.mntPdmTickets).where(eq(t.mntPdmTickets.id, id));
  const started = r?.startedAt?.getTime() ?? now;
  await touch({
    status: "closed",
    closedAt: at,
    currentStep: view.steps.at(-1)?.n ?? view.currentStep,
    stepsDone: view.steps.length,
    durationSeconds: Math.round(activeMs(started, now, r?.pauses ?? []) / 1000),
    ...(view.status === "open" ? { startedAt: at } : {}),
  });
}
