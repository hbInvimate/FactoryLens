// /maintenance/technician/pdm: the Maintenance Technician's Predictive maintenance page
// (docs/maintenance/pdm/01_PdM_list_alarms_warnings_closed.png). Three columns: Alarm (act now), Warning (plan within
// 7 days) and Closed in the last 30 days, each scrolling inside its box. Tickets come from sensor alarms. On a wide
// screen the page is one screen tall.
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { Gate } from "@/components/auth/Gate";
import { ButtonLink, Card, Chip, cx } from "@/components/ds";
import { ClosedNotice } from "@/components/maintenance/ClosedNotice";
import { KpiRings } from "@/components/maintenance/KpiRings";
import { MaintShell } from "@/components/maintenance/MaintShell";
import { topUpOnPageLoad } from "@/lib/maintenance/demoTopUp";
import { pdmKpis, type Kpis } from "@/lib/maintenance/kpi";
import { LevelBar } from "@/components/maintenance/LevelBar";
import { ROLE_HOME, ROLE_LABEL } from "@/lib/auth/roles";
import { currentUser } from "@/lib/auth/server";
import { closedParam } from "@/lib/maintenance/model";
import { pdmPage, type PdmClosed, type PdmOpen, type PdmPage } from "@/lib/maintenance/pdm";
import { NotConfigured } from "@/lib/server/repo";

export const metadata = { title: "FactoryLens AI: Predictive maintenance" };

const PDM_BASE = `${ROLE_HOME.maintenance_technician}/pdm`;
const ticketHref = (id: string) => `${PDM_BASE}/${id}`;

const COLUMN = "flex min-h-0 min-w-0 flex-col gap-3 rounded-[24px] border border-line bg-surface px-4 py-4 shadow-card";
const CARD = "flex min-w-0 flex-col gap-0.5 rounded-[16px] border px-3 py-3";
const BTN = "min-h-[38px]! px-3! text-[14px]! font-bold";
const DOT = { red: "bg-red", amber: "bg-amber", green: "bg-primary" } as const;

function Column({ title, dot, count, testId, children, empty }: { title: string; dot: keyof typeof DOT; count: number; testId: string; children: ReactNode[]; empty: string }) {
  return (
    <section className={COLUMN} data-testid={testId}>
      <div className="flex items-center gap-2 px-1">
        <span aria-hidden className={cx("size-2.5 flex-none rounded-full", DOT[dot])} />
        <h2 className="min-w-0 text-[17px] font-bold">{title}</h2>
        <span className="ml-auto text-[14px] whitespace-nowrap text-muted" data-testid="column-count">
          {count}
        </span>
      </div>
      {children.length === 0 ? (
        <p className="rounded-[16px] border-2 border-dashed border-line px-4 py-6 text-center text-[15px] text-muted" data-testid="column-empty">
          {empty}
        </p>
      ) : (
        <ul className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pr-1" data-testid="column-list">
          {children}
        </ul>
      )}
    </section>
  );
}

function OpenCard({ r, newest }: { r: PdmOpen; newest: boolean }) {
  const alarm = r.level === "alarm";
  return (
    <li className={cx(CARD, alarm ? "border-red-line bg-red-soft" : "border-amber-line bg-amber-soft")} data-ticket={r.id} data-level={r.level} data-testid="pdm-open">
      <div className="flex items-center gap-2">
        <span className="text-[12px] text-muted" data-testid="ticket-no">
          {r.ticketNo}
        </span>
        {newest && (
          <span className="text-[12px] font-bold text-primary-ink" data-testid="new-label">
            NEW
          </span>
        )}
        <span className="ml-auto">
          <Chip tone={alarm ? "red" : "amber"} size="sm" className="px-2! text-[11px]!">
            {alarm ? "Alarm · act now" : "Warning · plan"}
          </Chip>
        </span>
      </div>
      <div className="flex items-start gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <b className="text-[16px] leading-snug" data-testid="machine">
            {r.machine}
          </b>
          <span className="text-[14px] font-semibold text-ink-2" data-testid="title">
            {r.title}
          </span>
          <span className="text-[13px] text-ink-2" data-testid="levels">
            {r.levels}
          </span>
          <span className="text-[13px] text-ink-2" data-testid="since">
            {r.since}
          </span>
        </div>
        <div className="flex w-[160px] flex-none flex-col items-end gap-2 pt-1">
          <span className={cx("leading-none font-bold tabular-nums", alarm ? "text-red-ink" : "text-amber-ink")} data-testid="value">
            <span className="text-[22px]">{r.value}</span>
            <span className="text-[12px]">&nbsp;{r.unit}</span>
          </span>
          <LevelBar level={r.bar} />
        </div>
      </div>
      <ButtonLink variant="primary" href={ticketHref(r.id)} className={cx(BTN, "mt-2 w-fit")} data-testid="open-ticket-button">
        Open ticket →
      </ButtonLink>
    </li>
  );
}

