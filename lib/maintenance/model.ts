// Maintenance: what the repair screen and the homes show, and the time maths. Shared by server and client code.
import { PLANT_TIME_ZONE } from "@/lib/config";

/** "12 Oct, 09:14" on the plant's clock. Fixed zone and locale, so server and browser match. */
export function fmtDayTime(at: number): string {
  const d = new Date(at);
  const day = d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", timeZone: PLANT_TIME_ZONE });
  return `${day}, ${fmtTime(at)}`;
}

/** "08:45" on the plant's clock. */
export function fmtTime(at: number): string {
  return new Date(at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: PLANT_TIME_ZONE });
}

/** "12 Oct" on the plant's clock. */
export function fmtDay(at: number): string {
  return new Date(at).toLocaleDateString("en-GB", { day: "2-digit", month: "short", timeZone: PLANT_TIME_ZONE });
}

export type RepairStatus = "not_started" | "in_progress" | "paused" | "complete";

export const REPAIR_STATUS_LABEL: Record<RepairStatus, string> = {
  not_started: "Not started",
  in_progress: "In progress",
  paused: "Paused",
  complete: "Complete",
};

export type StepKind = "plain" | "lockout" | "readings";

export interface Pause {
  from: number;
  to: number | null;
}

/** Readings at the "Find the cause" step. `match`: they fit the PS-3 failure pattern. */
export interface Readings {
  ps3: number;
  gauge: number;
  match: boolean;
}

export interface StepView {
  n: number;
  phase: string;
  title: string;
  todo: string;
  correct: string;
  targetSeconds: number;
  kind: StepKind;
  points: string[];
  startedAt: number | null;
  doneAt: number | null;
  /** Seconds on the step from earlier openings (paused time left out). The open span is added live. */
  activeSeconds: number;
  redone: boolean;
  readings: Readings | null;
}

export interface Hint {
  lead: string;
  text: string;
}

export interface RepairView {
  id: string;
  workOrder: string;
  status: RepairStatus;
  technician: string;
  asset: { name: string; shortName: string; unit: string };
  fault: { code: string; label: string; shortLabel: string };
  guide: { name: string; revision: string };
  andonAt: number;
  startedAt: number | null;
  endedAt: number | null;
  currentStep: number;
  pauses: Pause[];
  steps: StepView[];
  lockout: { point: number; label: string; confirmedAt: number | null }[];
  /** Fixed hints for a step, by step number. */
  stepHints: Record<number, Hint>;
  /** Shown on Repair complete when the cause was confirmed. */
  causeHint: Hint | null;
  /** Median repair time of the same fault on any asset, repairs finished before this andon call. Seconds. */
  medianSeconds: number | null;
  /** When the fastest earlier repair of this fault finished: its video is the guide video. */
  fastestAt: number | null;
  visits: number;
  lineDownSeconds: number | null;
  repairSeconds: number | null;
  cause: string | null;
  partUsed: string | null;
  clips: number;
  discrepancies: number;
}

/** The step whose time is the "Repair" time: the one that replaces the part. */
export const REPAIR_STEP = 6;

/** The readings that match the PS-3 failure pattern: the sensor reads (near) zero while the gauge shows pressure. */
export function ps3Pattern(ps3: number, gauge: number): boolean {
  return ps3 <= 5 && gauge >= 50;
}

/** Time from `from` to `to` without the paused spans. */
export function activeMs(from: number, to: number, pauses: Pause[]): number {
  let ms = Math.max(0, to - from);
  for (const p of pauses) {
    const a = Math.max(from, p.from);
    const b = Math.min(to, p.to ?? to);
    if (b > a) ms -= b - a;
  }
  return Math.max(0, ms);
}

/** A step's time so far, seconds: earlier openings plus the open span, without pauses. */
export function stepSeconds(s: StepView, now: number, pauses: Pause[]): number | null {
  if (s.startedAt === null && s.activeSeconds === 0) return null;
  const open = s.startedAt !== null && s.doneAt === null ? activeMs(s.startedAt, now, pauses) / 1000 : 0;
  return s.activeSeconds + open;
}

/** h:mm, from seconds: 73 min → "1:13", 2 min → "0:02". */
export function fmtHm(seconds: number): string {
  const m = Math.max(0, Math.round(seconds / 60));
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;
}

/** "38 min" */
export function fmtMin(seconds: number): string {
  return `${Math.round(seconds / 60)} min`;
}

export function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** A step's look in the squares: green right first time, amber done again, outline current, grey not yet. */
export function stepLook(s: StepView, current: number, complete: boolean): "right" | "redone" | "current" | "todo" {
  if (!complete && s.n === current) return "current";
  if (s.doneAt === null) return "todo";
  return s.redone ? "redone" : "right";
}

