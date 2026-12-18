// /maintenance/technician/pm: the Maintenance Technician's Preventive maintenance page
// (docs/maintenance/pm/01_PM_list_past_due_today_coming_up.png). Four columns: Past due, Today, Coming up (next
// 7 days) and finished tickets older than a month, which scrolls inside its box. Tickets show 7 days before they
// are due. On a wide screen the page is one screen tall.
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { Gate } from "@/components/auth/Gate";
import { ButtonLink, Card, Chip, cx } from "@/components/ds";
import { AskForSlot } from "@/components/maintenance/AskForSlot";
import { ClosedNotice } from "@/components/maintenance/ClosedNotice";
import { KpiRings } from "@/components/maintenance/KpiRings";
import { MaintShell } from "@/components/maintenance/MaintShell";
import { topUpOnPageLoad } from "@/lib/maintenance/demoTopUp";
import { pmKpis, type Kpis } from "@/lib/maintenance/kpi";
import { ROLE_HOME, ROLE_LABEL } from "@/lib/auth/roles";
import { currentUser } from "@/lib/auth/server";
import { closedParam } from "@/lib/maintenance/model";
import { PM_LEAD_DAYS, pmClosedText, pmPage, type PmComing, type PmDone, type PmPage, type PmPastDue, type PmToday } from "@/lib/maintenance/pm";
import { NotConfigured } from "@/lib/server/repo";

export const metadata = { title: "FactoryLens AI: Preventive maintenance" };

const PM_BASE = `${ROLE_HOME.maintenance_technician}/pm`;
const ticketHref = (id: string) => `${PM_BASE}/${id}`;

const COLUMN = "flex min-h-0 min-w-0 flex-col gap-3 rounded-[24px] border border-line bg-surface px-4 py-4 shadow-card";
const CARD = "flex min-w-0 flex-col gap-0.5 rounded-[16px] border px-3 py-3";
const BTN = "min-h-[38px]! px-3! text-[14px]! font-bold";
const DOT = { red: "bg-red", green: "bg-primary", amber: "bg-amber", gray: "bg-subtle" } as const;

