// /maintenance/engineer: the Maintenance Engineer's dashboard. The same layout as the Quality Engineer's /dashboard
// (sidebar shell, header, AI banner, four KPI tiles, four cards, shifts compared, the table), screens only:
// nothing is read yet, so every number shows "—".
import type { ReactNode } from "react";
import { Gate } from "@/components/auth/Gate";
import { Card, Page } from "@/components/dashboard/light";
import { DashboardShell } from "@/components/ds/DashboardShell";
import { SHIFTS } from "@/lib/config";

export const metadata = { title: "FactoryLens AI: Maintenance Engineer dashboard" };

const DASH = "—";
const KPI = "flex min-w-0 items-center gap-4 rounded-[20px] border border-line bg-surface px-5 py-4 shadow-card";

function Kpi({ label, sub, testId }: { label: string; sub: string; testId: string }) {
  return (
    <div className={KPI}>
      <span className="flex min-w-0 flex-col">
        <span className="text-[14px] text-muted">{label}</span>
        <b className="text-[36px] leading-tight tabular-nums" data-testid={testId}>
          {DASH}
        </b>
        <span className="text-[13px] text-ink-2">{sub}</span>
      </span>
    </div>
  );
}

function Panel({ title, sub, testId, children }: { title: string; sub: string; testId: string; children: ReactNode }) {
  return (
    <Card className="flex min-w-0 flex-col gap-3 px-5 py-4" testId={testId}>
      <div className="flex flex-col">
        <h2 className="text-[18px] font-semibold">{title}</h2>
        <p className="text-[14px] text-muted">{sub}</p>
      </div>
      {children}
    </Card>
  );
}

/** Label and "—" rows inside a card. */
function Rows({ labels }: { labels: string[] }) {
  return (
    <dl className="flex flex-col divide-y divide-line">
      {labels.map((l) => (
        <div key={l} className="flex items-center justify-between gap-3 py-2 text-[15px]">
          <dt className="text-ink-2">{l}</dt>
          <dd className="font-semibold tabular-nums">{DASH}</dd>
        </div>
      ))}
    </dl>
  );
}

const COLUMNS = ["Started", "Work order", "Asset", "Fault", "Technician", "Status", "Downtime", "Repair time", "First-time fix"];

function Body() {
  return (
    <>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <div className="flex flex-col">
          <h1 className="text-[30px] leading-tight font-bold">Dashboard</h1>
          <p className="text-[15px] text-muted" data-testid="dashboard-sub">
            All assets · last 30 days
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-4 rounded-[20px] border border-primary-line bg-primary-soft px-5 py-4" data-testid="ai-banner">
        <span className="flex size-10 flex-none items-center justify-center rounded-[12px] bg-primary text-[15px] font-bold text-on-strong">AI</span>
        <p className="min-w-0 flex-1 text-[16px] text-ink">
          <b className="text-primary-ink">No repairs to analyse yet.</b> Suggestions to cut downtime and repeat failures will show here.
        </p>
      </div>

      <div className="grid items-stretch gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Repairs · complete" sub="complete · in progress · waiting for parts" testId="tile-repairs" />
        <Kpi label="Mean time to repair (MTTR)" sub="median · target" testId="tile-mttr" />
        <Kpi label="Mean time between failures (MTBF)" sub="per asset, last 30 days" testId="tile-mtbf" />
        <Kpi label="Downtime" sub="line-down hours, last 30 days" testId="tile-downtime" />
      </div>

      <div className="grid items-stretch gap-4 xl:grid-cols-2">
        <Panel title="First-time fix" sub="Repairs fixed on the first visit" testId="card-first-time-fix">
          <Rows labels={["First-time fix rate", "Second visits", "Goal"]} />
        </Panel>
        <Panel title="Where the time goes · per step" sub="Median repair time per guide step against the target" testId="card-step-times">
          <Rows labels={["Lock-out", "Diagnosis", "Repair", "Test and hand back"]} />
        </Panel>
        <Panel title="Top failure modes" sub="The faults that stop the line most often" testId="card-failure-modes">
          <Rows labels={["1st", "2nd", "3rd"]} />
        </Panel>
        <Panel title="Repeat failures" sub="Assets that failed again within 30 days" testId="card-repeat-failures">
          <Rows labels={["Assets with a repeat failure", "Repeat failures", "Spare parts used"]} />
        </Panel>
      </div>

      <Panel title="Shifts compared" sub="Repairs, repair time and first-time fix per shift" testId="card-shifts">
        <div className="grid gap-3 sm:grid-cols-3">
          {SHIFTS.map((s) => (
            <div key={s.id} className="flex flex-col gap-1 rounded-[14px] border border-line px-4 py-3">
              <span className="text-[15px] font-semibold">
                Shift {s.id} · {s.start}–{s.end}
              </span>
              <span className="text-[14px] text-ink-2">Repairs {DASH} · Repair time {DASH} · First-time fix {DASH}</span>
            </div>
          ))}
        </div>
      </Panel>

      <div id="repairs" className="flex flex-wrap items-center gap-3 pt-2">
        <h2 className="text-[20px] font-semibold">Repairs</h2>
      </div>
      <Card className="overflow-x-auto px-0 py-0" testId="repairs-table">
        <table className="w-full text-left text-[14px]">
          <thead className="border-b border-line text-muted">
            <tr>
              {COLUMNS.map((c) => (
                <th key={c} className="px-4 py-3 font-semibold whitespace-nowrap">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              {COLUMNS.map((c) => (
                <td key={c} className="px-4 py-3 text-muted">
                  {DASH}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </Card>
      <p className="text-[13px] text-muted">MTTR = average time from the andon call to the line running again. MTBF = running time between breakdowns of the same asset.</p>
    </>
  );
}

export default function MaintenanceEngineerPage() {
  return (
    <Gate area="maint_engineer" next="/maintenance/engineer">
      <DashboardShell nav="maint_engineer" area="maint_engineer">
        <Page>
          <main className="page-main flex min-h-dvh flex-col gap-4">
            <Body />
          </main>
        </Page>
      </DashboardShell>
    </Gate>
  );
}
