// /maintenance: the Maintenance Technician's home (Repairs). Same layout as the Quality Technician's Sessions page:
// the start card, four stat cards, the repairs assigned to them with their recent repairs, and Before you start.
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Gate } from "@/components/auth/Gate";
import { BigRing } from "@/components/check/CheckMetrics";
import { ButtonLink, Card, Chip, cx } from "@/components/ds";
import { CountUp } from "@/components/ds/CountUp";
import { MaintShell } from "@/components/maintenance/MaintShell";
import { StartRepair } from "@/components/maintenance/StartRepair";
import { currentUser } from "@/lib/auth/server";
import { RFT_GOAL_PERCENT } from "@/lib/config";
import { REPAIR_STATUS_LABEL, fmtDayTime, fmtMin, fmtTime } from "@/lib/maintenance/model";
import { maintTechHome, type MaintTechHome } from "@/lib/maintenance/server";
import { NotConfigured } from "@/lib/server/repo";

export const metadata = { title: "FactoryLens AI: Repairs" };

const CARD = "flex min-h-[150px] min-w-0 items-center gap-4 rounded-[22px] border border-line bg-surface px-[22px] py-5 shadow-card";
const SELECT = "min-h-[56px] w-full rounded-[14px] border border-primary-line bg-surface px-3 pt-5 pb-1.5 text-[17px] font-semibold text-ink";

function Pick({ label, value }: { label: string; value: string }) {
  return (
    <label className="relative">
      <span className="pointer-events-none absolute top-1.5 left-3 text-[12px] text-muted">{label}</span>
      {/* One scenario for now: each list has one choice. */}
      <select aria-label={label} defaultValue={value} disabled className={SELECT}>
        <option value={value}>{value}</option>
      </select>
    </label>
  );
}

function Hero({ h }: { h: MaintTechHome }) {
  const s = h.scenario;
  return (
    <section id="start" className="flex flex-wrap items-center gap-5 rounded-[24px] border border-primary-line bg-primary-soft px-7 py-6" data-testid="hero-start">
      <div className="flex min-w-[260px] flex-1 flex-col gap-1">
        <span className="text-[13px] font-bold tracking-wide text-primary-ink uppercase">Breakdown · ready for the next andon call</span>
        <span className="text-[22px] leading-tight font-bold">Breakdown repair · {s.asset}</span>
        <span className="text-[15px] text-ink-2" data-testid="hero-meta">
          {s.steps} steps · lock-out {s.lockoutPoints} points · {s.fault}
        </span>
      </div>
      <div className="grid min-w-[560px] flex-[2.2] grid-cols-3 gap-3">
        <Pick label="Asset" value={`${s.asset} · ${s.unit}`} />
        <Pick label="Fault" value={`${s.fault} · ${s.faultLabel}`} />
        <Pick label="Repair guide" value={s.guide} />
      </div>
      <StartRepair variant="hero" />
    </section>
  );
}

function Stats({ h }: { h: MaintTechHome }) {
  const ftfPct = h.ftf.of ? Math.round((h.ftf.first / h.ftf.of) * 100) : null;
  const lockPct = h.lockout.of ? Math.round((h.lockout.all / h.lockout.of) * 100) : null;
  const open = h.today.total - h.today.complete;
  const avg = h.avgRepairSeconds;
  const med = h.faultMedianSeconds;
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <div className={CARD} data-testid="stat-today">
        <BigRing value={h.today.complete} of={h.today.total} size={96} stroke={10} />
        <span className="flex min-w-0 flex-col">
          <span className="text-[15px] text-muted">Work orders today</span>
          <span className="text-[26px] leading-tight font-bold">{h.today.total === 0 ? "None yet" : open === 0 ? "All complete" : `${open} open`}</span>
          <span className="text-[14px] text-muted">{h.today.complete} complete</span>
        </span>
      </div>
      <div className={CARD} data-testid="stat-ftf">
        <span className="relative flex size-24 flex-none items-center justify-center">
          <svg viewBox="0 0 128 128" className="absolute inset-0 size-24 -rotate-90" aria-hidden>
            <circle cx="64" cy="64" r="57.3" fill="none" stroke="var(--fl-border)" strokeWidth="13.3" />
            {ftfPct !== null && (
              <circle cx="64" cy="64" r="57.3" fill="none" stroke={ftfPct < RFT_GOAL_PERCENT ? "var(--fl-amber)" : "var(--fl-primary)"} strokeWidth="13.3" strokeLinecap="round" strokeDasharray={2 * Math.PI * 57.3} strokeDashoffset={2 * Math.PI * 57.3 * (1 - ftfPct / 100)} className="ring-fill" />
            )}
          </svg>
          <span className={cx("relative text-[20px] font-bold", ftfPct === null ? "text-muted" : ftfPct < RFT_GOAL_PERCENT ? "text-amber-ink" : "text-primary-ink")}>{ftfPct === null ? "—" : <CountUp text={`${ftfPct}%`} />}</span>
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="text-[15px] text-muted">First-time fix</span>
          <span className="text-[26px] leading-tight font-bold">
            {h.ftf.first} of {h.ftf.of}
          </span>
          <span className="text-[14px] text-muted">your last 8 weeks · goal {RFT_GOAL_PERCENT}%</span>
        </span>
      </div>
      <div className={cx(CARD, "flex-col items-start gap-1")} data-testid="stat-repair-time">
        <span className="text-[15px] text-muted">Avg repair time</span>
        <span className="text-[40px] leading-none font-bold tabular-nums">{avg === null ? "—" : fmtMin(avg)}</span>
        <span className="text-[14px] text-muted">
          {med === null ? "no E-217 repairs yet" : `${h.scenario.fault} median ${fmtMin(med)}`}
          {avg !== null && med !== null && (avg <= med * 0.8 ? " · well under" : avg <= med ? " · under" : " · over")}
        </span>
      </div>
      <div className={cx(CARD, "flex-col items-start gap-1")} data-testid="stat-lockout">
        <span className="text-[15px] text-muted">Lock-out</span>
        <span className={cx("text-[40px] leading-none font-bold", lockPct === 100 ? "text-primary-ink" : "text-ink")}>
          {lockPct === null ? "—" : <CountUp text={`${lockPct}%`} />}
          {lockPct === 100 && " ✓"}
        </span>
        <span className="text-[14px] text-muted">
          {h.lockout.of === 0 ? "no repairs yet" : lockPct === 100 ? `every point confirmed, last ${h.lockout.of} jobs` : `${h.lockout.all} of ${h.lockout.of} jobs with every point confirmed`}
        </span>
      </div>
    </div>
  );
}

