// /maintenance/technician/tpm: the Maintenance Technician's TPM page (screens 01 and 02 in docs/maintenance/tpm/screens).
// Left: every closed ticket, newest first, scrolling inside its box. Right: their open tickets, newest on top.
// On a wide screen the page is one screen tall.
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Gate } from "@/components/auth/Gate";
import { ButtonLink, Card, Chip, cx } from "@/components/ds";
import { ClosedNotice } from "@/components/maintenance/ClosedNotice";
import { ResetTpmDemo } from "@/components/maintenance/ResetTpmDemo";
import { KpiRings } from "@/components/maintenance/KpiRings";
import { MaintShell } from "@/components/maintenance/MaintShell";
import { topUpOnPageLoad } from "@/lib/maintenance/demoTopUp";
import { tpmKpis, type Kpis } from "@/lib/maintenance/kpi";
import { ROLE_LABEL, ROLE_HOME } from "@/lib/auth/roles";
import { currentUser } from "@/lib/auth/server";
import { closedParam } from "@/lib/maintenance/model";
import { tpmPage, type TpmClosed, type TpmOpen, type TpmPage } from "@/lib/maintenance/tpm";
import { NotConfigured } from "@/lib/server/repo";

export const metadata = { title: "FactoryLens AI: Total productive maintenance (TPM)" };

const BOX = "flex min-h-0 min-w-0 flex-col gap-4 rounded-[24px] border border-line bg-surface px-[18px] py-5 shadow-card";
const STATUS: Record<TpmOpen["status"], { label: string; tone: "red" | "amber" | "blue" }> = {
  not_started: { label: "Not started", tone: "red" },
  in_progress: { label: "In progress", tone: "blue" },
  paused: { label: "Paused", tone: "amber" },
};

function ClosedCard({ r }: { r: TpmClosed }) {
  return (
    <li className="flex min-w-0 flex-col gap-0.5 rounded-[16px] border border-line bg-surface px-3.5 py-3" data-ticket={r.id} data-testid="closed-ticket">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[13px] text-muted" data-testid="ticket-no">
          {r.ticketNo}
        </span>
        <Chip tone="green" size="sm">
          Closed
        </Chip>
      </div>
      <b className="truncate text-[16px]">{r.machine}</b>
      <span className="truncate text-[14px] text-ink-2">{r.when}</span>
      <span className="truncate text-[14px] text-ink-2">{r.who}</span>
      <span className="pt-0.5" data-testid="ticket-tags">
        <Chip tone={r.tags.tone} size="sm" className="max-w-full truncate">
          {r.tags.text}
        </Chip>
      </span>
    </li>
  );
}

function OpenCard({ r, newest }: { r: TpmOpen; newest: boolean }) {
  const s = STATUS[r.status];
  return (
    <li
      className={cx("flex min-w-0 flex-col gap-0.5 rounded-[16px] px-3.5 py-3", newest ? "border-2 border-primary bg-primary-soft" : "border border-line bg-surface")}
      data-ticket={r.id}
      data-status={r.status}
      data-testid="open-ticket"
    >
      <div className="flex items-center gap-2">
        <span className="text-[13px] text-muted" data-testid="ticket-no">
          {r.ticketNo}
        </span>
        {newest && (
          <span className="rounded-full bg-primary px-2 py-0.5 text-[11px] font-bold text-on-strong" data-testid="new-label">
            NEW
          </span>
        )}
        <span className="ml-auto" data-testid="ticket-status">
          <Chip tone={s.tone} size="sm">
            {s.label}
          </Chip>
        </span>
      </div>
      <Link href={`${ROLE_HOME.maintenance_technician}/tpm/${r.id}`} className="text-[17px] leading-snug font-bold break-words hover:underline" data-testid="open-ticket-link">
        {r.machine}
      </Link>
      <span className="text-[14px] text-ink-2">{r.when}</span>
      <span className="text-[14px] text-ink-2">{r.detail}</span>
      {newest && (
        <ButtonLink variant="primary" href={`${ROLE_HOME.maintenance_technician}/tpm/${r.id}`} className="mt-2 w-fit text-[15px] font-bold" data-testid="open-ticket-button">
          Open ticket →
        </ButtonLink>
      )}
    </li>
  );
}

