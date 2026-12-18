// /maintenance/technician: the Maintenance Technician's home (Breakdown repair). Their breakdown tickets (Start or Continue: the
// asset, fault and guide come from the ticket), their recent repairs, and Before you start.
import { ROLE_HOME } from "@/lib/auth/roles";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Gate } from "@/components/auth/Gate";
import { ButtonLink, Card, Chip, cx, type ChipTone } from "@/components/ds";
import { ClosedNotice } from "@/components/maintenance/ClosedNotice";
import { KpiRings } from "@/components/maintenance/KpiRings";
import { MaintShell } from "@/components/maintenance/MaintShell";
import { topUpOnPageLoad } from "@/lib/maintenance/demoTopUp";
import { breakdownKpis, type Kpis } from "@/lib/maintenance/kpi";
import { TicketStart } from "@/components/maintenance/TicketStart";
import { currentUser } from "@/lib/auth/server";
import { REPAIR_STATUS_LABEL, closedParam, fmtDayTime, fmtMin } from "@/lib/maintenance/model";
import { maintTechHome, type MaintTechHome, type Priority } from "@/lib/maintenance/server";
import { NotConfigured } from "@/lib/server/repo";

export const metadata = { title: "FactoryLens AI: Repairs" };

const PRIORITY_TONE: Record<Priority, ChipTone> = { urgent: "red", high: "amber", normal: "blue", low: "gray" };
const PRIORITY_LABEL: Record<Priority, string> = { urgent: "Urgent", high: "High", normal: "Normal", low: "Low" };