function Assigned({ h }: { h: MaintTechHome }) {
  return (
    <section className="flex min-w-0 flex-col gap-4 rounded-[22px] border border-line bg-surface px-6 py-5 shadow-card" data-testid="assigned">
      <div className="flex flex-wrap items-baseline gap-3">
        <h2 className="flex-1 text-[22px] font-bold">Assigned to you</h2>
        <span className="text-[14px] text-muted">Not started · In progress · Paused</span>
      </div>
      {h.assigned.length > 0 ? (
        <ul className="flex flex-col gap-3" data-testid="repairs-table">
          {h.assigned.map((r) => {
            const going = r.status === "in_progress";
            const paused = r.status === "paused";
            return (
              <li key={r.id} data-repair={r.id} data-status={r.status} className={cx("flex items-center gap-4 rounded-[18px] bg-surface p-[18px]", going ? "border-2 border-primary" : "border border-line")}>
                <BigRing value={r.stepsDone} of={r.steps} size={60} stroke={7} tone={going ? "amber" : paused ? "grey" : "green"} />
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-3">
                    <b className="text-[20px] leading-tight break-words">{r.title}</b>
                    <span
                      className={cx("inline-flex flex-none items-center gap-1.5 rounded-full px-2.5 py-1 text-[13px] font-semibold", going ? "bg-amber-soft text-amber-ink" : "bg-surface-2 text-ink-2")}
                      data-testid="repair-status"
                    >
                      <span aria-hidden className={cx("size-2 rounded-full", going ? "bg-amber" : paused ? "bg-line-strong" : "bg-primary")} />
                      {REPAIR_STATUS_LABEL[r.status]}
                    </span>
                  </div>
                  <p className="truncate text-[15px] text-ink-2">
                    {r.line} · {paused ? `paused ${fmtTime(r.updatedAt)}` : r.startedAt ? `started ${fmtTime(r.startedAt)}` : "not started"}
                  </p>
                </div>
                <ButtonLink variant="primary" href={`/maintenance/repair/${r.id}`} className="min-h-[56px] px-7 text-[18px] font-bold whitespace-nowrap" aria-label={`Resume ${r.title}`}>
                  ▶ Resume
                </ButtonLink>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="rounded-[16px] border-2 border-dashed border-line px-6 py-6 text-center text-[16px] text-muted" data-testid="none-assigned">
          No repairs assigned to you right now. Start one above when the andon calls.
        </p>
      )}

      <h2 className="pt-2 text-[22px] font-bold">Recent repairs</h2>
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
                  <Link href={`/maintenance/repair/${r.id}`} className="hover:underline">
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
      <Link href="/maintenance/past" className="w-fit font-semibold text-primary-ink underline">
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

async function Body() {
  await connection();
  const user = await currentUser();
  if (!user) return null;
  let h: MaintTechHome;
  try {
    h = await maintTechHome(user);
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
      <Hero h={h} />
      <Stats h={h} />
      {/* The bottom row fills the rest of the screen; both cards are as tall as the taller one. */}
      <div className="grid flex-1 items-stretch gap-4 xl:grid-cols-[1.6fr_1fr]">
        <Assigned h={h} />
        <BeforeYouStart h={h} />
      </div>
    </>
  );
}

export default function MaintenanceHome() {
  return (
    <Gate area="maint" next="/maintenance">
      <MaintShell area="maint" current={{ costCenter: "breakdown", page: "repairs" }} extra={<StartRepair variant="sidebar" />}>
        <main className="page-main flex flex-1 flex-col gap-5">
          <Suspense fallback={<p className="text-[17px] text-muted">Loading…</p>}>
            <Body />
          </Suspense>
        </main>
      </MaintShell>
    </Gate>
  );
}
