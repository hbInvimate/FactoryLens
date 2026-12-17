// The PdM ticket screen's shared model (docs/maintenance/pdm 02 and 03): what the screen shows, the actions it sends
// and the rules for a step being complete. Used on the server and in the browser. Questions work as on TPM and PM
// tickets (lib/maintenance/tpmModel.ts). Extra rules: a "Repair ticket" answer of Yes needs the repair ticket made;
// step 5's readings must be back in range, the cause written down, and a linked repair finished before closing.
import { answerKey, inLimits, questionState, type TpmAnswer, type TpmQuestion } from "./tpmModel";

export type PdmStatus = "open" | "in_progress" | "paused" | "closed";

export const PDM_STATUS_LABEL: Record<PdmStatus, string> = {
  open: "Not started",
  in_progress: "In progress",
  paused: "Paused",
  closed: "Closed",
};

export interface PdmStep {
  n: number;
  phase: string;
  title: string;
  intro: string;
  questions: TpmQuestion[];
}

export interface PdmTicketView {
  id: string;
  ticketNo: string;
  /** "Hydraulic press HU-2 (Cold press 2)", "Assembly line AL-1 (Body side) · ST-30 gun R31" */
  machine: string;
  title: string;
  level: "warning" | "alarm";
  status: PdmStatus;
  /** "Today 05:40" */
  raised: string;
  sensor: {
    code: string;
    point: string;
    measures: string;
    unit: string;
    /** "7.4 mm/s", "+17 %" */
    now: string;
    /** "warning 4.5 mm/s", "warning below 6 L/min" */
    warningText: string;
    alarmText: string;
  };
  checklist: { code: string; revision: string };
  technician: string;
  /** The line's stations and this ticket's, for the station row ("ST-30 · R31"); empty on a press. */
  stations: string[];
  station: string | null;
  stationLabel: string | null;
  trend: { points: { at: number; value: number }[]; warning: number; alarm: number };
  currentStep: number;
  steps: PdmStep[];
  answers: Record<string, TpmAnswer>;
  repair: { workOrder: string; done: boolean } | null;
  cause: string;
  outcome: string;
  /** "Kinked or crushed hose · 6×": closed tickets of this checksheet in the last 12 months. */
  usualCauses: { cause: string; n: number }[];
  demo: boolean;
}

export type PdmAction =
  | { type: "answer"; step: number; question: number; value: string | null; number: number | null }
  | { type: "next"; step: number }
  | { type: "pause" }
  | { type: "resume" }
  | { type: "repair"; text: string }
  | { type: "note"; cause: string; outcome: string }
  | { type: "close" };

const int = (v: unknown) => (typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= 50 ? v : null);
const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** A PdmAction from untrusted JSON, or null. */
export function parsePdmAction(v: unknown): PdmAction | null {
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
      const t = text(a.text, 200);
      return t ? { type: "repair", text: t } : null;
    }
    case "note":
      return { type: "note", cause: text(a.cause, 120), outcome: text(a.outcome, 160) };
    case "pause":
    case "resume":
    case "close":
      return { type: a.type };
    default:
      return null;
  }
}

export const repairQuestion = (s: PdmStep) => s.questions.find((q) => q.shortLabel === "Repair ticket") ?? null;
const NO_TAGS: never[] = [];
export const pdmQuestionState = (v: Pick<PdmTicketView, "answers">, step: number, q: TpmQuestion) => questionState({ answers: v.answers, tags: NO_TAGS }, step, q);

/** The step-5 readings not back in range yet. */
export function outOfRange(v: Pick<PdmTicketView, "answers" | "steps">): TpmQuestion[] {
  const last = v.steps[v.steps.length - 1];
  if (!last) return [];
  return last.questions.filter((q) => {
    if (q.kind !== "number") return false;
    const x = v.answers[answerKey(last.n, q.n)]?.number;
    return x !== null && x !== undefined && !inLimits(q, x);
  });
}

type Rules = Pick<PdmTicketView, "answers" | "steps" | "repair" | "cause" | "outcome">;

/** Why the step cannot be finished yet, or null when it can. */
export function pdmStepBlock(v: Rules, step: number): string | null {
  const s = v.steps.find((x) => x.n === step);
  if (!s) return "No such step.";
  const states = s.questions.map((q) => pdmQuestionState(v, step, q));
  if (states.some((x) => x.safetyStop)) return "A SAFETY line is not done. Do not continue until it is.";
  if (states.some((x) => !x.answered)) return "Finish the checklist to continue";
  const r = repairQuestion(s);
  if (r && v.answers[answerKey(step, r.n)]?.value === "Yes" && !v.repair) return "Create the repair ticket to continue";
  if (s === v.steps[v.steps.length - 1]) {
    const bad = outOfRange(v);
    if (bad.length) return `${bad[0].shortLabel} is not back in range yet`;
    if (!v.cause || !v.outcome) return "Write the cause and what was done";
    if (v.repair && !v.repair.done) return `Repair ${v.repair.workOrder} is still open`;
  }
  return null;
}

export const pdmStepDone = (v: Rules, step: number) => pdmStepBlock(v, step) === null;

export function nextPdmStep(v: Pick<PdmTicketView, "steps">, step: number): number | null {
  const i = v.steps.findIndex((s) => s.n === step);
  return i >= 0 && i < v.steps.length - 1 ? v.steps[i + 1].n : null;
}
