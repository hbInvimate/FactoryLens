// The dashboard's filters live in the URL, so a view can be shared and survives a reload.
import type { ShiftId } from "@/lib/config";
import type { Range } from "./metrics";

export interface DashParams {
  station: string;
  range: Range;
  shift: ShiftId | null;
  sample: boolean;
  /** Sessions table: only sessions with a deviation at this step. */
  dev: number | null;
}

export function parseShift(v: unknown): ShiftId | null {
  return v === "A" || v === "B" || v === "C" ? v : null;
}

export function parseDev(v: unknown): number | null {
  const n = Number(v);
  return Number.isInteger(n) && n >= 1 && n <= 12 ? n : null;
}

/**
 * Where the Quality Engineer's four screens are. The Maintenance pages show the same screens under their own
 * addresses, which carry the picked maintenance type (?type=tpm): see components/maintenance/InsightScreens.tsx.
 */
export interface EngineerPaths {
  dashboard: string;
  updateSop: string;
  sop: string;
  measurements: string;
}

export const QUALITY_PATHS: EngineerPaths = {
  dashboard: "/quality/engineer",
  updateSop: "/quality/engineer/update-sop",
  sop: "/quality/engineer/sop",
  measurements: "/quality/engineer/measurements",
};

/** `base` with these query parameters added. A query already on `base` (?type=tpm) is kept, first. */
export function withQuery(base: string, q: URLSearchParams | Record<string, string>): string {
  const [path, own] = base.split("?");
  const s = new URLSearchParams(own);
  for (const [k, v] of new URLSearchParams(q)) s.set(k, v);
  const qs = s.toString();
  return qs ? `${path}?${qs}` : path;
}

/** The URL of a view with these filters. `base`: the page (/quality/engineer, /quality/engineer/sop). */
export function dashHref(p: DashParams, change: Partial<DashParams> = {}, base = QUALITY_PATHS.dashboard): string {
  const q = { ...p, ...change };
  const s = new URLSearchParams({ station: q.station, range: q.range, shift: q.shift ?? "all", sample: q.sample ? "1" : "0" });
  if (q.dev) s.set("dev", String(q.dev));
  return withQuery(base, s);
}