/** The breakdown tickets assigned to this technician: by priority, then newest first. */
function Tickets({ h }: { h: MaintTechHome }) {
  return (
    <section className="flex min-w-0 flex-col gap-4 rounded-[22px] border border-line bg-surface px-6 py-5 shadow-card" data-testid="tickets">
      <h2 className="text-[22px] font-bold">Your breakdown tickets</h2>
      {h.tickets.length > 0 ? (
        <ul className="grid gap-3 lg:grid-cols-2" data-testid="ticket-list">
          {h.tickets.map((r) => {
            const going = r.status === "in_progress";
            const paused = r.status === "paused";
            const label = `${r.workOrder} · ${r.machine}`;
            return (
              <li
                key={r.id}
                data-repair={r.id}
                data-status={r.status}
                data-priority={r.priority}
                data-testid="ticket"
                className={cx("flex items-center gap-4 rounded-[18px] bg-surface p-[18px]", going ? "border-2 border-primary" : "border border-line")}
              >
                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <b className="text-[15px] text-muted" data-testid="ticket-no">
                      {r.workOrder}
                    </b>
                    <span data-testid="ticket-priority">
                      <Chip tone={PRIORITY_TONE[r.priority]} size="sm">
                        {PRIORITY_LABEL[r.priority]}
                      </Chip>
                    </span>
                    <span
                      className={cx("inline-flex flex-none items-center gap-1.5 rounded-full px-2.5 py-1 text-[13px] font-semibold", going ? "bg-amber-soft text-amber-ink" : "bg-surface-2 text-ink-2")}
                      data-testid="repair-status"
                    >
                      <span aria-hidden className={cx("size-2 rounded-full", going ? "bg-amber" : paused ? "bg-line-strong" : "bg-primary")} />
                      {REPAIR_STATUS_LABEL[r.status]}
                    </span>
                  </div>
                  <b className="text-[20px] leading-tight break-words" data-testid="ticket-machine">
                    {r.machine}
                  </b>
                  <p className="truncate text-[15px] text-ink-2">
                    <span data-testid="ticket-fault">{r.fault}</span> · raised <span data-testid="ticket-raised">{fmtDayTime(r.andonAt)}</span>
                  </p>
                </div>
                {r.status === "not_started" ? (
                  <TicketStart id={r.id} label={label} />
                ) : (
                  <ButtonLink variant="primary" href={`${ROLE_HOME.maintenance_technician}/repair/${r.id}`} className="min-h-[56px] px-7 text-[18px] font-bold whitespace-nowrap" aria-label={`Continue ${label}`}>
                    ▶ Continue
                  </ButtonLink>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="rounded-[16px] border-2 border-dashed border-line px-6 py-6 text-center text-[16px] text-muted" data-testid="no-tickets">
          No breakdown tickets assigned to you.
        </p>
      )}
    </section>
  );
}

function Recent({ h }: { h: MaintTechHome }) {
  return (
    <section className="flex min-w-0 flex-col gap-4 rounded-[22px] border border-line bg-surface px-6 py-5 shadow-card" data-testid="recent">
      <h2 className="text-[22px] font-bold">Recent repairs</h2>
      {h.recent.length === 0 ? (
        <p className="text-[15px] text-muted">No finished repairs yet.</p>
      ) : (
        <ul className="flex min-h-[147px] flex-1 basis-0 flex-col flex-wrap content-start overflow-hidden" data-testid="recent-repairs">
          {/* As many rows as fit (at least 3): rows that do not fit wrap into a hidden column. */}
          {h.recent.map((r) => (
            <li key={r.id} className="flex h-[49px] w-full flex-none items-center gap-x-6 border-b border-line text-[16px]" data-repair={r.id}>
              <b className="w-[120px] whitespace-nowrap">{fmtDayTime(r.endedAt)}</b>
              <span className="min-w-0 flex-1 truncate">
                {r.linked ? (
                  <Link href={`${ROLE_HOME.maintenance_technician}/repair/${r.id}`} className="hover:underline">
                    {r.title}
                  </Link>
                ) : (
                  r.title
                )}
              </span>
              <Chip tone="green" size="sm">
                Complete
              </Chip>
              <span className="w-16 text-right font-semibold tabular-nums">{r.repairSeconds === null ? "—" : fmtMin(r.repairSeconds)}</span>
              <b className="w-20 text-right text-primary-ink">{r.visits === 1 ? "First fix" : `${r.visits} visits`}</b>
            </li>
          ))}
        </ul>
      )}
      <Link href="/maintenance/technician/past" className="w-fit font-semibold text-primary-ink underline">
        See all past repairs
      </Link>
    </section>
  );
}

function BeforeYouStart({ h }: { h: MaintTechHome }) {
  return (
    <section className="flex min-w-0 flex-col gap-3 rounded-[22px] border border-line bg-surface px-6 py-5 shadow-card" data-testid="before-you-start">
      <h2 className="text-[22px] font-bold">Before you start</h2>
      {h.hint && (
        <div className="flex gap-3 rounded-[14px] bg-surface-2 px-4 py-3" data-testid="tip">
          <span className="flex size-9 flex-none items-center justify-center rounded-[10px] bg-primary text-[14px] font-bold text-on-strong">AI</span>
          <p className="text-[15px]">
            <b className="text-primary-ink">{h.hint.lead}</b> {h.hint.text}
          </p>
        </div>
      )}
      <div className="flex gap-3 rounded-[14px] bg-surface-2 px-4 py-3" data-testid="glasses">
        <span className="flex size-9 flex-none items-center justify-center rounded-[10px] border border-primary-line bg-primary-soft text-primary-ink">◉</span>
        <p className="text-[15px]">
          <b>Glasses connected</b> · camera ready
        </p>
      </div>
      <div className="flex gap-3 rounded-[14px] bg-surface-2 px-4 py-3" data-testid="guide-version">
        <span className="flex size-9 flex-none items-center justify-center rounded-[10px] border border-primary-line bg-primary-soft text-primary-ink">≡</span>
        <p className="text-[15px]">
          <b>Guide rev {h.guide.revision}</b> · {h.guide.changedSinceLast ? "updated since your last repair" : "no changes since your last repair"}
        </p>
      </div>
    </section>
  );
}

async function Body({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  await connection();
  const [user, sp] = await Promise.all([currentUser(), searchParams]);
  const closedNo = closedParam(sp.closed);
  if (!user) return null;
  let h: MaintTechHome;
  let kpis: Kpis;
  try {
    await topUpOnPageLoad(user);
    [h, kpis] = await Promise.all([maintTechHome(user), breakdownKpis(user)]);
  } catch (e) {
    if (e instanceof NotConfigured) return <Card className="px-6 py-5 text-[17px]">{e.message}</Card>;
    throw e;
  }
  return (
    <>
      <div className="flex flex-col">
        <h1 className="text-[30px] font-bold" data-testid="greeting">
          {h.greeting}
        </h1>
        <p className="text-[16px] text-muted">{h.sub}</p>
      </div>
      <KpiRings kpis={kpis} onTimeHint="within target repair time" />
      {closedNo && <ClosedNotice text={`${closedNo} closed`} />}
      <Tickets h={h} />
      {/* The bottom row fills the rest of the screen; both cards are as tall as the taller one. */}
      <div className="grid flex-1 items-stretch gap-4 xl:grid-cols-[1.6fr_1fr]">
        <Recent h={h} />
        <BeforeYouStart h={h} />
      </div>
    </>
  );
}

export default function MaintenanceHome({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <Gate area="maint" next={ROLE_HOME.maintenance_technician}>
      <MaintShell area="maint" current={{ costCenter: "breakdown", page: "repairs" }}>
        <main className="page-main flex flex-1 flex-col gap-5">
          <Suspense fallback={<p className="text-[17px] text-muted">Loading…</p>}>
            <Body searchParams={searchParams} />
          </Suspense>
        </main>
      </MaintShell>
    </Gate>
  );
}
