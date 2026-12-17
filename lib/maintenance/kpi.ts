// The three rings on the four task pages (Breakdown repair, TPM, Predictive and Preventive maintenance), over the last
// 30 days, for every technician. Rows marked demo count only with this person's Show demo data switch ON.
//   Completed:  tickets raised in the last 30 days that are closed (PdM: alarms raised / closed).
//   On time:    tickets closed in the last 30 days within their target. Breakdown: line down within the guide's
//               target time (60 min without a guide); TPM: in the shift it was raised; PM: by the due date;
//               PdM: an alarm within 24 h, a warning within 7 days.
//   Compliance: tickets closed in the last 30 days where every step was done and every question answered, with
//               every SAFETY line passed. Breakdown: every lock-out point confirmed and every guide step done.
import "server-only";
import { and, eq, gte, inArray } from "drizzle-orm";
import type { AnyDb } from "@/db/client";
import * as t from "@/db/schema";
import type { CurrentUser } from "@/lib/auth/server";
import { realOnly, showDemo } from "@/lib/demo";
import { shiftOf } from "@/lib/shifts";
import { questionApplies, stepApplies } from "./pmModel";
import { maintDb } from "./server";
import { inLimits, type TpmQuestion } from "./tpmModel";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
export const KPI_DAYS = 30;
/** Target line-down time of a breakdown repair without a guide. */
const UNGUIDED_TARGET_SECONDS = 60 * 60;

export interface Kpi {
  n: number;
  of: number;
}
export interface Kpis {
  completed: Kpi;
  onTime: Kpi;
  compliance: Kpi;
}

const kpi = <T>(rows: T[], ok: (r: T) => boolean): Kpi => ({ n: rows.filter(ok).length, of: rows.length });

type Question = typeof t.mntTpmChecklistQuestions.$inferSelect;
type Answer = { step: number; question: number; value: string | null; number: number | null };

/** Answered, and a SAFETY line passed (its first answer, a hint that allows either answer, or a reading in range). */
function passes(q: Question, a: Answer | undefined): boolean {
  if (!a) return false;
  if (q.kind === "number") {
    if (a.number === null) return false;
    return !q.safety || inLimits(q as unknown as TpmQuestion, a.number);
  }
  if (a.value === null || !q.options.includes(a.value)) return false;
  return !q.safety || a.value === q.options[0] || /^If (No|Yes)\b/.test(q.hint);
}

/** Every question of these steps answered and passed. */
function allPass(questions: Question[], answers: Answer[]): boolean {
  const byKey = new Map(answers.map((a) => [`${a.step}.${a.question}`, a]));
  return questions.every((q) => passes(q, byKey.get(`${q.step}.${q.n}`)));
}

async function checklists(db: AnyDb, ids: string[]) {
  if (!ids.length) return { steps: [], questions: [] };
  const [steps, questions] = await Promise.all([
    db.select().from(t.mntTpmChecklistSteps).where(inArray(t.mntTpmChecklistSteps.checklistId, ids)),
    db.select().from(t.mntTpmChecklistQuestions).where(inArray(t.mntTpmChecklistQuestions.checklistId, ids)),
  ]);
  return { steps, questions };
}

export async function breakdownKpis(user: CurrentUser, now = Date.now()): Promise<Kpis> {
  const [db, demo] = await Promise.all([maintDb(), showDemo(user.id)]);
  const since = new Date(now - KPI_DAYS * DAY);
  const [raised, closed] = await Promise.all([
    db.select({ status: t.mntRepairs.status }).from(t.mntRepairs).where(and(gte(t.mntRepairs.andonAt, since), realOnly(t.mntRepairs.isSample, demo))),
    db.select().from(t.mntRepairs).where(and(eq(t.mntRepairs.status, "complete"), gte(t.mntRepairs.endedAt, since), realOnly(t.mntRepairs.isSample, demo))),
  ]);
  const ids = closed.map((r) => r.id);
  const guides = [...new Set(closed.map((r) => r.guideId).filter((g): g is string => !!g))];
  const [steps, points, guideSteps] = await Promise.all([
    ids.length ? db.select({ repairId: t.mntRepairSteps.repairId, doneAt: t.mntRepairSteps.doneAt }).from(t.mntRepairSteps).where(inArray(t.mntRepairSteps.repairId, ids)) : [],
    ids.length ? db.select({ repairId: t.mntLockoutPoints.repairId, confirmedAt: t.mntLockoutPoints.confirmedAt }).from(t.mntLockoutPoints).where(inArray(t.mntLockoutPoints.repairId, ids)) : [],
    guides.length ? db.select({ guideId: t.mntGuideSteps.guideId, target: t.mntGuideSteps.targetSeconds }).from(t.mntGuideSteps).where(inArray(t.mntGuideSteps.guideId, guides)) : [],
  ]);
  const target = (g: string | null) => (g ? guideSteps.filter((s) => s.guideId === g).reduce((a, s) => a + s.target, 0) : UNGUIDED_TARGET_SECONDS);
  return {
    completed: kpi(raised, (r) => r.status === "complete"),
    onTime: kpi(closed, (r) => r.lineDownSeconds !== null && r.lineDownSeconds <= target(r.guideId)),
    compliance: kpi(closed, (r) => {
      const pts = points.filter((p) => p.repairId === r.id);
      const done = steps.filter((s) => s.repairId === r.id && s.doneAt !== null).length;
      const need = r.guideId ? guideSteps.filter((s) => s.guideId === r.guideId).length : 0;
      return pts.length > 0 && pts.every((p) => p.confirmedAt !== null) && done >= need;
    }),
  };
}

