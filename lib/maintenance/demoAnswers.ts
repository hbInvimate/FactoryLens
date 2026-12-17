// Answers for closed demo tickets (TPM, PM, PdM), so the Compliance ring on the task pages has something to measure:
// every question answered with a passing answer (the first option, or a reading inside its limits). `miss` leaves one
// question unanswered on a ticket, for the few that are not compliant.
import { inArray } from "drizzle-orm";
import type { AnyDb } from "@/db/client";
import * as t from "@/db/schema";

type Question = typeof t.mntTpmChecklistQuestions.$inferSelect;

/** A passing answer: the first option, or a reading in the middle of its limits. */
export function passingAnswer(q: Question): { value: string | null; number: number | null } {
  if (q.kind !== "number") return { value: q.options[0] ?? null, number: null };
  const n = q.min !== null && q.max !== null ? (q.min + q.max) / 2 : q.max !== null ? (q.max > 0 ? q.max * 0.8 : q.max) : q.min !== null ? q.min + 1 : 1;
  return { value: null, number: Math.round(n * 100) / 100 };
}

export async function questionsOf(db: AnyDb, checklistIds: string[]): Promise<Question[]> {
  if (!checklistIds.length) return [];
  return db.select().from(t.mntTpmChecklistQuestions).where(inArray(t.mntTpmChecklistQuestions.checklistId, checklistIds));
}

/** Answer rows for one ticket: every question passed, except the first one when `miss`. */
export function answersFor(ticketId: string, questions: Question[], at: Date, miss = false) {
  return questions.slice(miss ? 1 : 0).map((q) => ({ ticketId, step: q.step, question: q.n, ...passingAnswer(q), answeredAt: at }));
}

/** Inserts in batches, so one statement stays small. */
export async function insertChunks<T>(rows: T[], insert: (chunk: T[]) => PromiseLike<unknown>, size = 400): Promise<void> {
  for (let i = 0; i < rows.length; i += size) await insert(rows.slice(i, i + size));
}