/** The actions the repair screen sends. */
export type RepairAction =
  | { type: "lockout"; point: number }
  | { type: "readings"; ps3: number; gauge: number }
  | { type: "next"; step: number }
  | { type: "back"; step: number }
  | { type: "pause" }
  | { type: "resume" }
  | { type: "discrepancy"; text: string };

export function parseAction(v: unknown): RepairAction | null {
  if (!v || typeof v !== "object") return null;
  const a = v as Record<string, unknown>;
  const int = (x: unknown) => typeof x === "number" && Number.isInteger(x) && x >= 1 && x <= 99;
  const num = (x: unknown) => typeof x === "number" && Number.isFinite(x) && x >= 0 && x <= 10_000;
  switch (a.type) {
    case "lockout":
      return int(a.point) ? { type: "lockout", point: a.point as number } : null;
    case "readings":
      return num(a.ps3) && num(a.gauge) ? { type: "readings", ps3: a.ps3 as number, gauge: a.gauge as number } : null;
    case "next":
    case "back":
      return int(a.step) ? { type: a.type, step: a.step as number } : null;
    case "pause":
    case "resume":
      return { type: a.type };
    case "discrepancy": {
      const text = typeof a.text === "string" ? a.text.trim() : "";
      return text && text.length <= 1000 ? { type: "discrepancy", text } : null;
    }
    default:
      return null;
  }
}

/**
 * The repair after one action, worked out on the screen at once (optimistic UI). Same rules as the server's
 * applyAction; returns an error message instead when the action does not fit. The server stays the record: closing
 * the repair is followed by a reload of the finished repair.
 */
export function applyLocal(v: RepairView, a: RepairAction, now: number): RepairView | string {
  const cur = v.steps[v.currentStep - 1];
  const open = v.status === "in_progress";
  const spent = (s: StepView) => s.activeSeconds + (s.startedAt !== null && s.doneAt === null ? Math.round(activeMs(s.startedAt, now, v.pauses) / 1000) : 0);
  const setStep = (n: number, f: (s: StepView) => StepView) => v.steps.map((s) => (s.n === n ? f(s) : s));
  if (a.type === "discrepancy") return { ...v, discrepancies: v.discrepancies + 1 };
  if (v.status === "complete") return "This repair is complete.";
  if (a.type === "pause") return open ? { ...v, status: "paused", pauses: [...v.pauses, { from: now, to: null }] } : "The repair is not running.";
  if (a.type === "resume") return v.status === "paused" ? { ...v, status: "in_progress", pauses: v.pauses.map((p) => (p.to === null ? { ...p, to: now } : p)) } : v;
  if (!open) return "Resume the repair first.";
  if (a.type === "lockout") {
    if (cur.kind !== "lockout") return "Lock-out points are confirmed at the lock-out step.";
    return { ...v, lockout: v.lockout.map((p) => (p.point === a.point ? { ...p, confirmedAt: now } : p)) };
  }
  if (a.type === "readings") {
    if (cur.kind !== "readings") return "Readings are recorded at the Find the cause step.";
    const readings = { ps3: a.ps3, gauge: a.gauge, match: ps3Pattern(a.ps3, a.gauge) };
    return { ...v, steps: setStep(cur.n, (s) => ({ ...s, readings })) };
  }
  if (a.type === "back") {
    if (a.step !== v.currentStep - 1 || a.step < 1) return "You can go back one step at a time.";
    const steps = v.steps.map((s) =>
      s.n === cur.n ? { ...s, activeSeconds: spent(s), startedAt: null } : s.n === a.step ? { ...s, doneAt: null, startedAt: now, redone: true } : s,
    );
    return { ...v, steps, currentStep: a.step };
  }
  if (a.step !== v.currentStep) return "That step is not the current one.";
  if (cur.kind === "lockout" && v.lockout.some((p) => p.confirmedAt === null)) return "Confirm every lock-out point first.";
  if (cur.kind === "readings" && !cur.readings) return "Record both readings first.";
  const steps = v.steps.map((s) =>
    s.n === cur.n ? { ...s, doneAt: now, activeSeconds: spent(s) } : s.n === cur.n + 1 ? { ...s, startedAt: now } : s,
  );
  if (cur.n < v.steps.length) return { ...v, steps, currentStep: cur.n + 1 };
  return { ...v, steps, status: "complete", endedAt: now, lineDownSeconds: Math.round((now - v.andonAt) / 1000) };
}

/** The ticket number from ?closed= (after closing a ticket), when it looks like one. */
export function closedParam(v: string | string[] | undefined): string | null {
  return typeof v === "string" && /^[A-Z]{2,4}-[A-Z0-9-]{1,24}$/.test(v) ? v : null;
}
