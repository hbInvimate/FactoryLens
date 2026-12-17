// The PM ticket screen's shared model (docs/maintenance/pm 02 and 03): what the screen shows, the actions it sends and
// the rules for a step being complete. Used on the server and in the browser. Questions work as on a TPM ticket
// (lib/maintenance/tpmModel.ts): the same kinds, limits and SAFETY lines.
import { answerKey, questionState, type TpmAnswer, type TpmQuestion } from "./tpmModel";

export type PmStatus = "open" | "in_progress" | "paused" | "completed" | "missed";

export const PM_STATUS_LABEL: Record<PmStatus, string> = {
  open: "Not started",
  in_progress: "In progress",
  paused: "Paused",
  completed: "Completed",
  missed: "Missed",
};

/**
 * Questions that only some PM types ask, inside a step that more types run ("checklist:step.question").
 * Presses: a 500 h PM tops the oil up, a 2,000 h PM changes it. Lines: the quarterly PM adds the calibration certificate.
 */
export const QUESTION_TYPES: Record<string, string[]> = {
  "pm-hu:3.4": ["500h"],
  "pm-hu:3.5": ["2000h"],
  "pm-al:3.9": ["quarterly"],
  "pm-al:4.9": ["quarterly"],
};

/** The step of a PM type's checklist runs for this type: empty appliesTo = every type. */
export const stepApplies = (appliesTo: string[], pmType: string) => appliesTo.length === 0 || appliesTo.includes(pmType);
export const questionApplies = (checklistId: string, step: number, question: number, pmType: string) => {
  const only = QUESTION_TYPES[`${checklistId}:${step}.${question}`];
  return !only || only.includes(pmType);
};

export interface PmStep {
  /** The step's number in the PDF checklist ("4" for Grease & inspect, also on a monthly PM that skips step 3). */
  n: number;
  phase: string;
  title: string;
  intro: string;
  /** The station of a line step ("ST-20"). */
  station: string | null;
  questions: TpmQuestion[];
}

export interface PmKitPart {
  n: number;
  /** "Return filter HF-R-25" */
  name: string;
  qty: number;
  unit: string;
  /** The PDF step it is used at, or null. */
  step: number | null;
  spare: boolean;
  /** Recorded as used on this ticket, or null when not recorded yet. */
  used: number | null;
}

export interface PmExtraPart {
  n: number;
  name: string;
  qty: number;
  unit: string;
}

export interface PmTicketView {
  id: string;
  ticketNo: string;
  machine: string;
  area: string;
  pmType: string;
  pmTypeLabel: string;
  checklistId: string;
  plan: { code: string; revision: string };
  technician: string;
  status: PmStatus;
  /** "Today 07:00–09:00", "Due Tue 15 Dec". */
  when: string;
  /** "Due at 10,000 h" or "Weekly". */
  due: string;
  counterHours: number | null;
  lockoutPoints: number;
  /** The stations of a line ("ST-10" … "ST-50"), each with the step it is on (null: not on this PM type). */
  stations: { code: string; step: number | null }[];
  currentStep: number;
  /** Only the steps this PM type runs, in order. */
  steps: PmStep[];
  answers: Record<string, TpmAnswer>;
  kit: PmKitPart[];
  extras: PmExtraPart[];
  repairWorkOrders: string[];
  demo: boolean;
}

export type PmAction =
  | { type: "answer"; step: number; question: number; value: string | null; number: number | null }
  | { type: "next"; step: number }
  | { type: "pause" }
  | { type: "resume" }
  | { type: "repair"; text: string }
  | { type: "part"; kit: number; qty: number }
  | { type: "extra"; name: string; qty: number; unit: string }
  | { type: "close" };

const int = (v: unknown) => (typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= 50 ? v : null);
const qty = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 10_000 ? v : null);

/** A PmAction from untrusted JSON, or null. */
export function parsePmAction(v: unknown): PmAction | null {
  if (!v || typeof v !== "object") return null;
  const a = v as Record<string, unknown>;
  switch (a.type) {
    case "answer": {
      const step = int(a.step);
      const question = int(a.question);
      const value = typeof a.value === "string" && a.value.length <= 80 ? a.value : null;
      const number = typeof a.number === "number" && Number.isFinite(a.number) && Math.abs(a.number) < 1e7 ? a.number : null;
      return step && question ? { type: "answer", step, question, value, number } : null;
    }
    case "next": {
      const step = int(a.step);
      return step ? { type: "next", step } : null;
    }
    case "repair": {
      const text = typeof a.text === "string" ? a.text.trim().slice(0, 200) : "";
      return text ? { type: "repair", text } : null;
    }
    case "part": {
      const kit = int(a.kit);
      const n = qty(a.qty);
      return kit && n !== null ? { type: "part", kit, qty: n } : null;
    }
    case "extra": {
      const name = typeof a.name === "string" ? a.name.trim().slice(0, 80) : "";
      const n = qty(a.qty);
      const unit = typeof a.unit === "string" ? a.unit.trim().slice(0, 10) : "";
      return name && n !== null && n > 0 ? { type: "extra", name, qty: n, unit } : null;
    }
    case "pause":
    case "resume":
    case "close":
      return { type: a.type };
    default:
      return null;
  }
}

/** The "Problem found that needs a repair ticket?" question of a step, if it has one. */
export const problemQuestion = (s: PmStep) => s.questions.find((q) => q.shortLabel === "Problem found") ?? null;

const NO_TAGS: never[] = [];
export const pmQuestionState = (v: Pick<PmTicketView, "answers">, step: number, q: TpmQuestion) => questionState({ answers: v.answers, tags: NO_TAGS }, step, q);

/** Why the step cannot be finished yet, or null when it can. */
export function pmStepBlock(v: Pick<PmTicketView, "answers" | "steps" | "repairWorkOrders">, step: number): string | null {
  const s = v.steps.find((x) => x.n === step);
  if (!s) return "No such step.";
  const states = s.questions.map((q) => pmQuestionState(v, step, q));
  if (states.some((x) => x.safetyStop)) return "A SAFETY line is not done. Do not continue until it is.";
  if (states.some((x) => !x.answered)) return "Finish the checklist to continue";
  const p = problemQuestion(s);
  if (p && v.answers[answerKey(step, p.n)]?.value === "Yes" && v.repairWorkOrders.length === 0) return "Create the repair ticket to continue";
  return null;
}

export const pmStepDone = (v: Pick<PmTicketView, "answers" | "steps" | "repairWorkOrders">, step: number) => pmStepBlock(v, step) === null;

/** The step after `step` on this ticket, or null on the last one. */
export function nextStepOf(v: Pick<PmTicketView, "steps">, step: number): number | null {
  const i = v.steps.findIndex((s) => s.n === step);
  return i >= 0 && i < v.steps.length - 1 ? v.steps[i + 1].n : null;
}

/** "used", "8 used", "spare", "step 4", or "not used". `position`: the step's place on this ticket (1-based). */
export function partStatus(p: PmKitPart, position: (n: number) => number | null): { text: string; tone: "green" | "gray" } {
  if (p.used !== null) return { text: p.used === p.qty ? "used" : `${p.used} used`, tone: p.used > 0 ? "green" : "gray" };
  if (p.spare) return { text: "spare", tone: "gray" };
  const at = p.step === null ? null : position(p.step);
  return { text: at === null ? "not used" : `step ${at}`, tone: "gray" };
}
