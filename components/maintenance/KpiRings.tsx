// Three rings under a task page's title: Completed, On time and Compliance over the last 30 days, each with the % in
// the middle and "x of y" underneath. Green at 90% and up, amber 75–89%, red below 75%; a grey ring with "0 of 0" when
// there is nothing to count (Show demo data OFF on a demo-only database). Plain SVG, drawn on the server.
import { cx } from "@/components/ds";
import { KPI_DAYS, type Kpi, type Kpis } from "@/lib/maintenance/kpi";

const R = 26;
const C = 2 * Math.PI * R;

function tone(k: Kpi) {
  if (k.of === 0) return { ring: "stroke-line-strong", text: "text-muted", name: "none" };
  const pct = (k.n / k.of) * 100;
  if (pct >= 90) return { ring: "stroke-primary", text: "text-primary-ink", name: "green" };
  if (pct >= 75) return { ring: "stroke-amber", text: "text-amber-ink", name: "amber" };
  return { ring: "stroke-red", text: "text-red-ink", name: "red" };
}

function Ring({ label, k, testId }: { label: string; k: Kpi; testId: string }) {
  const pct = k.of ? Math.round((k.n / k.of) * 100) : null;
  const tn = tone(k);
  return (
    <div className="flex min-w-[150px] flex-1 items-center gap-3 rounded-[18px] border border-line bg-surface px-4 py-2.5 shadow-card" data-testid={testId} data-tone={tn.name}>
      <svg width={64} height={64} viewBox="0 0 64 64" className="flex-none" role="img" aria-label={`${label}: ${pct === null ? "nothing yet" : `${pct}%`}`}>
        <circle cx={32} cy={32} r={R} fill="none" className="stroke-surface-3" strokeWidth={7} />
        {k.of > 0 && (
          <circle
            cx={32}
            cy={32}
            r={R}
            fill="none"
            className={tn.ring}
            strokeWidth={7}
            strokeLinecap="round"
            strokeDasharray={`${(C * k.n) / k.of} ${C}`}
            transform="rotate(-90 32 32)"
          />
        )}
        {k.of === 0 && <circle cx={32} cy={32} r={R} fill="none" className={tn.ring} strokeWidth={7} />}
        <text x={32} y={33} textAnchor="middle" dominantBaseline="middle" className={cx("fill-current text-[14px] font-bold", tn.text)} data-testid="kpi-pct">
          {pct === null ? "—" : `${pct}%`}
        </text>
      </svg>
      <div className="flex min-w-0 flex-col leading-tight">
        <span className="text-[15px] font-semibold">{label}</span>
        <span className="text-[13px] text-muted" data-testid="kpi-count">
          {k.n} of {k.of}
        </span>
      </div>
    </div>
  );
}

export function KpiRings({ kpis, onTimeHint }: { kpis: Kpis; /** "within target repair time", "in the same shift" … */ onTimeHint: string }) {
  return (
    <section className="flex flex-none flex-col gap-1.5" aria-label={`Last ${KPI_DAYS} days`} data-testid="kpi-rings">
      <span className="text-[12px] font-semibold tracking-[0.1em] text-muted uppercase">
        Last {KPI_DAYS} days · all technicians · on time = {onTimeHint}
      </span>
      <div className="flex flex-wrap gap-3">
        <Ring label="Completed" k={kpis.completed} testId="kpi-completed" />
        <Ring label="On time" k={kpis.onTime} testId="kpi-on-time" />
        <Ring label="Compliance" k={kpis.compliance} testId="kpi-compliance" />
      </div>
    </section>
  );
}
