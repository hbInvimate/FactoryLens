// The TPM ticket screen's shared model (screens 03-16): what the screen shows, the actions it sends, and the rules for
// a step being complete. Used on the server and in the browser.

export type TpmStatus = "not_started" | "in_progress" | "paused" | "closed";
export type QuestionKind = "done" | "yes_no" | "choice" | "number";
export type TagColour = "red" | "white";

export const TPM_STATUS_LABEL: Record<TpmStatus, string> = {
  not_started: "Not started",
  in_progress: "In progress",
  paused: "Paused",
  closed: "Closed",
};

export interface TpmQuestion {
  /** 1-based within the step: question 3 of step 3 is "3.3". */
  n: number;
  label: string;
  shortLabel: string;
  hint: string;
  kind: QuestionKind;
  options: string[];
  /** The answers that ask for a photo and add an abnormality tag ("Leak found"). */
  tagAnswers: string[];
  min: number | null;
  max: number | null;
  unit: string | null;
  safety: boolean;
}

export interface TpmStep {
  n: number;
  phase: string;
  title: string;
  intro: string;
  questions: TpmQuestion[];
}

export interface TpmAnswer {
  value: string | null;
  number: number | null;
}

export interface TpmPhoto {
  label: string;
  url: string | null;
}

export interface TpmTag {
  n: number;
  colour: TagColour;
  text: string;
  step: number;
  question: number | null;
  photos: TpmPhoto[];
  immediateStop: boolean;
  repairWorkOrder: string | null;
}

export interface TpmTicketView {
  id: string;
  ticketNo: string;
  machine: string;
  /** "HU-2": "HU-2 has 4 lock-out points". */
  unit: string;
  area: string;
  shift: string;
  checklist: { name: string; code: string; revision: string };
  technician: string;
  status: TpmStatus;
  createdAt: number;
  startedAt: number | null;
  closedAt: number | null;
  durationSeconds: number | null;
  currentStep: number;
  lockoutPoints: number;
  steps: TpmStep[];
  /** Keyed "step.question". */
  answers: Record<string, TpmAnswer>;
  tags: TpmTag[];
  demo: boolean;
}

export const answerKey = (step: number, question: number) => `${step}.${question}`;

/** Photos are resized in the browser; this is the most one data URL may be. */
export const MAX_PHOTO_CHARS = 400_000;
export const MAX_PHOTOS = 4;

export type TpmAction =
  | { type: "answer"; step: number; question: number; value: string | null; number: number | null }
  | { type: "tag"; step: number; question: number; text: string; colour: TagColour; photos: string[] }
  | { type: "next"; step: number }
  | { type: "pause" }
  | { type: "resume" }
  | { type: "repair"; tag: number }
  | { type: "close" };

const int = (v: unknown) => (typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= 50 ? v : null);

/** A TpmAction from untrusted JSON, or null. */
export function parseTpmAction(v: unknown): TpmAction | null {
  if (!v || typeof v !== "object") return null;
  const a = v as Record<string, unknown>;
  switch (a.type) {
    case "answer": {
      const step = int(a.step);
      const question = int(a.question);
      const value = typeof a.value === "string" && a.value.length <= 80 ? a.value : null;
      const number = typeof a.number === "number" && Number.isFinite(a.number) && Math.abs(a.number) < 1e6 ? a.number : null;
      return step && question ? { type: "answer", step, question, value, number } : null;
    }
    case "tag": {
      const step = int(a.step);
      const question = int(a.question);
      const text = typeof a.text === "string" ? a.text.trim().slice(0, 200) : "";
      const colour = a.colour === "white" ? "white" : a.colour === "red" ? "red" : null;
      const photos = Array.isArray(a.photos) ? a.photos : null;
      if (!step || !question || !colour || !photos || photos.length > MAX_PHOTOS) return null;
      if (!photos.every((p) => typeof p === "string" && p.length <= MAX_PHOTO_CHARS && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(p))) return null;
      return { type: "tag", step, question, text, colour, photos: photos as string[] };
    }
    case "next": {
      const step = int(a.step);
      return step ? { type: "next", step } : null;
    }
    case "repair": {
      const tag = int(a.tag);
      return tag ? { type: "repair", tag } : null;
    }
    case "pause":
    case "resume":
    case "close":
      return { type: a.type };
    default:
      return null;
  }
}

/**
 * A SAFETY line where either answer is allowed, because the hint says what to do: "If No: stop the press and tell the
 * shift lead", "If Yes: replace it in step 4".
 */
const noIsAllowed = (q: TpmQuestion) => /^If (No|Yes)\b/.test(q.hint);

export function inLimits(q: TpmQuestion, x: number): boolean {
  return (q.min === null || x >= q.min) && (q.max === null || x <= q.max);
}

/** "limit 20–55 °C", "must read 0 bar". */
export function limitText(q: TpmQuestion): string | null {
  if (q.min === null && q.max === null) return null;
  const u = q.unit ? ` ${q.unit}` : "";
  if (q.min !== null && q.min === q.max) return `must read ${q.min}${u}`;
  if (q.min !== null && q.max !== null) return `limit ${q.min}–${q.max}${u}`;
  return q.min !== null ? `at least ${q.min}${u}` : `at most ${q.max}${u}`;
}

export interface QuestionState {
  answered: boolean;
  /** Asks for a photo and a tag. */
  needsTag: boolean;
  /** A SAFETY line not done: do not continue. */
  safetyStop: boolean;
  /** A reading outside its limit (not a SAFETY line): shown, does not block. */
  outOfLimit: boolean;
}

export function questionState(v: Pick<TpmTicketView, "answers" | "tags">, step: number, q: TpmQuestion): QuestionState {
  const a = v.answers[answerKey(step, q.n)];
  const given = q.kind === "number" ? a?.number !== null && a?.number !== undefined : !!a?.value && q.options.includes(a.value);
  const needsTag = given && q.kind !== "number" && q.tagAnswers.includes(a!.value!);
  const tag = v.tags.find((t) => t.step === step && t.question === q.n);
  const tagDone = !needsTag || (!!tag && tag.text.length > 0 && tag.photos.length > 0);
  const ok = !given ? true : q.kind === "number" ? inLimits(q, a!.number!) : a!.value === q.options[0] || noIsAllowed(q);
  return {
    answered: given && tagDone,
    needsTag,
    safetyStop: given && q.safety && !ok,
    outOfLimit: given && !q.safety && q.kind === "number" && !inLimits(q, a!.number!),
  };
}

/** Why the step cannot be finished yet, or null when it can. */
export function stepBlock(v: Pick<TpmTicketView, "answers" | "tags" | "steps">, step: number): string | null {
  const s = v.steps.find((x) => x.n === step);
  if (!s) return "No such step.";
  const states = s.questions.map((q) => questionState(v, step, q));
  if (states.some((x) => x.safetyStop)) return "A SAFETY line is not done. Do not continue until it is.";
  if (states.some((x) => !x.answered)) return "Finish the checklist to continue";
  if (step === v.steps.length && v.tags.some((t) => t.colour === "red" && !t.repairWorkOrder)) return "Create a repair ticket for each red tag";
  return null;
}

export const stepDone = (v: Pick<TpmTicketView, "answers" | "tags" | "steps">, step: number) => stepBlock(v, step) === null;
