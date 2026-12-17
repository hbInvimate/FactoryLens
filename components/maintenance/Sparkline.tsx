// A small trend line: the sensor's last 14 days, with dashed lines at the warning (amber) and alarm (red) levels and a
// dot on the latest reading. Plain SVG, drawn on the server.
import type { Trend } from "@/lib/maintenance/pdm";

export function Sparkline({ trend, width = 150, height = 56, className }: { trend: Trend; width?: number; height?: number; className?: string }) {
  const { points, warning, alarm } = trend;
  const pad = 4;
  if (points.length === 0) {
    return (
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className={className} role="img" aria-label="No readings yet" data-testid="sparkline">
        <text x={width / 2} y={height / 2} textAnchor="middle" dominantBaseline="middle" className="fill-subtle text-[11px]">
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
  const x = (at: number) => pad + (t1 === t0 ? (width - 2 * pad) / 2 : ((at - t0) / (t1 - t0)) * (width - 2 * pad));
  const y = (v: number) => pad + (1 - (v - lo) / (hi - lo)) * (height - 2 * pad);
  const line = points.map((p, i) => `${i ? "L" : "M"}${x(p.at).toFixed(1)},${y(p.value).toFixed(1)}`).join(" ");
  const last = points[points.length - 1];
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className={className} role="img" aria-label="Last 14 days" data-testid="sparkline">
      <line x1={pad} x2={width - pad} y1={y(warning)} y2={y(warning)} className="stroke-amber" strokeWidth={1} strokeDasharray="3 3" />
      <line x1={pad} x2={width - pad} y1={y(alarm)} y2={y(alarm)} className="stroke-red" strokeWidth={1} strokeDasharray="3 3" />
      <path d={line} fill="none" className="stroke-ink" strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(last.at)} cy={y(last.value)} r={2.5} className="fill-ink" />
    </svg>
  );
}