function Column({ title, dot, count, testId, children, empty }: { title: string; dot: keyof typeof DOT; count: string; testId: string; children: ReactNode[]; empty: string }) {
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

function TicketNo({ children }: { children: string }) {
  return (
    <span className="text-[12px] text-muted" data-testid="ticket-no">
      {children}
    </span>
  );
}

function PastDueCard({ r }: { r: PmPastDue }) {
  return (
    <li className={cx(CARD, "border-red-line bg-red-soft")} data-ticket={r.id} data-testid="pm-past-due">
      <div className="flex items-center justify-between gap-2">
        <TicketNo>{r.ticketNo}</TicketNo>
        <Chip tone="red" size="sm">
          <span data-testid="overdue">{r.daysOverdue === 1 ? "1 day overdue" : `${r.daysOverdue} days overdue`}</span>
        </Chip>
      </div>
      <b className="text-[16px] leading-snug">{r.machine}</b>
      <span className="text-[14px] font-semibold text-ink-2">{r.type}</span>
      <span className="text-[13px] text-ink-2">{r.wasDue}</span>
      <span className="text-[13px] text-ink-2" data-testid="note">
        {r.note}
      </span>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <ButtonLink variant="primary" href={ticketHref(r.id)} className={BTN} data-testid="start-now">
          Start now
        </ButtonLink>
        {r.noSlot && <AskForSlot id={r.id} />}
      </div>
    </li>
  );
}

function TodayCard({ r, newest }: { r: PmToday; newest: boolean }) {
  return (
    <li className={cx(CARD, "border-primary-line bg-primary-soft")} data-ticket={r.id} data-testid="pm-today">
      <div className="flex items-center gap-2">
        <TicketNo>{r.ticketNo}</TicketNo>
        {newest && (
          <span className="text-[12px] font-bold text-primary-ink" data-testid="new-label">
            NEW
          </span>
        )}
        {r.slot && (
          <span className="ml-auto" data-testid="slot">
            <Chip tone="blue" size="sm">
              {r.slot}
            </Chip>
          </span>
        )}
      </div>
      <b className="text-[16px] leading-snug">{r.machine}</b>
      <span className="text-[14px] font-semibold text-ink-2">{r.type}</span>
      {r.lines.map((l) => (
        <span key={l} className="text-[13px] text-ink-2">
          {l}
        </span>
      ))}
      <ButtonLink
        variant={newest ? "primary" : "secondary"}
        href={ticketHref(r.id)}
        className={cx(BTN, "mt-2 w-fit")}
        data-testid="open-ticket-button"
      >
        Open ticket →
      </ButtonLink>
    </li>
  );
}

function ComingCard({ r }: { r: PmComing }) {
  return (
    <li className={cx(CARD, "border-line bg-surface")} data-ticket={r.id} data-testid="pm-coming">
      <div className="flex items-center justify-between gap-2">
        <TicketNo>{r.ticketNo}</TicketNo>
        <Chip tone="amber" size="sm">
          {r.due}
        </Chip>
      </div>
      <div className="flex items-start gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <b className="text-[16px] leading-snug">{r.machine}</b>
          <span className="text-[14px] font-semibold text-ink-2">{r.type}</span>
          <span className="text-[13px] text-ink-2">{r.info}</span>
        </div>
        <div className="flex w-12 flex-none flex-col items-center pt-1" data-testid="countdown">
          <b className="text-[26px] leading-none tabular-nums" data-testid="days">
            {r.days}
          </b>
          <span className="text-[12px] text-muted">{r.days === 1 ? "day" : "days"}</span>
        </div>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-3" aria-hidden>
        <div className="h-full rounded-full bg-amber" style={{ width: `${Math.min(100, Math.round((r.days / PM_LEAD_DAYS) * 100))}%` }} data-testid="days-bar" />
      </div>
    </li>
  );
}

function DoneCard({ r }: { r: PmDone }) {
  return (
    <li className={cx(CARD, "border-line bg-surface")} data-ticket={r.id} data-testid="pm-done">
      <div className="flex items-center justify-between gap-1.5">
        <span className="min-w-0 truncate text-[12px] text-muted">
          <span data-testid="ticket-no">{r.ticketNo}</span> · {r.due}
        </span>
        <span className="flex-none" data-testid="outcome">
          <Chip tone={r.outcome.tone} size="sm" className="px-2! text-[11px]!">
            {r.outcome.text}
          </Chip>
        </span>
      </div>
      <b className="text-[14px] leading-snug">{r.machine}</b>
      <span className="text-[13px] text-ink-2">{r.type}</span>
      <span className="text-[12px] text-muted">{r.who}</span>
    </li>
  );
}

function Body({ p }: { p: PmPage }) {
  return (
    <div className="grid min-h-0 flex-1 gap-4 md:grid-cols-2 xl:grid-cols-4 xl:grid-rows-[minmax(0,1fr)]">
      <Column title="Past due" dot="red" count={String(p.pastDue.length)} testId="pm-col-past-due" empty="Nothing past due.">
        {p.pastDue.map((r) => (
          <PastDueCard key={r.id} r={r} />
        ))}
      </Column>
      <Column title="Today" dot="green" count={`${p.today.length} scheduled`} testId="pm-col-today" empty="No PM due today.">
        {p.today.map((r, i) => (
          <TodayCard key={r.id} r={r} newest={i === 0} />
        ))}
      </Column>
      <Column title="Coming up · next 7 days" dot="amber" count={String(p.coming.length)} testId="pm-col-coming" empty="Nothing due in the next 7 days.">
        {p.coming.map((r) => (
          <ComingCard key={r.id} r={r} />
        ))}
      </Column>
      <Column title="Older than a month" dot="gray" count={`${p.doneCount}${p.done.length > 6 ? " · scroll" : ""}`} testId="pm-col-done" empty="No finished PM tickets older than a month.">
        {p.done.map((r) => (
          <DoneCard key={r.id} r={r} />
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
  let p: PmPage;
  let kpis: Kpis;
  let closed: string | null = null;
  try {
    await topUpOnPageLoad(user);
    [p, closed, kpis] = await Promise.all([pmPage(user), closedNo ? pmClosedText(closedNo) : null, pmKpis(user)]);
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
          <h1 className="text-[30px] leading-tight font-bold">Preventive maintenance</h1>
          {p.demo && (
            <Chip tone="amber" size="sm">
              Demo data
            </Chip>
          )}
        </div>
        <p className="text-[16px] text-muted" data-testid="page-sub">
          Today, {p.todayLabel} · tickets appear {PM_LEAD_DAYS} days before they&apos;re due
          {p.machines.length > 0 && ` · ${p.machines.length} machines: ${p.machines.join(", ")}`} · history on the right
        </p>
      </div>
      <KpiRings kpis={kpis} onTimeHint="done by the due date" />
      {closed && <ClosedNotice text={closed} />}
      <Body p={p} />
    </>
  );
}

export default function PmHome({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <Gate area="maint" next={PM_BASE}>
      <MaintShell area="maint" current={{ costCenter: "preventive-maintenance" }}>
        <main className="page-main flex flex-1 flex-col gap-5 xl:h-[calc(100dvh-3.5rem)] xl:max-h-[calc(100dvh-3.5rem)] xl:flex-none xl:overflow-hidden">
          <Suspense fallback={<p className="text-[17px] text-muted">Loading…</p>}>
            <Content searchParams={searchParams} />
          </Suspense>
        </main>
      </MaintShell>
    </Gate>
  );
}
