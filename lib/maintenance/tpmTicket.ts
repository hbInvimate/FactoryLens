// One TPM ticket (screens 03-16): read it as the screen shows it, and store each action as the technician goes, so a
// paused ticket continues where it stopped. "Create repair ticket" adds a breakdown ticket for the machine to the
// technician's Breakdown queue.
import "server-only";
import { and, asc, eq, like } from "drizzle-orm";
import type { AnyDb } from "@/db/client";
import * as t from "@/db/schema";
import type { CurrentUser } from "@/lib/auth/server";
import { activeMs } from "./model";
import { ActionError, maintConn } from "./server";
import {
  answerKey, questionState, stepBlock, stepDone, type QuestionKind, type TagColour, type TpmAction, type TpmStatus, type TpmTicketView,
} from "./tpmModel";

/** The fault code of a breakdown ticket raised from a TPM tag. */
const TPM_FAULT = { code: "TPM", label: "abnormality found in TPM", shortLabel: "TPM tag" };

export async function loadTpmTicket(db: AnyDb, id: string): Promise<{ view: TpmTicketView; userId: string | null } | null> {
  const [r] = await db.select().from(t.mntTpmTickets).where(eq(t.mntTpmTickets.id, id));
  if (!r) return null;
  const [[asset], [checklist], steps, questions, answers, tags] = await Promise.all([
    db.select().from(t.mntAssets).where(eq(t.mntAssets.id, r.assetId)),
    db.select().from(t.mntTpmChecklists).where(eq(t.mntTpmChecklists.id, r.checklistId)),
    db.select().from(t.mntTpmChecklistSteps).where(eq(t.mntTpmChecklistSteps.checklistId, r.checklistId)).orderBy(asc(t.mntTpmChecklistSteps.n)),
    db
      .select()
      .from(t.mntTpmChecklistQuestions)
      .where(eq(t.mntTpmChecklistQuestions.checklistId, r.checklistId))
      .orderBy(asc(t.mntTpmChecklistQuestions.step), asc(t.mntTpmChecklistQuestions.n)),
    db.select().from(t.mntTpmAnswers).where(eq(t.mntTpmAnswers.ticketId, id)),
    db.select().from(t.mntTpmTags).where(eq(t.mntTpmTags.ticketId, id)).orderBy(asc(t.mntTpmTags.n)),
  ]);
  if (!checklist) return null;
  const view: TpmTicketView = {
    id: r.id,
    ticketNo: r.ticketNo,
    machine: asset?.name ?? r.assetId,
    unit: asset?.unit || asset?.shortName || r.assetId,
    area: r.area,
    shift: r.shift,
    checklist: { name: checklist.name, code: checklist.code, revision: checklist.revision },
    technician: r.technicianName ?? "Unassigned",
    status: r.status as TpmStatus,
    createdAt: r.createdAt.getTime(),
    startedAt: r.startedAt?.getTime() ?? null,
    closedAt: r.closedAt?.getTime() ?? null,
    durationSeconds: r.durationSeconds,
    currentStep: Math.min(Math.max(r.currentStep, 1), Math.max(steps.length, 1)),
    lockoutPoints: steps.find((s) => s.kind === "lockout")?.points.length ?? 0,
    steps: steps.map((s) => ({
      n: s.n,
      phase: s.phase,
      title: s.title,
      intro: s.intro,
      questions: questions
        .filter((q) => q.step === s.n)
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
    tags: tags.map((g) => ({
      n: g.n,
      colour: g.colour as TagColour,
      text: g.text,
      step: g.step,
      question: g.question,
      photos: g.photos,
      immediateStop: g.immediateStop,
      repairWorkOrder: g.repairWorkOrder,
    })),
    demo: r.isSample,
  };
  return { view, userId: r.userId };
}

/** A Maintenance Technician opens their own TPM tickets; an admin any. */
export function canOpenTpm(user: CurrentUser, ownerId: string | null): boolean {
  return user.role === "admin" || (ownerId !== null && ownerId === user.id);
}

/** The next BR-0001 style breakdown ticket number. */
async function nextRepairNo(db: AnyDb): Promise<string> {
  const rows = await db.select({ wo: t.mntRepairs.workOrder }).from(t.mntRepairs).where(like(t.mntRepairs.workOrder, "BR-%"));
  const max = rows.reduce((m, r) => Math.max(m, Number(r.wo.slice(3)) || 0), 0);
  return `BR-${String(max + 1).padStart(4, "0")}`;
}

/** Applies one action from the ticket screen. Throws ActionError when it does not fit the ticket's state. */
export async function applyTpmAction(user: CurrentUser, view: TpmTicketView, a: TpmAction): Promise<void> {
  const { db, batch } = await maintConn();
  const id = view.id;
  const now = Date.now();
  const at = new Date(now);
  const touch = (extra: Partial<typeof t.mntTpmTickets.$inferInsert> = {}) =>
    db.update(t.mntTpmTickets).set({ ...extra, updatedAt: at }).where(eq(t.mntTpmTickets.id, id));
  // The first answer (or Next) starts the ticket.
  const start = view.status === "not_started" ? { status: "in_progress", startedAt: at } : {};

  if (view.status === "closed") throw new ActionError("This ticket is closed.");
  if (a.type === "pause") {
    if (view.status !== "in_progress") throw new ActionError("The ticket is not running.");
    const [r] = await db.select({ pauses: t.mntTpmTickets.pauses }).from(t.mntTpmTickets).where(eq(t.mntTpmTickets.id, id));
    await touch({ status: "paused", pauses: [...(r?.pauses ?? []), { from: now, to: null }] });
    return;
  }
  if (a.type === "resume") {
    if (view.status !== "paused") return;
    const [r] = await db.select({ pauses: t.mntTpmTickets.pauses }).from(t.mntTpmTickets).where(eq(t.mntTpmTickets.id, id));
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
    const abnormal = q.kind !== "number" && value !== null && q.tagAnswers.includes(value);
    const tag = view.tags.find((g) => g.step === a.step && g.question === a.question);
    const w: PromiseLike<unknown>[] = [
      db
        .insert(t.mntTpmAnswers)
        .values({ ticketId: id, step: a.step, question: a.question, value, number, abnormal, answeredAt: at, userId: user.id })
        .onConflictDoUpdate({ target: [t.mntTpmAnswers.ticketId, t.mntTpmAnswers.step, t.mntTpmAnswers.question], set: { value, number, abnormal, answeredAt: at, userId: user.id } }),
      touch({ ...start, stepsDone: next.steps.filter((s) => stepDone(next, s.n)).length }),
    ];
    // The finding is gone: so is its tag, unless a repair ticket was made from it.
    if (tag && !abnormal && !tag.repairWorkOrder) w.push(db.delete(t.mntTpmTags).where(and(eq(t.mntTpmTags.ticketId, id), eq(t.mntTpmTags.n, tag.n))));
    await batch(w);
    return;
  }
  if (a.type === "tag") {
    const q = view.steps.find((s) => s.n === a.step)?.questions.find((x) => x.n === a.question);
    if (!q || !questionState(view, a.step, q).needsTag) throw new ActionError("This answer does not need a tag.");
    const photos = a.photos.map((url, i) => ({ label: `Photo ${i + 1}`, url }));
    const tag = view.tags.find((g) => g.step === a.step && g.question === a.question);
    if (tag) {
      await db
        .update(t.mntTpmTags)
        .set({ text: a.text, colour: tag.repairWorkOrder ? "red" : a.colour, photos })
        .where(and(eq(t.mntTpmTags.ticketId, id), eq(t.mntTpmTags.n, tag.n)));
    } else {
      const n = view.tags.reduce((m, g) => Math.max(m, g.n), 0) + 1;
      await db.insert(t.mntTpmTags).values({ id: crypto.randomUUID(), ticketId: id, n, colour: a.colour, text: a.text, step: a.step, question: a.question, photos, createdAt: at });
    }
    await touch(start);
    return;
  }
  if (a.type === "next") {
    const why = stepBlock(view, a.step);
    if (why) throw new ActionError(why);
    if (a.step >= view.steps.length) throw new ActionError("This is the last step: close the ticket.");
    await touch({ ...start, currentStep: Math.max(view.currentStep, a.step + 1), stepsDone: view.steps.filter((s) => stepDone(view, s.n)).length });
    return;
  }
  if (a.type === "repair") {
    const tag = view.tags.find((g) => g.n === a.tag);
    if (!tag) throw new ActionError("No such tag.");
    if (tag.colour !== "red") throw new ActionError("Only a red tag needs a repair ticket.");
    if (tag.repairWorkOrder) return;
    const [r] = await db.select({ assetId: t.mntTpmTickets.assetId, isSample: t.mntTpmTickets.isSample }).from(t.mntTpmTickets).where(eq(t.mntTpmTickets.id, id));
    await db.insert(t.mntFaults).values(TPM_FAULT).onConflictDoNothing();
    const workOrder = await nextRepairNo(db);
    const repairId = crypto.randomUUID();
    await batch([
      db.insert(t.mntRepairs).values({
        id: repairId,
        workOrder,
        assetId: r!.assetId,
        faultCode: TPM_FAULT.code,
        guideId: null,
        userId: user.id,
        technicianName: user.name,
        status: "not_started",
        priority: tag.immediateStop ? "urgent" : "high",
        assignedBy: user.id,
        assignedAt: at,
        andonAt: at,
        summary: tag.text,
        // From a demo TPM ticket: demo too, so it hides with the switch OFF and Reset demo removes it.
        isSample: r!.isSample,
        createdAt: at,
        updatedAt: at,
      }),
      db.update(t.mntTpmTags).set({ repairId, repairWorkOrder: workOrder }).where(and(eq(t.mntTpmTags.ticketId, id), eq(t.mntTpmTags.n, tag.n))),
      touch(),
    ]);
    return;
  }
  // close
  const open = view.steps.find((s) => !stepDone(view, s.n));
  if (open) throw new ActionError(`Step ${open.n} is not finished: ${stepBlock(view, open.n)}.`);
  const [r] = await db.select({ pauses: t.mntTpmTickets.pauses, startedAt: t.mntTpmTickets.startedAt }).from(t.mntTpmTickets).where(eq(t.mntTpmTickets.id, id));
  const started = r?.startedAt?.getTime() ?? now;
  await touch({
    status: "closed",
    closedAt: at,
    currentStep: view.steps.length,
    stepsDone: view.steps.length,
    durationSeconds: Math.round(activeMs(started, now, r?.pauses ?? []) / 1000),
    ...(view.status === "not_started" ? { startedAt: at } : {}),
  });
}
