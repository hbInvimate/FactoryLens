"use client";
// The repair screen (guide on the left, six metric cards and the videos on the right) and, once the last step is
// done, Repair complete. Same pieces and sizes as the Quality check screen. Every action is saved on the server
// at once and the screen shows the repair the server sends back.
import { ROLE_HOME, ROLE_LABEL } from "@/lib/auth/roles";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { BigRing, StepBars, StepSquares } from "@/components/check/CheckMetrics";
import { Modal } from "@/components/check/Dialogs";
import { LodgeButton } from "@/components/check/MainView";
import { VideoBox } from "@/components/check/StepMedia";
import { NavItem } from "@/components/ds";
import { CountUp } from "@/components/ds/CountUp";
import { MenuDrawer } from "@/components/tasks/MenuDrawer";
import { fmtClock, useNow, useSpeech } from "@/lib/client/hooks";
import { applyLocal, fmtDay, fmtHm, fmtMin, fmtTime, stepLook, stepSeconds, type RepairAction, type RepairView, type StepView } from "@/lib/maintenance/model";
import { Banner, Btn, Dot, Info, Logo, Panel, Tick, cx } from "../ui";

type ClientRepair = RepairView;

const CARD = "flex min-w-0 flex-col gap-2 rounded-[20px] border border-line bg-surface px-5 py-4 shadow-card";
const LABEL = "text-[16px] text-muted";
/** The open step's card: same as the Quality check screen's (48 px buttons, 16 px text). */
const STEP_CARD =
  "flex flex-col gap-2 rounded-[18px] bg-primary-soft px-4 py-3 shadow-[0_20px_50px_rgba(0,0,0,0.15)] [&_button]:whitespace-nowrap [&_button.tap]:min-h-[48px]! [&_button.tap]:px-3.5! [&_button.tap]:text-[16px]!";

function BarButton({ onClick, href, children, pressed, label }: { onClick?: () => void; href?: string; children: ReactNode; pressed?: boolean; label?: string }) {
  const cls = cx(
    "tap inline-flex items-center rounded-[var(--fl-radius-md)] border px-3.5 text-[17px] font-semibold",
    pressed ? "border-primary bg-primary-soft text-primary-ink" : "border-line-strong bg-surface text-ink hover:bg-surface-2",
  );
  if (href)
    return (
      <Link href={href} className={cls}>
        {children}
      </Link>
    );
  return (
    <button type="button" onClick={onClick} aria-pressed={pressed} aria-label={label} className={cls}>
      {children}
    </button>
  );
}

function TopBar({ v, saving, voice, onVoice, onPause }: { v: ClientRepair; saving: boolean; voice: boolean; onVoice: () => void; onPause?: () => void }) {
  return (
    // One row on a wide screen: the work order fields shrink (and truncate) before anything wraps.
    <header className="flex min-h-[72px] flex-none flex-wrap items-center gap-x-5 gap-y-2 border-b border-line bg-surface px-5 py-2 xl:flex-nowrap xl:gap-x-4">
      <MenuDrawer>
        <NavItem href={ROLE_HOME.maintenance_technician}>Repairs</NavItem>
        <NavItem href="/maintenance/technician/past">Past repairs</NavItem>
      </MenuDrawer>
      <Logo />
      <span aria-hidden className="h-9 w-px flex-none bg-line" />
      <div className="flex min-w-0 flex-1 items-center gap-x-4 overflow-hidden">
        <Info label="Asset" value={`${v.asset.name} · ${v.asset.unit}`} />
        <Info label="Fault" value={`${v.fault.code} · ${v.fault.label}`} />
        <Info label="Work order" value={v.workOrder} />
        <Info label={ROLE_LABEL.maintenance_technician} value={v.technician} />
      </div>
      <span className="flex flex-none items-center gap-3 whitespace-nowrap">
        <span className="flex items-center gap-2 text-base text-ink-2" data-testid="connection">
          <Dot color={saving ? "blue" : "green"} />
          {saving ? "Saving" : "Connected"}
        </span>
        <span className="flex items-center gap-2 text-base text-ink-2">
          <Dot color="red" />
          REC
        </span>
        <span className="flex items-center gap-2 text-base text-ink-2">
          <Dot color="gray" />
          Edge mode
        </span>
      </span>
      <div className="flex flex-none gap-2">
        <BarButton onClick={onVoice} pressed={voice} label={voice ? "Voice on" : "Voice off"}>
          {voice ? "Voice on" : "Voice off"}
        </BarButton>
        {onPause && <BarButton onClick={onPause}>Pause</BarButton>}
        <BarButton href={ROLE_HOME.maintenance_technician}>Repairs</BarButton>
        <BarButton href={ROLE_HOME.maintenance_technician}>Leave</BarButton>
      </div>
    </header>
  );
}

function AiBox({ lead, text, testId }: { lead: string; text: string; testId?: string }) {
  return (
    <div className="flex items-start gap-3 rounded-[14px] border border-primary-line bg-surface/60 px-3.5 py-3" data-testid={testId}>
      <span className="flex size-9 flex-none items-center justify-center rounded-[10px] bg-primary text-[14px] font-bold text-on-strong">AI</span>
      <p className="text-[15px]">
        <b className="text-primary-ink">{lead}</b> {text}
      </p>
    </div>
  );
}

