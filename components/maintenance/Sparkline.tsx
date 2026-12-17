// A trend line: the sensor's last 14 days, with dashed lines at the warning (amber) and alarm (red) levels and a dot
// on the latest reading. Small on the PdM list cards; `fluid` fills the width of the PdM ticket's chart card.
// Plain SVG, no client code.
import type { Trend } from "@/lib/maintenance/pdm";

export function Sparkline({ trend, width = 150, height = 56, fluid = false, className }: { trend: Trend; width?: number; height?: number; fluid?: boolean; className?: string }) {
  const { points, warning, alarm } = trend;
  const w = fluid ? 1000 : width;
  const pad = fluid ? 8 : 4;
  const size = fluid ? { width: "100%", height, preserveAspectRatio: "none" as const } : { width, height };
  if (points.length === 0) {
    return (
      <svg {...size} viewBox={`0 0 ${w} ${height}`} className={className} role="img" aria-label="No readings yet" data-testid="sparkline">
        <text x={w / 2} y={height / 2} textAnchor="middle" dominantBaseline="middle" className="fill-subtle text-[11px]">
          no readings yet
        </text>
      </svg>
    );
  }
  const values = [...points.map((p) => p.value), warning, alarm];
  let lo = Math.min(...values);
  let hi = Math.max(...values);
  const room = (hi - lo || 1) * 0.12;
  lo -= room;
  hi += room;
  const t0 = points[0].at;
  const t1 = points[points.length - 1].at;
  const x = (at: number) => pad + (t1 === t0 ? (w - 2 * pad) / 2 : ((at - t0) / (t1 - t0)) * (w - 2 * pad));
  const y = (v: number) => pad + (1 - (v - lo) / (hi - lo)) * (height - 2 * pad);
  const line = points.map((p, i) => `${i ? "L" : "M"}${x(p.at).toFixed(1)},${y(p.value).toFixed(1)}`).join(" ");
  const last = points[points.length - 1];
  // Strokes keep their width when the fluid chart is stretched; the dot is a zero-length round-capped line for the same reason.
  const keep = { vectorEffect: "non-scaling-stroke" as const };
  return (
    <svg {...size} viewBox={`0 0 ${w} ${height}`} className={className} role="img" aria-label="Last 14 days" data-testid="sparkline">
      <line x1={pad} x2={w - pad} y1={y(warning)} y2={y(warning)} className="stroke-amber" strokeWidth={1} strokeDasharray="4 4" {...keep} />
      <line x1={pad} x2={w - pad} y1={y(alarm)} y2={y(alarm)} className="stroke-red" strokeWidth={1} strokeDasharray="4 4" {...keep} />
      <path d={line} fill="none" className="stroke-ink" strokeWidth={fluid ? 2 : 1.5} strokeLinejoin="round" strokeLinecap="round" {...keep} />
      <line x1={x(last.at)} x2={x(last.at)} y1={y(last.value)} y2={y(last.value)} className={fluid ? "stroke-red" : "stroke-ink"} strokeWidth={fluid ? 8 : 5} strokeLinecap="round" {...keep} />
    </svg>
  );
}