function Body({ p }: { p: TpmPage }) {
  return (
    <div className="grid min-h-0 flex-1 gap-5 lg:grid-cols-[minmax(0,1fr)_380px] lg:grid-rows-[minmax(0,1fr)]">
      <section className={BOX} data-testid="past-tickets">
        <div className="flex flex-wrap items-baseline justify-between gap-2 px-1">
          <h2 className="text-[20px] font-bold">Past tickets · closed</h2>
          <span className="text-[14px] text-muted" data-testid="closed-count">
            {p.closedCount} closed{p.closed.length > 9 ? " · scroll for more" : ""}
          </span>
        </div>
        {p.closed.length === 0 ? (
          <p className="rounded-[16px] border-2 border-dashed border-line px-6 py-6 text-center text-[16px] text-muted" data-testid="no-closed-tickets">
            No closed TPM tickets yet.
          </p>
        ) : (
          <ul className="grid min-h-0 flex-1 auto-rows-min content-start gap-3 overflow-y-auto pr-1 sm:grid-cols-2 xl:grid-cols-3" data-testid="closed-list">
            {p.closed.map((r) => (
              <ClosedCard key={r.id} r={r} />
            ))}
          </ul>
        )}
      </section>
      <section className={cx(BOX, "self-start lg:max-h-full")} data-testid="open-tickets">
        <div className="flex items-baseline justify-between gap-2 px-1">
          <h2 className="text-[20px] font-bold">Open tickets</h2>
          <span className="text-[14px] text-muted" data-testid="open-count">
            {p.open.length} open
          </span>
        </div>
        {p.open.length === 0 ? (
          <p className="rounded-[16px] border-2 border-dashed border-line px-6 py-6 text-center text-[16px] text-ink-2" data-testid="no-open-tickets">
            No open TPM tickets.
            <br />
            New ones appear here at the start of each shift.
          </p>
        ) : (
          <ul className="flex min-h-0 flex-col gap-3 overflow-y-auto" data-testid="open-list">
            {p.open.map((r, i) => (
              <OpenCard key={r.id} r={r} newest={i === 0} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

async function Content({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await connection();
  const [user, sp] = await Promise.all([currentUser(), searchParams]);
  const closedNo = closedParam(sp.closed);
  if (!user) return null;
  let p: TpmPage;
  let kpis: Kpis;
  try {
    await topUpOnPageLoad(user);
    [p, kpis] = await Promise.all([tpmPage(user), tpmKpis(user)]);
  } catch (e) {
    if (e instanceof NotConfigured) return <Card className="px-6 py-5 text-[17px]">{e.message}</Card>;
    throw e;
  }
  return (
    <>
      <div className="flex flex-col gap-1">
        <span className="text-[13px] font-semibold tracking-[0.12em] text-muted uppercase" data-testid="eyebrow">
          {ROLE_LABEL[user.role]} · Press shop · Shift {p.shift}
        </span>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-[30px] leading-tight font-bold">Total productive maintenance (TPM)</h1>
          {p.demo && (
            <Chip tone="amber" size="sm">
              Demo data
            </Chip>
          )}
          {p.showDemo && <ResetTpmDemo />}
        </div>
        <p className="text-[16px] text-muted">Open tickets on the right, newest first. Past closed tickets on the left.</p>
      </div>
      <KpiRings kpis={kpis} onTimeHint="closed in the same shift" />
      {closedNo && <ClosedNotice text={`${closedNo} closed`} />}
      <Body p={p} />
    </>
  );
}

export default function TpmHome({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <Gate area="maint" next="/maintenance/technician/tpm">
      <MaintShell area="maint" current={{ costCenter: "tpm" }}>
        <main className="page-main flex flex-1 flex-col gap-5 lg:h-[calc(100dvh-3.5rem)] lg:max-h-[calc(100dvh-3.5rem)] lg:flex-none lg:overflow-hidden">
          <Suspense fallback={<p className="text-[17px] text-muted">Loading…</p>}>
            <Content searchParams={searchParams} />
          </Suspense>
        </main>
      </MaintShell>
    </Gate>
  );
}