// ---------- the guide on the left ----------

function LockoutPoints({ v, onConfirm }: { v: ClientRepair; onConfirm: (point: number) => void }) {
  const done = v.lockout.filter((p) => p.confirmedAt !== null).length;
  return (
    <div className="flex flex-col gap-2">
      <span className="text-[16px] text-muted">
        Lock and tag each point, then tap it. {done} of {v.lockout.length} confirmed.
      </span>
      <div role="group" aria-label="Lock-out points" className="grid grid-cols-2 gap-2">
        {v.lockout.map((p) => {
          const on = p.confirmedAt !== null;
          return (
            <button
              key={p.point}
              type="button"
              disabled={on}
              onClick={() => onConfirm(p.point)}
              aria-pressed={on}
              className={cx(
                "flex min-h-[48px] items-center gap-2 rounded-[12px] border-2 px-3 text-left text-[15px] font-semibold",
                on ? "border-primary bg-primary text-on-strong" : "border-line-strong bg-surface text-ink hover:bg-surface-2",
              )}
            >
              <span aria-hidden>{on ? "✓" : p.point}</span>
              {p.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function ReadingsEntry({ s, onRecord }: { s: StepView; onRecord: (ps3: number, gauge: number) => void }) {
  const [ps3, setPs3] = useState(s.readings ? String(s.readings.ps3) : "");
  const [gauge, setGauge] = useState(s.readings ? String(s.readings.gauge) : "");
  const ok = ps3.trim() !== "" && gauge.trim() !== "" && Number.isFinite(Number(ps3)) && Number.isFinite(Number(gauge));
  const INPUT = "min-h-[48px] w-[120px] rounded-[var(--fl-radius-md)] border border-line-strong bg-surface px-3 text-[17px] font-semibold text-ink";
  return (
    <div className="flex flex-col gap-2 rounded-[14px] bg-surface px-3.5 py-3">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-[14px] text-ink-2">
          PS-3 reading (bar)
          <input inputMode="decimal" value={ps3} onChange={(e) => setPs3(e.target.value)} className={INPUT} aria-label="PS-3 reading (bar)" />
        </label>
        <label className="flex flex-col gap-1 text-[14px] text-ink-2">
          Gauge (bar)
          <input inputMode="decimal" value={gauge} onChange={(e) => setGauge(e.target.value)} className={INPUT} aria-label="Gauge (bar)" />
        </label>
        <Btn variant="success" disabled={!ok} onClick={() => onRecord(Number(ps3), Number(gauge))}>
          Record readings
        </Btn>
      </div>
      {s.readings && (
        <p className="text-[14px] text-muted" data-testid="readings-result">
          {s.readings.match
            ? `Readings match the PS-3 failure pattern: sensor at ${s.readings.ps3} while the gauge shows pressure.`
            : "Readings recorded. They do not match the PS-3 failure pattern: follow the guide for the hydraulic circuit."}
        </p>
      )}
    </div>
  );
}

function Guide({ v, act, onDetails, onLodge }: { v: ClientRepair; act: (a: RepairAction) => void; onDetails: (n: number) => void; onLodge: () => void }) {
  const cur = v.currentStep;
  const total = v.steps.length;
  return (
    <section className="flex min-h-0 w-[35%] min-w-[420px] flex-none flex-col rounded-[14px] bg-surface px-3 py-3">
      <div className="flex items-center gap-2 px-1 pb-2">
        <h2 className="text-[18px] font-semibold whitespace-nowrap">Guide: breakdown repair · {v.fault.code}</h2>
        <span className="flex-1" />
        <LodgeButton onClick={onLodge} />
      </div>
      <ol className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto pr-1 pl-1" data-testid="step-list">
        {v.steps.map((s) => {
          if (s.n === cur) {
            const hint = v.stepHints[s.n];
            const blocked = (s.kind === "lockout" && v.lockout.some((p) => p.confirmedAt === null)) || (s.kind === "readings" && !s.readings);
            return (
              <li key={s.n} aria-current="step" className="py-1.5">
                <div className={STEP_CARD}>
                  <span className="text-[13px] font-semibold tracking-wide text-primary-ink uppercase" data-testid="step-of">
                    Step {s.n} of {total} · {s.phase}
                  </span>
                  <span className="text-[23px] leading-tight font-extrabold">{s.title}</span>
                  <span className="text-[16px] text-ink-2">
                    <b className="text-primary-ink">Correct:</b> {s.correct}
                  </span>
                  {hint && <AiBox lead={hint.lead} text={hint.text} testId="step-hint" />}
                  {s.kind === "lockout" && <LockoutPoints v={v} onConfirm={(point) => act({ type: "lockout", point })} />}
                  {s.kind === "readings" && <ReadingsEntry s={s} onRecord={(ps3, gauge) => act({ type: "readings", ps3, gauge })} />}
                  <div className="flex items-center gap-2">
                    <Btn onClick={() => onDetails(s.n)}>Step details</Btn>
                    <span className="flex-1" />
                    {s.n > 1 && (
                      <Btn onClick={() => act({ type: "back", step: s.n - 1 })} data-testid="back-step">
                        ← Back
                      </Btn>
                    )}
                    <Btn variant="success" disabled={blocked} onClick={() => act({ type: "next", step: s.n })}>
                      {s.n === total ? "Close the repair" : "Next step"}
                    </Btn>
                  </div>
                </div>
              </li>
            );
          }
          const done = s.doneAt !== null;
          return (
            <li key={s.n}>
              <button
                type="button"
                onClick={() => onDetails(s.n)}
                data-step={s.n}
                className={cx(
                  "grid min-h-[44px] w-full grid-cols-[29px_minmax(0,1fr)] items-center gap-x-3 rounded-[10px] pr-2 text-left hover:bg-surface-2",
                  done && "opacity-60",
                )}
              >
                <span
                  className={cx(
                    "flex size-[29px] items-center justify-center rounded-full text-[13px] font-bold",
                    done ? (s.redone ? "bg-amber text-on-amber" : "bg-primary-soft text-primary-ink") : "border-2 border-line-strong bg-surface text-muted",
                  )}
                >
                  {done ? "✓" : s.n}
                </span>
                <span className={cx("text-[17px] leading-tight", done ? "text-muted" : "text-ink")}>{s.title}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

// ---------- the metric cards ----------

function lineDownSeconds(v: ClientRepair, now: number): number {
  if (v.lineDownSeconds !== null) return v.lineDownSeconds;
  return Math.max(0, (now - v.andonAt) / 1000);
}

function Metrics({ v, now }: { v: ClientRepair; now: number }) {
  const total = v.steps.length;
  const done = v.steps.filter((s) => s.doneAt !== null).length;
  const cur = v.steps[v.currentStep - 1];
  const locked = v.lockout.filter((p) => p.confirmedAt !== null).length;
  const redone = v.steps.filter((s) => s.redone);
  const decided = v.steps.filter((s) => s.doneAt !== null);
  const right = decided.filter((s) => !s.redone).length;
  const conf = decided.length ? Math.round((right / decided.length) * 100) : null;
  const phases = [...new Set(v.steps.map((s) => s.phase))];
  const phaseIndex = phases.indexOf(cur.phase);
  const bars = v.steps.map((s) => ({ n: s.n, seconds: stepSeconds(s, now, v.pauses), target: s.targetSeconds, current: s.n === v.currentStep }));
  const curBar = bars[v.currentStep - 1];
  return (
    <div className="grid grid-cols-3 gap-3" data-testid="metrics">
      <div className={cx(CARD, "flex-row items-center gap-5")}>
        <BigRing value={done} of={total} testId="steps-ring" />
        <span className="flex min-w-0 flex-col">
          <span className={LABEL}>Steps done</span>
          <span className="text-[28px] leading-tight font-bold">{redone.length ? "Steps redone" : "On track"}</span>
        </span>
      </div>
      <div className={cx(CARD, "flex-row items-center gap-5")} data-testid="lockout-card">
        <BigRing value={locked} of={v.lockout.length} testId="lockout-ring" />
        <span className="flex min-w-0 flex-col">
          <span className={LABEL}>Lock-out points</span>
          <span className="text-[28px] leading-tight font-bold">{locked === v.lockout.length ? "Verified" : `${v.lockout.length - locked} to lock`}</span>
          <span className="text-[15px] text-muted">{locked === v.lockout.length ? "zero energy confirmed" : "before any work"}</span>
        </span>
      </div>
      <div className={CARD} data-testid="line-down-card">
        <div className="flex items-start justify-between gap-3">
          <span className="flex flex-col">
            <span className={LABEL}>Line down</span>
            <span className="text-[52px] leading-none font-bold tabular-nums" data-testid="line-down">
              {fmtClock(lineDownSeconds(v, now) * 1000)}
            </span>
          </span>
          <span className="flex flex-col items-end">
            <span className={LABEL}>Target</span>
            <span className="text-[28px] font-bold text-ink-2 tabular-nums" data-testid="target">
              {v.medianSeconds === null ? "—" : fmtClock(v.medianSeconds * 1000)}
            </span>
          </span>
        </div>
        <StepBars steps={bars} testId="step-bars" />
        <span className="flex flex-wrap gap-x-3 text-[13px] text-muted">
          <span>
            <i className="mr-1 inline-block size-2.5 rounded-sm bg-primary" />
            on time
          </span>
          <span>
            <i className="mr-1 inline-block size-2.5 rounded-sm bg-blue" />
            step {v.currentStep} · {curBar.seconds === null ? "—" : fmtClock(curBar.seconds * 1000)} / {fmtClock(curBar.target! * 1000)}
          </span>
        </span>
      </div>
      <div className={CARD} data-testid="deviations-card">
        <span className={LABEL}>Deviations</span>
        <span className="flex items-baseline gap-3">
          <span className={cx("text-[52px] leading-none font-bold", redone.length ? "text-amber-ink" : "text-primary-ink")} data-testid="deviation-count">
            <CountUp text={String(redone.length)} />
          </span>
          <span className="text-[16px] text-muted">this repair</span>
        </span>
        {redone.length === 0 ? (
          <p className="rounded-[10px] border-l-4 border-primary bg-primary-soft px-3 py-1.5 text-[14px]">
            <b className="text-primary-ink">Clean so far</b> · no skipped lock-out points
          </p>
        ) : (
          <ul className="flex flex-col gap-1.5">
            {redone.map((s) => (
              <li key={s.n} className="flex items-center gap-2 rounded-[10px] border-l-4 border-amber bg-amber-soft px-3 py-1.5 text-[14px]">
                <b>Step {s.n}</b>
                <span className="min-w-0 flex-1 truncate">done again: {s.title}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className={CARD} data-testid="conformance-card">
        <span className={LABEL}>Conformance · right first time</span>
        <span className="flex items-baseline gap-3">
          <span className={cx("text-[52px] leading-none font-bold", conf === null ? "text-muted" : conf === 100 ? "text-primary-ink" : "text-amber-ink")} data-testid="conformance-value">
            {conf === null ? "—" : <CountUp text={`${conf}%`} />}
          </span>
          <span className="text-[16px] text-muted">
            {right} of {decided.length} steps
          </span>
        </span>
        <StepSquares looks={v.steps.map((s) => stepLook(s, v.currentStep, false))} testId="step-squares" />
      </div>
      <div className={CARD} data-testid="phase-card">
        <span className={LABEL}>Phase</span>
        <span className="text-[52px] leading-none font-bold">{cur.phase}</span>
        <span className="flex flex-wrap gap-1">
          {phases.map((p, i) => (
            <span
              key={p}
              data-phase={p}
              className={cx(
                "rounded-full px-2 py-1 text-[13px] font-semibold whitespace-nowrap",
                i < phaseIndex ? "bg-primary text-on-strong" : i === phaseIndex ? "border-2 border-primary text-primary-ink" : "bg-surface-2 text-muted",
              )}
            >
              {p}
            </span>
          ))}
        </span>
      </div>
    </div>
  );
}

/** The glasses camera: a line drawing of the press with PS-3 marked, until video is connected. */
function GlassesView() {
  return (
    <div className="flex min-w-0 flex-col gap-2" data-testid="camera-view">
      <h2 className="truncate text-[18px] font-semibold">Technician cam · glasses view</h2>
      <div role="img" aria-label="Technician cam: the press, PS-3 marked" className="flex aspect-video w-full items-center justify-center rounded-[10px] bg-ink">
        <svg viewBox="0 0 400 225" className="h-full w-full" fill="none" stroke="var(--fl-surface-3)" strokeWidth="1.5" aria-hidden>
          <path d="M30 200h340" />
          <rect x="100" y="30" width="130" height="16" />
          <rect x="112" y="46" width="14" height="150" />
          <rect x="204" y="46" width="14" height="150" />
          <rect x="140" y="60" width="66" height="34" />
          <rect x="152" y="94" width="42" height="22" />
          <rect x="112" y="150" width="106" height="12" />
          <rect x="100" y="178" width="130" height="18" />
          <path d="M218 150c10 0 12 30 24 34" />
          <rect x="250" y="112" width="70" height="84" />
          <circle cx="268" cy="134" r="10" stroke="var(--fl-primary)" />
          <path d="M254 120v-4h4M282 120v-4h-4M254 148v4h4M282 148v4h-4" stroke="var(--fl-amber)" />
          <rect x="288" y="124" width="24" height="12" />
          <rect x="294" y="152" width="14" height="24" />
          <path d="M278 124l18-24h38" stroke="var(--fl-amber)" />
          <text x="300" y="96" fontSize="9" fill="var(--fl-amber)" stroke="none" fontWeight="700">
            PS-3
          </text>
          <text x="298" y="110" fontSize="6" fill="var(--fl-amber)" stroke="none">
            check first
          </text>
        </svg>
      </div>
    </div>
  );
}

// ---------- the dialogs ----------

function DetailsDialog({ s, onClose }: { s: StepView; onClose: () => void }) {
  return (
    <Modal title={`Step ${s.n}: ${s.title}`} onClose={onClose}>
      <dl className="grid gap-3 text-[17px]" data-testid="step-details">
        <div>
          <dt className="text-[15px] text-muted">What to do</dt>
          <dd>{s.todo}</dd>
        </div>
        <div>
          <dt className="text-[15px] text-muted">What correct looks like</dt>
          <dd>{s.correct}</dd>
        </div>
        <div>
          <dt className="text-[15px] text-muted">Target time</dt>
          <dd>{fmtClock(s.targetSeconds * 1000)}</dd>
        </div>
      </dl>
      <div className="flex justify-end">
        <Btn onClick={onClose}>Close</Btn>
      </div>
    </Modal>
  );
}

function LodgeDialog({ onSend, onClose }: { onSend: (text: string) => void; onClose: () => void }) {
  const [text, setText] = useState("");
  return (
    <Modal title="Lodge a discrepancy" onClose={onClose}>
      <label className="flex flex-col gap-1.5 text-[15px] text-ink-2">
        What is wrong?
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={4}
          maxLength={1000}
          className="rounded-[var(--fl-radius-md)] border border-line-strong bg-surface px-4 py-3 text-[17px] text-ink"
          aria-label="What is wrong?"
        />
      </label>
      <div className="flex justify-end gap-3">
        <Btn onClick={onClose}>Cancel</Btn>
        <Btn variant="amber" disabled={!text.trim()} onClick={() => onSend(text.trim())}>
          Lodge it
        </Btn>
      </div>
    </Modal>
  );
}

// ---------- Repair complete ----------

/** "3 min under target", "over by 5 min", "on target". */
function vsTarget(secs: number, target: number): { text: string; over: boolean } {
  const d = Math.round((secs - target) / 60);
  if (d > 0) return { text: `over by ${d} min`, over: true };
  if (d < 0) return { text: `${-d} min under target`, over: false };
  return { text: "on target", over: false };
}

/** One step's time against its target: the bar fills to the time, the dashed mark is the target. */
function TargetBar({ secs, target }: { secs: number; target: number }) {
  const scale = Math.max(secs, target, 1);
  const over = secs > target;
  return (
    <span className="relative block h-2 w-full rounded-full bg-surface-2" aria-hidden>
      <span className={cx("bar-grow absolute inset-y-0 left-0 rounded-full", over ? "bg-amber" : "bg-primary")} style={{ width: `${Math.max(2, (secs / scale) * 100)}%` }} />
      <span className="absolute -inset-y-1 border-l-2 border-dashed border-ink-2" style={{ left: `${(target / scale) * 100}%` }} />
    </span>
  );
}

function EverySteps({ v }: { v: ClientRepair }) {
  const spent = v.steps.reduce((a, s) => a + s.activeSeconds, 0);
  const target = v.steps.reduce((a, s) => a + s.targetSeconds, 0);
  const all = vsTarget(spent, target);
  return (
    <section className="flex min-w-0 flex-[0.55] flex-col rounded-[14px] bg-surface px-4 py-5" data-testid="every-step">
      <div className="flex items-baseline justify-between px-3.5 pb-2">
        <h2 className="text-[22px] font-semibold">Every step, in order</h2>
        <span className="text-[14px] text-muted">time / target (h:mm)</span>
      </div>
      <ol className="flex flex-1 flex-col justify-between">
        {v.steps.map((s) => {
          const vs = vsTarget(s.activeSeconds, s.targetSeconds);
          return (
            <li key={s.n} className="flex flex-col gap-1.5 px-3.5 py-2" data-testid={`result-step-${s.n}`}>
              <span className="flex items-center gap-3.5">
                <Tick tone={s.redone ? "amber" : "green"} />
                <span className="min-w-0 flex-1 text-[17px]">{s.title}</span>
                <span className="text-[15px] tabular-nums">
                  <b className={vs.over ? "text-amber-ink" : "text-primary-ink"}>{fmtHm(s.activeSeconds)}</b>
                  <span className="text-muted"> / {fmtHm(s.targetSeconds)}</span>
                </span>
              </span>
              <span className="flex items-center gap-3 pl-[43px]">
                <TargetBar secs={s.activeSeconds} target={s.targetSeconds} />
                <span className={cx("w-[150px] flex-none text-right text-[13px]", vs.over ? "font-semibold text-amber-ink" : "text-muted")} data-testid={`result-vs-${s.n}`}>
                  {vs.text}
                </span>
              </span>
            </li>
          );
        })}
      </ol>
      <div className="mt-2 flex items-center gap-3.5 border-t border-line px-3.5 pt-3" data-testid="result-total">
        <span className="flex-1 text-[17px] font-bold">Total</span>
        <span className={cx("text-[13px]", all.over ? "font-semibold text-amber-ink" : "text-muted")}>{all.text}</span>
        <span className="text-[15px] tabular-nums">
          <b className={all.over ? "text-amber-ink" : "text-primary-ink"}>{fmtHm(spent)}</b>
          <span className="text-muted"> / {fmtHm(target)}</span>
        </span>
      </div>
    </section>
  );
}

/** Bars of each step's minutes, a dashed line at each step's target; amber when over. */
function StepChart({ v }: { v: ClientRepair }) {
  const max = Math.max(60, ...v.steps.map((s) => Math.max(s.activeSeconds, s.targetSeconds)));
  return (
    <Panel className="min-w-0 py-4">
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h2 className="flex-1 text-[17px] font-semibold">Step time vs target</h2>
        <span className="flex gap-3 text-[13px] text-muted">
          <span>
            <i className="mr-1 inline-block size-2.5 rounded-sm bg-primary" />
            under
          </span>
          <span>
            <i className="mr-1 inline-block size-2.5 rounded-sm bg-amber" />
            over
          </span>
          <span>
            <i className="mr-1 inline-block w-3 border-t-2 border-dashed border-ink-2 align-middle" />
            target
          </span>
        </span>
      </div>
      <div className="flex min-h-[170px] flex-1 items-end gap-2" data-testid="step-chart">
        {v.steps.map((s) => {
          const over = s.activeSeconds > s.targetSeconds;
          return (
            <span key={s.n} className="flex h-full min-w-0 flex-1 flex-col items-center gap-1" data-step={s.n} title={`Step ${s.n}: ${fmtMin(s.activeSeconds)} / ${fmtMin(s.targetSeconds)}`}>
              <span className="relative w-full flex-1">
                <span
                  className={cx("bar-grow absolute inset-x-1 bottom-0 rounded-t-[4px]", over ? "bg-amber" : "bg-primary")}
                  style={{ height: `${Math.max(2, (s.activeSeconds / max) * 100)}%` }}
                />
                <span className="absolute -inset-x-0.5 border-t-2 border-dashed border-ink-2" style={{ bottom: `${(s.targetSeconds / max) * 100}%` }} />
              </span>
              <span className={cx("text-[13px] font-semibold tabular-nums", over ? "text-amber-ink" : "text-ink-2")}>{Math.round(s.activeSeconds / 60)}</span>
              <span className="text-[12px] text-muted">step {s.n}</span>
            </span>
          );
        })}
      </div>
      <span className="text-[13px] text-muted">minutes per step · dashed line: target</span>
    </Panel>
  );
}

function WhatWasDone({ v }: { v: ClientRepair }) {
  const locked = v.lockout.filter((p) => p.confirmedAt !== null);
  const lastLock = locked.length ? Math.max(...locked.map((p) => p.confirmedAt!)) : null;
  const read = v.steps.find((s) => s.readings)?.readings ?? null;
  const hintStep = v.steps.find((s) => s.kind === "readings" && v.stepHints[s.n]) ?? v.steps.find((s) => v.stepHints[s.n]);
  const hint = hintStep ? v.stepHints[hintStep.n] : null;
  const rows: [string, ReactNode, string][] = [
    ["Cause", v.cause ?? "—", "done-cause"],
    ["Part used", v.partUsed ?? "—", "done-part"],
    ["Lock-out", v.lockout.length ? `${locked.length}/${v.lockout.length}${lastLock !== null ? ` · confirmed ${fmtTime(lastLock)}` : ""}` : "—", "done-lockout"],
    ["Readings saved", read ? `PS-3 ${read.ps3} bar · gauge ${read.gauge} bar · ${read.match ? "matches the PS-3 failure pattern" : "no PS-3 pattern"}` : "—", "done-readings"],
    [
      "AI hint used",
      hint ? (
        <>
          <b className="text-primary-ink">{hint.lead}</b> {hint.text}
        </>
      ) : (
        "—"
      ),
      "done-hint",
    ],
  ];
  return (
    <Panel className="min-w-0 py-4">
      <h2 className="text-[17px] font-semibold">What was done</h2>
      <dl className="flex flex-col divide-y divide-line" data-testid="what-done">
        {rows.map(([k, val, id]) => (
          <div key={k} className="grid grid-cols-[130px_minmax(0,1fr)] gap-3 py-2">
            <dt className="text-[15px] text-muted">{k}</dt>
            <dd className="text-[15px] font-semibold" data-testid={id}>
              {val}
            </dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
}

function Clips({ v, onOpen }: { v: ClientRepair; onOpen: (s: StepView) => void }) {
  const steps = v.steps.slice(0, v.clips);
  return (
    <Panel className="py-4">
      <div className="flex items-baseline gap-3">
        <h2 className="flex-1 text-[17px] font-semibold">Clips · one per step</h2>
        <span className="text-[13px] text-muted">added to the {v.guide.name}</span>
      </div>
      {steps.length === 0 ? (
        <p className="text-[15px] text-muted">No clips saved.</p>
      ) : (
        <div className="grid grid-cols-8 gap-3" data-testid="clips">
          {steps.map((s) => (
            <button
              key={s.n}
              type="button"
              onClick={() => onOpen(s)}
              data-testid={`clip-${s.n}`}
              className="flex min-w-0 flex-col gap-1.5 rounded-[12px] border border-line bg-surface p-2 text-left hover:bg-surface-2"
            >
              <span className="flex aspect-video w-full items-center justify-center rounded-[8px] bg-ink text-[18px] text-on-strong" aria-hidden>
                ▶
              </span>
              <span className="truncate text-[14px] font-semibold" title={s.title}>
                {s.n}. {s.title}
              </span>
              <span className="text-[13px] text-muted tabular-nums">{fmtMin(s.activeSeconds)}</span>
            </button>
          ))}
        </div>
      )}
    </Panel>
  );
}

function Complete({ v, onLodge }: { v: ClientRepair; onLodge: () => void }) {
  const [clip, setClip] = useState<StepView | null>(null);
  const total = v.steps.length;
  const redone = v.steps.filter((s) => s.redone);
  const right = total - redone.length;
  const conf = Math.round((right / total) * 100);
  const repair = v.repairSeconds;
  const faster = repair !== null && v.medianSeconds !== null ? Math.round((v.medianSeconds - repair) / 60) : null;
  const first = v.visits === 1;
  return (
    <>
      <Banner tone="green" title="Repair complete" sub="Close the work order in the CMMS to release the line" chip="Repair saved ✓" />
      <div className="flex flex-col gap-4 px-5 py-4">
        {/* The step card stretches to the right column's height. */}
        <div className="flex gap-6">
          <EverySteps v={v} />

          <div className="flex min-w-0 flex-1 flex-col gap-4">
            <div className="grid grid-cols-3 gap-3">
              <div className={cx(CARD, "flex-row items-center gap-5")}>
                <BigRing value={total} of={total} testId="steps-ring" />
                <span className="flex min-w-0 flex-col">
                  <span className={LABEL}>Steps done</span>
                  <span className="text-[28px] leading-tight font-bold">All done</span>
                  <span className="text-[15px] text-muted">{redone.length ? `${redone.length} done again` : "In order"}</span>
                </span>
              </div>
              <div className={cx(CARD, "flex-row items-center gap-5")} data-testid="ftf-card">
                <BigRing value={first ? 1 : 0} of={1} label={`${v.visits}×`} tone={first ? "green" : "amber"} />
                <span className="flex min-w-0 flex-col">
                  <span className={LABEL}>First-time fix</span>
                  <span className="text-[28px] leading-tight font-bold">{first ? "Yes" : "No"}</span>
                  <span className="text-[15px] text-muted">{first ? "no second visit" : `${v.visits} visits`}</span>
                </span>
              </div>
              <div className={CARD} data-testid="line-down-card">
                <div className="flex items-start justify-between gap-3">
                  <span className="flex flex-col">
                    <span className={LABEL}>Line down</span>
                    <span className="text-[52px] leading-none font-bold tabular-nums" data-testid="line-down">
                      {v.lineDownSeconds === null ? "—" : fmtHm(v.lineDownSeconds)}
                    </span>
                  </span>
                  <span className="flex flex-col items-end">
                    <span className={LABEL}>Repair</span>
                    <span className="text-[28px] font-bold text-ink-2 tabular-nums" data-testid="repair-time">
                      {repair === null ? "—" : fmtMin(repair)}
                    </span>
                  </span>
                </div>
                <span className="pt-2 text-[14px] text-muted" data-testid="vs-median">
                  {v.medianSeconds === null
                    ? "No earlier repairs of this fault to compare with"
                    : `${v.fault.code} median ${fmtMin(v.medianSeconds)} · ${faster === null ? "—" : faster > 0 ? `this repair ${faster} min faster` : faster < 0 ? `this repair ${-faster} min slower` : "same as the median"}`}
                </span>
              </div>
              <div className={CARD} data-testid="deviations-card">
                <span className={LABEL}>Deviations</span>
                <span className={cx("text-[52px] leading-none font-bold", redone.length ? "text-amber-ink" : "text-primary-ink")} data-testid="deviation-count">
                  {redone.length}
                </span>
                {redone.length === 0 ? (
                  <p className="rounded-[10px] border-l-4 border-primary bg-primary-soft px-3 py-1.5 text-[14px]">
                    <b className="text-primary-ink">Clean run</b> · lock-out and restart in order
                  </p>
                ) : (
                  <p className="rounded-[10px] border-l-4 border-amber bg-amber-soft px-3 py-1.5 text-[14px]">Steps done again: {redone.map((s) => s.n).join(", ")}</p>
                )}
              </div>
              <div className={CARD} data-testid="conformance-card">
                <span className={LABEL}>Conformance · right first time</span>
                <span className={cx("text-[52px] leading-none font-bold", conf === 100 ? "text-primary-ink" : "text-amber-ink")} data-testid="conformance-value">
                  {conf}%
                </span>
                <StepSquares looks={v.steps.map((s) => stepLook(s, v.currentStep, true))} testId="step-squares" />
              </div>
              <div className={cx(CARD, "flex-row items-center gap-5")} data-testid="clips-card">
                <span aria-hidden className="flex size-[76px] flex-none items-center justify-center rounded-[16px] bg-primary-soft text-[32px] text-primary">
                  ▶
                </span>
                <span className="flex min-w-0 flex-col">
                  <span className={LABEL}>Clips saved</span>
                  <span className="text-[52px] leading-none font-bold">{v.clips}</span>
                  <span className="text-[15px] text-muted">added to the {v.guide.name}</span>
                </span>
              </div>
            </div>

            {v.causeHint && (
              <div className="flex items-center gap-4 rounded-[18px] border border-primary-line bg-primary-soft px-5 py-3" data-testid="cause-hint">
                <span className="flex size-10 flex-none items-center justify-center rounded-[10px] bg-primary text-[15px] font-bold text-on-strong">AI</span>
                <p className="text-[17px]">
                  <b className="text-primary-ink">{v.causeHint.lead}</b> {v.causeHint.text}
                </p>
              </div>
            )}

            <div className="grid grid-cols-2 gap-4">
              <StepChart v={v} />
              <WhatWasDone v={v} />
            </div>
          </div>
        </div>

        <Clips v={v} onOpen={setClip} />

        <Panel className="py-3">
          <div className="flex flex-wrap items-center gap-3">
            <span className="flex min-w-[280px] flex-1 flex-col">
              <h2 className="text-[17px] font-semibold">Next, in the CMMS</h2>
              <p className="text-[15px] text-ink-2" data-testid="cmms">
                The work order is filled from the repair: cause{v.partUsed ? `, part used (${v.partUsed})` : ""} and times. Check it and close it. FactoryLens AI does not release the line.
              </p>
            </span>
            <LodgeButton onClick={onLodge} />
            <Link href={ROLE_HOME.maintenance_technician} className="tap inline-flex items-center rounded-[var(--fl-radius-md)] border border-primary bg-primary px-6 text-[17px] font-semibold text-on-strong shadow-card hover:bg-primary-hover">
              Back to Repairs
            </Link>
            <Link href="/maintenance/technician/past" className="tap inline-flex items-center rounded-[var(--fl-radius-md)] border border-line-strong bg-surface px-6 text-[17px] font-semibold shadow-card hover:bg-surface-2">
              Past repairs
            </Link>
          </div>
        </Panel>
      </div>
      {clip && (
        <Modal title={`Step ${clip.n}: ${clip.title}`} onClose={() => setClip(null)}>
          <p className="text-[17px]" data-testid="replay-soon">
            Replay coming soon.
          </p>
          <div className="flex justify-end">
            <Btn onClick={() => setClip(null)}>Close</Btn>
          </div>
        </Modal>
      )}
    </>
  );
}

// ---------- the screen ----------

export function RepairApp({ initial }: { initial: ClientRepair }) {
  const [v, setV] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [details, setDetails] = useState<number | null>(null);
  const [lodge, setLodge] = useState(false);
  const [lodged, setLodged] = useState(false);
  const now = useNow();
  const speech = useSpeech();
  const router = useRouter();
  const cur = v.steps[v.currentStep - 1];

  // Voice on: the glasses would say the step when it opens.
  const { say } = speech;
  useEffect(() => {
    if (v.status !== "complete") say(`Step ${cur.n}. ${cur.title}.`);
  }, [cur.n, cur.title, v.status, say]);

  // Optimistic: the screen shows the action's result at once; saves go to the server one after another in the
  // background. If one fails, the screen reloads the repair as the server has it and says so.
  const viewRef = useRef(v);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const pending = useRef(0);
  const show = (next: ClientRepair) => {
    viewRef.current = next;
    setV(next);
  };
  const reload = async () => {
    const res = await fetch(`/api/maintenance/repairs/${v.id}`, { cache: "no-store" }).catch(() => null);
    const body = res?.ok ? ((await res.json().catch(() => null)) as ClientRepair | null) : null;
    if (body) show(body);
  };
  const act = (a: RepairAction) => {
    const next = applyLocal(viewRef.current, a, Date.now());
    if (typeof next === "string") return setError(next);
    setError(null);
    // Closing waits for the server, then goes back to the home: no Repair complete screen in between.
    const closing = next.status === "complete" && a.type === "next";
    if (!closing) show(next);
    if (a.type === "discrepancy") setLodged(true);
    pending.current += 1;
    setSaving(true);
    queue.current = queue.current.then(async () => {
      try {
        const res = await fetch(`/api/maintenance/repairs/${v.id}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(a) });
        const body = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
        if (!res.ok || !body?.ok) throw new Error(body?.error ?? "Could not save. Try again.");
        // Closed: straight back to the Breakdown repair home, which says so. Repair complete stays under Recent repairs.
        if (closing) router.push(`${ROLE_HOME.maintenance_technician}?closed=${encodeURIComponent(v.workOrder)}`);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not save. Try again.");
        await reload();
      } finally {
        pending.current -= 1;
        if (!pending.current) setSaving(false);
      }
    });
  };

  const paused = v.status === "paused";
  const t = now || v.andonAt; // first render on the server: no clock yet

  return (
    <div className="flex min-h-dvh flex-1 flex-col bg-page">
      <TopBar v={v} saving={saving} voice={speech.enabled} onVoice={speech.toggle} onPause={v.status === "in_progress" ? () => void act({ type: "pause" }) : undefined} />
      {error && (
        <div role="alert" className="flex flex-none items-center gap-4 bg-red-soft px-8 py-2 text-[17px] text-red-ink" data-testid="repair-error">
          <Dot color="red" />
          {error}
        </div>
      )}
      {lodged && (
        <div role="status" className="flex flex-none items-center gap-4 bg-amber-soft px-8 py-2 text-[17px] text-amber-ink" data-testid="lodged">
          Discrepancy lodged. Your supervisor sees it with this work order.
          <span className="flex-1" />
          <button type="button" className="font-semibold underline" onClick={() => setLodged(false)}>
            OK
          </button>
        </div>
      )}
      {v.status === "complete" ? (
        <Complete v={v} onLodge={() => setLodge(true)} />
      ) : (
        <div className="flex min-h-0 flex-1 gap-6 px-5 py-4">
          <Guide v={v} act={(a) => void act(a)} onDetails={setDetails} onLodge={() => setLodge(true)} />
          <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 overflow-y-auto pr-1">
            <Metrics v={v} now={t} />
            <Panel className="py-3">
              <div className="grid grid-cols-2 items-start gap-4" data-testid="media">
                <GlassesView />
                <VideoBox
                  title={`Guide video · Step ${cur.n}${v.fastestAt ? ` (fastest repair, ${fmtDay(v.fastestAt)})` : ""}`}
                  text="Guide video: sample clip"
                  testId="guide-video"
                  boxTestId="guide-video-box"
                />
              </div>
            </Panel>
          </div>
        </div>
      )}
      {paused && (
        <div role="dialog" aria-modal="true" aria-label="Paused" className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-6 bg-page/95 p-8">
          <h1 className="text-[56px] font-semibold">Paused</h1>
          <p className="max-w-[640px] text-center text-[22px] text-ink-2">The repair is paused and kept. Step times have stopped; line down keeps counting.</p>
          <Btn variant="success" className="min-h-[72px] px-14 text-[26px]" onClick={() => void act({ type: "resume" })}>
            Resume
          </Btn>
        </div>
      )}
      {details !== null && <DetailsDialog s={v.steps[details - 1]} onClose={() => setDetails(null)} />}
      {lodge && (
        <LodgeDialog
          onClose={() => setLodge(false)}
          onSend={(text) => {
            setLodge(false);
            void act({ type: "discrepancy", text });
          }}
        />
      )}
    </div>
  );
}