function ClosedCard({ r }: { r: PdmClosed }) {
  return (
    <li className={cx(CARD, "border-line bg-surface")} data-ticket={r.id} data-testid="pdm-closed">
      <div className="flex items-center justify-between gap-1.5">
        <span className="min-w-0 truncate text-[12px] text-muted">
          <span data-testid="ticket-no">{r.ticketNo}</span> · {r.closed}
        </span>
        <Chip tone="green" size="sm" className="flex-none px-2! text-[11px]!">
          Closed · fixed
        </Chip>
      </div>
      <b className="text-[14px] leading-snug">{r.machine}</b>
      <span className="text-[13px] text-ink-2">{r.title}</span>
      {r.outcome && <span className="text-[12px] text-muted">{r.outcome}</span>}
    </li>
  );
}

function Body({ p }: { p: PdmPage }) {
  return (
    <div className="grid min-h-0 flex-1 gap-4 lg:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,0.9fr)] xl:grid-rows-[minmax(0,1fr)]">
      <Column title="Alarm · act now" dot="red" count={p.alarm.length} testId="pdm-col-alarm" empty="No sensor alarms.">
        {p.alarm.map((r, i) => (
          <OpenCard key={r.id} r={r} newest={i === 0} />
        ))}
      </Column>
      <Column title="Warning · plan within 7 days" dot="amber" count={p.warning.length} testId="pdm-col-warning" empty="No sensor warnings.">
        {p.warning.map((r) => (
          <OpenCard key={r.id} r={r} newest={false} />
        ))}
      </Column>
      <Column title="Closed · last 30 days" dot="green" count={p.closed.length} testId="pdm-col-closed" empty="No PdM tickets closed in the last 30 days.">
        {p.closed.map((r) => (
          <ClosedCard key={r.id} r={r} />
        ))}
      </Column>
    </div>
  );
}

async function Content({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await connection();
  const [user, sp] = await Promise.all([currentUser(), searchParams]);
  if (!user) return null;
  const closedNo = closedParam(sp.closed);
  let p: PdmPage;
  let kpis: Kpis;
  try {
    await topUpOnPageLoad(user);
    [p, kpis] = await Promise.all([pdmPage(user), pdmKpis(user)]);
  } catch (e) {
    if (e instanceof NotConfigured) return <Card className="px-6 py-5 text-[17px]">{e.message}</Card>;
    throw e;
  }
  return (
    <>
      <div className="flex flex-col gap-1">
        <span className="text-[13px] font-semibold tracking-[0.12em] text-muted uppercase" data-testid="eyebrow">
          {ROLE_LABEL[user.role]} · Press shop &amp; Body shop
        </span>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-[30px] leading-tight font-bold">Predictive maintenance</h1>
          {p.demo && (
            <Chip tone="amber" size="sm">
              Demo data
            </Chip>
          )}
        </div>
        <p className="text-[16px] text-muted" data-testid="page-sub">
          Today, {p.todayLabel} · tickets come from sensor alarms, not a calendar
          {p.machines.length > 0 && ` · ${p.machines.length} machines: ${p.machines.join(", ")}`} · dashed lines: amber = warning, red = alarm
        </p>
      </div>
      <KpiRings kpis={kpis} onTimeHint="alarm within 24 h, warning within 7 days" />
      {closedNo && <ClosedNotice text={`${closedNo} closed`} />}
      <Body p={p} />
    </>
  );
}

export default function PdmHome({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <Gate area="maint" next={PDM_BASE}>
      <MaintShell area="maint" current={{ costCenter: "predictive-maintenance" }}>
        <main className="page-main flex flex-1 flex-col gap-5 xl:h-[calc(100dvh-3.5rem)] xl:max-h-[calc(100dvh-3.5rem)] xl:flex-none xl:overflow-hidden">
          <Suspense fallback={<p className="text-[17px] text-muted">Loading…</p>}>
            <Content searchParams={searchParams} />
          </Suspense>
        </main>
      </MaintShell>
    </Gate>
  );
}
