// /maintenance/supervisor: the Maintenance Supervisor's home (screen 05). Read-only: every technician's breakdowns
// running now and the last 7 days. Watch live, Open live view, Watch replay and See all in Tasks open "Coming soon".
import { ROLE_HOME } from "@/lib/auth/roles";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Gate } from "@/components/auth/Gate";
import { BigRing } from "@/components/check/CheckMetrics";
import { ButtonLink, Card, Chip, cx } from "@/components/ds";
import { CountUp } from "@/components/ds/CountUp";
import { LineDown } from "@/components/maintenance/LineDown";
import { MaintPage } from "@/components/maintenance/MaintShell";
import { RFT_GOAL_PERCENT } from "@/lib/config";
import { fmtDayTime, fmtMin } from "@/lib/maintenance/model";
import { MAINT_BASE } from "@/lib/maintenance/nav";
import { currentUser } from "@/lib/auth/server";
import { maintSupervisorHome, type MaintSupervisorHome } from "@/lib/maintenance/server";
import { NotConfigured } from "@/lib/server/repo";

export const metadata = { title: "FactoryLens AI: Maintenance Supervisor" };

const CARD = "flex min-h-[150px] min-w-0 items-center gap-4 rounded-[22px] border border-line bg-surface px-[22px] py-5 shadow-card";
const PANEL = "flex min-w-0 flex-col gap-4 rounded-[22px] border border-line bg-surface px-6 py-5 shadow-card";
const soon = (slug: string) => `${MAINT_BASE.maint_supervisor}/soon/${slug}`;

function Stats({ h, now }: { h: MaintSupervisorHome; now: number }) {
  const first = h.running[0];
  const w = h.week;
  const ftfPct = w.complete ? Math.round((w.firstFix / w.complete) * 100) : null;
  const lockPct = w.complete ? Math.round((w.lockoutAll / w.complete) * 100) : null;
  const second = w.complete - w.firstFix;
  const n = h.running.length;
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-[1fr_1fr_1.3fr_1.3fr]">
      <div className={CARD} data-testid="stat-running">
        <BigRing value={h.running.reduce((a, r) => a + r.stepsDone, 0)} of={h.running.reduce((a, r) => a + r.steps, 0)} label={String(n)} tone="amber" size={96} stroke={10} />
        <span className="flex min-w-0 flex-col">
          <span className="text-[15px] text-muted">In progress</span>
          <span className="text-[26px] leading-tight font-bold">{n === 0 ? "None" : `${n} ${n === 1 ? "breakdown" : "breakdowns"}`}</span>
          {first && (
            <span className="text-[14px] text-muted">
              {first.asset} · line down {fmtMin((now - first.andonAt) / 1000)}
            </span>
          )}
        </span>
      </div>
      <div className={CARD} data-testid="stat-week">
        <BigRing value={w.firstFix} of={w.complete} tone={ftfPct !== null && ftfPct < RFT_GOAL_PERCENT ? "amber" : "green"} size={96} stroke={10} />
        <span className="flex min-w-0 flex-col">
          <span className="text-[15px] text-muted">Completed · 7 days</span>
          <span className="text-[26px] leading-tight font-bold">{w.complete === 0 ? "None yet" : `${w.firstFix} first fix`}</span>
          <span className="text-[14px] text-muted">{second === 0 ? "no second visits" : `${second} needed a second visit`}</span>
        </span>
      </div>
      <div className={cx(CARD, "flex-col items-start gap-1")} data-testid="stat-lockout">
        <span className="text-[15px] text-muted">Lock-out · confirmed · 7 days</span>
        <span className={cx("text-[56px] leading-none font-bold", lockPct === 100 ? "text-primary-ink" : "text-ink")}>{lockPct === null ? "—" : <CountUp text={`${lockPct}%`} />}</span>
        <span className="text-[15px] text-muted">{w.complete === 0 ? "no repairs yet" : `every point, ${w.lockoutAll} of ${w.complete} repairs`}</span>
      </div>
      <div className={cx(CARD, "items-start justify-between")} data-testid="stat-repair-time">
        <span className="flex flex-col gap-1">
          <span className="text-[15px] text-muted">Avg repair time · 7 days</span>
          <span className="text-[56px] leading-none font-bold tabular-nums">{w.avgRepairSeconds === null ? "—" : fmtMin(w.avgRepairSeconds)}</span>
        </span>
        <span className="flex flex-col items-end pt-5 text-right" data-testid="stat-median">
          <span className="text-[15px] text-muted">Median E-217</span>
          <span className="text-[26px] font-bold text-ink-2 tabular-nums">{h.faultMedianSeconds === null ? "—" : fmtMin(h.faultMedianSeconds)}</span>
        </span>
      </div>
    </div>
  );
}

function Floor({ h }: { h: MaintSupervisorHome }) {
  if (!h.floor) return null;
  return (
    <section className="flex flex-wrap items-center gap-4 rounded-[22px] border border-primary-line bg-primary-soft px-6 py-4" data-testid="floor">
      <span className="flex size-10 flex-none items-center justify-center rounded-[12px] bg-primary text-[15px] font-bold text-on-strong">AI</span>
      <p className="min-w-0 flex-1 text-[17px]">
        <b className="text-primary-ink">{h.floor.lead}</b> {h.floor.text}
      </p>
      <ButtonLink variant="primary" href={soon("live-view")} className="min-h-[48px] px-5 text-[16px] font-bold whitespace-nowrap">
        Open live view
      </ButtonLink>
    </section>
  );
}