export async function tpmKpis(user: CurrentUser, now = Date.now()): Promise<Kpis> {
  const [db, demo] = await Promise.all([maintDb(), showDemo(user.id)]);
  const since = new Date(now - KPI_DAYS * DAY);
  const [raised, closed] = await Promise.all([
    db.select({ status: t.mntTpmTickets.status }).from(t.mntTpmTickets).where(and(gte(t.mntTpmTickets.createdAt, since), realOnly(t.mntTpmTickets.isSample, demo))),
    db.select().from(t.mntTpmTickets).where(and(eq(t.mntTpmTickets.status, "closed"), gte(t.mntTpmTickets.closedAt, since), realOnly(t.mntTpmTickets.isSample, demo))),
  ]);
  const ids = closed.map((r) => r.id);
  const [{ steps, questions }, answers] = await Promise.all([
    checklists(db, [...new Set(closed.map((r) => r.checklistId))]),
    ids.length ? db.select().from(t.mntTpmAnswers).where(inArray(t.mntTpmAnswers.ticketId, ids)) : [],
  ]);
  return {
    completed: kpi(raised, (r) => r.status === "closed"),
    onTime: kpi(closed, (r) => !!r.closedAt && shiftOf(r.closedAt) === r.shift && r.closedAt.getTime() - r.createdAt.getTime() < 12 * HOUR),
    compliance: kpi(closed, (r) => {
      const need = steps.filter((s) => s.checklistId === r.checklistId).length;
      return r.stepsDone >= need && allPass(questions.filter((q) => q.checklistId === r.checklistId), answers.filter((a) => a.ticketId === r.id));
    }),
  };
}

export async function pmKpis(user: CurrentUser, now = Date.now()): Promise<Kpis> {
  const [db, demo] = await Promise.all([maintDb(), showDemo(user.id)]);
  const since = new Date(now - KPI_DAYS * DAY);
  const [raised, closed] = await Promise.all([
    db.select({ status: t.mntPmTickets.status }).from(t.mntPmTickets).where(and(gte(t.mntPmTickets.createdAt, since), realOnly(t.mntPmTickets.isSample, demo))),
    db.select().from(t.mntPmTickets).where(and(eq(t.mntPmTickets.status, "completed"), gte(t.mntPmTickets.completedAt, since), realOnly(t.mntPmTickets.isSample, demo))),
  ]);
  const ids = closed.map((r) => r.id);
  const [{ steps, questions }, answers] = await Promise.all([
    checklists(db, [...new Set(closed.map((r) => r.checklistId))]),
    ids.length ? db.select().from(t.mntPmAnswers).where(inArray(t.mntPmAnswers.ticketId, ids)) : [],
  ]);
  return {
    completed: kpi(raised, (r) => r.status === "completed"),
    onTime: kpi(closed, (r) => !r.daysLate),
    compliance: kpi(closed, (r) => {
      // Only the steps and questions this PM type runs (the PDF's "Applies to").
      const mine = steps.filter((s) => s.checklistId === r.checklistId && stepApplies(s.appliesTo, r.pmType)).map((s) => s.n);
      const qs = questions.filter((q) => q.checklistId === r.checklistId && mine.includes(q.step) && questionApplies(r.checklistId, q.step, q.n, r.pmType));
      return r.stepsDone >= mine.length && allPass(qs, answers.filter((a) => a.ticketId === r.id));
    }),
  };
}

export async function pdmKpis(user: CurrentUser, now = Date.now()): Promise<Kpis> {
  const [db, demo] = await Promise.all([maintDb(), showDemo(user.id)]);
  const since = new Date(now - KPI_DAYS * DAY);
  const [raised, closed] = await Promise.all([
    db.select({ status: t.mntPdmTickets.status }).from(t.mntPdmTickets).where(and(gte(t.mntPdmTickets.raisedAt, since), realOnly(t.mntPdmTickets.isSample, demo))),
    db.select().from(t.mntPdmTickets).where(and(eq(t.mntPdmTickets.status, "closed"), gte(t.mntPdmTickets.closedAt, since), realOnly(t.mntPdmTickets.isSample, demo))),
  ]);
  const ids = closed.map((r) => r.id);
  const [{ steps, questions }, answers] = await Promise.all([
    checklists(db, [...new Set(closed.map((r) => r.checklistId))]),
    ids.length ? db.select().from(t.mntPdmAnswers).where(inArray(t.mntPdmAnswers.ticketId, ids)) : [],
  ]);
  return {
    completed: kpi(raised, (r) => r.status === "closed"),
    onTime: kpi(closed, (r) => !!r.closedAt && r.closedAt.getTime() - r.raisedAt.getTime() <= (r.level === "alarm" ? DAY : 7 * DAY)),
    compliance: kpi(closed, (r) => {
      const need = steps.filter((s) => s.checklistId === r.checklistId).length;
      return r.stepsDone >= need && allPass(questions.filter((q) => q.checklistId === r.checklistId), answers.filter((a) => a.ticketId === r.id));
    }),
  };
}
