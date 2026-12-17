// A horizontal level bar for a sensor on the PdM list cards: green (normal), amber (warning) and red (alarm) zones, a
// black marker at today's reading, the warning and alarm numbers under the bar and "Normal · Warning · Alarm" above.
// Flipped (red on the left) for a sensor that alarms when it reads below its levels, like cooling water flow.
import { cx } from "@/components/ds";

/** The zones' share of the bar: normal, warning, alarm. */
const SHARE = [0.46, 0.31, 0.23];

export interface Level {
  current: number;
  warning: number;
  alarm: number;
  /** Alarm when the reading is below the levels. */
  low: boolean;
  warningLabel: string;
  alarmLabel: string;
}

/** Where a reading sits on the bar, 0 to 1, in the high direction (normal on the left). */
function position(v: number, warning: number, alarm: number): number {
  const span = Math.abs(alarm - warning) || 1;
  const sign = alarm >= warning ? 1 : -1;
  // Normal runs from 1.5 spans before the warning level; alarm runs 0.75 spans past the alarm level.
  const x = ((v - warning) * sign) / span; // 0 at warning, 1 at alarm
  let p: number;
  if (x < 0) p = SHARE[0] * (1 + x / 1.5);
  else if (x < 1) p = SHARE[0] + SHARE[1] * x;
  else p = SHARE[0] + SHARE[1] + SHARE[2] * ((x - 1) / 0.75);
  return Math.min(1, Math.max(0, p));
}

export function LevelBar({ level, className }: { level: Level; className?: string }) {
  const p = position(level.current, level.warning, level.alarm);
  const left = level.low ? 1 - p : p;
  const zones = [
    { label: "Normal", share: SHARE[0], cls: "bg-primary" },
    { label: "Warning", share: SHARE[1], cls: "bg-amber" },
    { label: "Alarm", share: SHARE[2], cls: "bg-red" },
  ];
  const order = level.low ? [...zones].reverse() : zones;
  // Boundaries from the left: between the first and second zone, and the second and third.
  const b1 = order[0].share;
  const b2 = order[0].share + order[1].share;
  const [l1, l2] = level.low ? [level.alarmLabel, level.warningLabel] : [level.warningLabel, level.alarmLabel];
  return (
    <div className={cx("flex w-full flex-col gap-1", className)} data-testid="level-bar" data-low={level.low}>
      <div className="flex text-[10px] font-semibold text-muted" aria-hidden>
        {order.map((z) => (
          <span key={z.label} style={{ width: `${z.share * 100}%` }} className="truncate text-center" data-testid="level-label">
            {z.label}
          </span>
        ))}
      </div>
      <div className="relative h-2.5" role="img" aria-label={`Reading ${level.current}: ${p >= SHARE[0] + SHARE[1] ? "alarm" : p >= SHARE[0] ? "warning" : "normal"}`}>
        <div className="flex h-full overflow-hidden rounded-full">
          {order.map((z) => (
            <span key={z.label} style={{ width: `${z.share * 100}%` }} className={cx("h-full", z.cls)} />
          ))}
        </div>
        <span className="absolute -top-1 h-[18px] w-[3px] -translate-x-1/2 rounded-full bg-ink ring-2 ring-surface" style={{ left: `${left * 100}%` }} data-testid="level-marker" />
      </div>
      <div className="relative h-3.5 text-[10px] text-muted">
        <span className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `${b1 * 100}%` }} data-testid="level-number">
          {l1}
        </span>
        <span className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `${b2 * 100}%` }} data-testid="level-number">
          {l2}
        </span>
      </div>
    </div>
  );
}