function Ongoing({ h, now }: { h: MaintSupervisorHome; now: number }) {
  return (
    <section className={PANEL} data-testid="ongoing">
      <h2 className="text-[22px] font-bold">Ongoing repairs</h2>
      {h.running.length === 0 ? (
        <p className="rounded-[16px] border-2 border-dashed border-line px-6 py-6 text-center text-[16px] text-muted">No breakdowns running right now.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {h.running.map((r) => (
            <li key={r.id} data-repair={r.id} className="flex items-center gap-4 rounded-[18px] border-2 border-primary bg-surface p-[18px]">
              <BigRing value={r.stepsDone} of={r.steps} label={`${Math.min(r.stepsDone + 1, r.steps)}/${r.steps}`} size={56} stroke={6} tone="amber" />
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <div className="flex flex-wrap items-center gap-3">
                  <b className="text-[20px] leading-tight">{r.title}</b>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-soft px-2.5 py-1 text-[13px] font-semibold text-amber-ink" data-testid="line-down">
                    <span aria-hidden className="size-2 rounded-full bg-amber" />
                    Line down <LineDown andonAt={r.andonAt} initial={now} />
                  </span>
                </div>
                <p className="truncate text-[15px] text-ink-2">{r.line}</p>
              </div>
              <ButtonLink variant="secondary" href={soon("live-view")} className="min-h-[48px] px-5 text-[16px] font-semibold whitespace-nowrap">
                Watch live
              </ButtonLink>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Alerts({ h }: { h: MaintSupervisorHome }) {
  return (
    <section className={PANEL} data-testid="alerts">
      <h2 className="text-[22px] font-bold">Alerts</h2>
      {h.alerts.length === 0 ? (
        <p className="text-[15px] text-muted">No alerts.</p>
      ) : (
        h.alerts.map((a) => (
          <p key={a.lead} className="rounded-[14px] bg-amber-soft px-4 py-3 text-[15px]">
            <b className="text-amber-ink">{a.lead}</b> {a.text}
          </p>
        ))
      )}
    </section>
  );
}

function Recent({ h }: { h: MaintSupervisorHome }) {
  return (
    <section className={PANEL} data-testid="recent-completed">
      <div className="flex flex-wrap items-baseline gap-3">
        <h2 className="flex-1 text-[22px] font-bold">Recent completed repairs</h2>
        <span className="text-[14px] text-muted">
          Last 7 days ·{" "}
          <Link href={soon("tasks")} className="font-semibold text-primary-ink underline">
            See all in Tasks
          </Link>
        </span>
      </div>
      {h.recent.length === 0 ? (
        <p className="text-[15px] text-muted">No repairs finished in the last 7 days.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-[16px]">
            <thead>
              <tr className="bg-surface-2 text-[12px] font-semibold tracking-wide text-muted uppercase">
                <th className="px-3 py-3">Finished</th>
                <th className="px-3 py-3">Technician</th>
                <th className="px-3 py-3">Asset · fault</th>
                <th className="px-3 py-3">Result</th>
                <th className="px-3 py-3">Repair time</th>
                <th className="px-3 py-3">Cause</th>
                <th className="px-3 py-3">
                  <span className="sr-only">Replay</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {h.recent.map((r) => (
                <tr key={r.id} data-repair={r.id} className="border-b border-line">
                  <td className="px-3 py-4 font-bold whitespace-nowrap">{fmtDayTime(r.endedAt)}</td>
                  <td className="px-3 py-4">{r.technician}</td>
                  <td className="px-3 py-4">{r.assetFault}</td>
                  <td className="px-3 py-4">
                    <Chip tone={r.visits === 1 ? "green" : "amber"} size="sm">
                      {r.visits === 1 ? "First fix" : `${r.visits} visits`}
                    </Chip>
                  </td>
                  <td className="px-3 py-4 font-bold tabular-nums">{r.repairSeconds === null ? "—" : fmtMin(r.repairSeconds)}</td>
                  <td className="px-3 py-4">{r.cause}</td>
                  <td className="px-3 py-4 text-right">
                    <ButtonLink variant="secondary" href={soon("replay")} className="min-h-[40px] px-4 text-[15px] font-semibold whitespace-nowrap">
                      Watch replay
                    </ButtonLink>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

async function Body() {
  await connection();
  const user = await currentUser();
  if (!user) return null;
  let h: MaintSupervisorHome;
  try {
    h = await maintSupervisorHome(user);
  } catch (e) {
    if (e instanceof NotConfigured) return <Card className="px-6 py-5 text-[17px]">{e.message}</Card>;
    throw e;
  }
  const now = h.now;
  return (
    <>
      <Stats h={h} now={now} />
      <Floor h={h} />
      <div className="grid items-stretch gap-4 xl:grid-cols-[1.6fr_1fr]">
        <Ongoing h={h} now={now} />
        <Alerts h={h} />
      </div>
      <Recent h={h} />
    </>
  );
}

export default function MaintenanceSupervisorHome() {
  return (
    <Gate area="maint_supervisor" next={ROLE_HOME.maintenance_supervisor}>
      <MaintPage area="maint_supervisor" current={{ costCenter: "breakdown", page: "home" }} title="Home" sub="Breakdowns on the floor right now, and the last 7 days. Read-only.">
        <div className="flex flex-col gap-5" data-testid="maint-supervisor-home">
          <Suspense fallback={<p className="text-[17px] text-muted">Loading…</p>}>
            <Body />
          </Suspense>
        </div>
      </MaintPage>
    </Gate>
  );
}
