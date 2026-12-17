// /maintenance/technician: the Maintenance Technician's Repairs (Breakdown repair). Their breakdown tickets (Start or Continue:
// the asset, fault and guide come from the ticket), Before you start, and all their past repairs (#past).
import { connection } from "next/server";
import { Suspense } from "react";
import { Gate } from "@/components/auth/Gate";
import { ButtonLink, Card, Chip, cx, type ChipTone } from "@/components/ds";
import { ClosedNotice } from "@/components/maintenance/ClosedNotice";
import { MaintShell } from "@/components/maintenance/MaintShell";
import { PastRepairs, type PastRepair } from "@/components/maintenance/PastRepairs";
import { TicketStart } from "@/components/maintenance/TicketStart";
import { currentUser } from "@/lib/auth/server";
import { REPAIR_STATUS_LABEL, closedParam, fmtDayTime } from "@/lib/maintenance/model";
import { maintTechHome, pastRepairs, type MaintTechHome, type Priority } from "@/lib/maintenance/server";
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
        <ul className="grid gap-3 2xl:grid-cols-2" data-testid="ticket-list">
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
                  <ButtonLink variant="primary" href={`/maintenance/technician/repair/${r.id}`} className="min-h-[56px] px-7 text-[18px] font-bold whitespace-nowrap" aria-label={`Continue ${label}`}>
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
  let past: PastRepair[];
  try {
    [h, past] = await Promise.all([maintTechHome(user), pastRepairs(user)]);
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
      {closedNo && <ClosedNotice text={`${closedNo} closed`} />}
      <div className="grid items-start gap-4 xl:grid-cols-[1.6fr_1fr]">
        <Tickets h={h} />
        <BeforeYouStart h={h} />
      </div>
      <PastRepairs rows={past} />
    </>
  );
}

export default function MaintenanceHome({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return (
    <Gate area="maint" next="/maintenance/technician">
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
