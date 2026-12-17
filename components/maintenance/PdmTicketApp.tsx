"use client";
// The PdM ticket screen (docs/maintenance/pdm 02 and 03): the header, the sensor's 14-day trend with the warning and
// alarm lines, the 5-step tracker (any step opens), the step's questions on the left (with the station row on a line
// ticket), the step checklist with Next step / Close ticket and what usually causes this alarm on the right.
// Every answer is stored as it is given, so a paused ticket keeps its answers. No signature.
import { ROLE_HOME } from "@/lib/auth/roles";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type ReactNode } from "react";
import { Chip, cx } from "@/components/ds";
import {
  PDM_STATUS_LABEL, nextPdmStep, outOfRange, pdmQuestionState, pdmStepBlock, pdmStepDone, repairQuestion,
  type PdmAction, type PdmStep, type PdmTicketView,
} from "@/lib/maintenance/pdmModel";
import { answerKey, limitText } from "@/lib/maintenance/tpmModel";
import { Sparkline } from "./Sparkline";
import { Clock, Options, Pill, Reading } from "./TpmTicketApp";

const CARD = "rounded-[22px] border border-line bg-surface shadow-card";

function Chart({ v }: { v: PdmTicketView }) {
  const unit = /vs baseline/i.test(v.sensor.unit) ? "% vs baseline" : v.sensor.unit;
  return (
    <section className={cx(CARD, "flex flex-col gap-2 px-6 py-4")} data-testid="trend-chart">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-[17px] font-bold">
          {v.sensor.measures} ({unit}) · last 14 days
        </h2>
        <span className="text-[14px] text-muted" data-testid="trend-levels">
          amber = {v.sensor.warningText} · red = {v.sensor.alarmText}
        </span>
      </div>
      <Sparkline trend={v.trend} fluid height={130} />
    </section>
  );
}

function Tracker({ v, viewing, open }: { v: PdmTicketView; viewing: number; open: (n: number) => void }) {
  const pos = v.steps.findIndex((s) => s.n === viewing) + 1;
  const closed = v.status === "closed";
  return (
    <section className={cx(CARD, "px-6 py-5")} data-testid="tracker">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-[18px] font-bold">Checksheet steps</h2>
        <span className="text-[14px] text-muted" data-testid="step-of">
          Step {pos} of {v.steps.length} · click any step to open it
        </span>
      </div>
      <ol className="mt-4 flex items-start">
        {v.steps.map((s, i) => {
          const done = pdmStepDone(v, s.n) && (s.n < v.currentStep || closed);
          const here = s.n === viewing;
          return (
            <li key={s.n} className="relative flex flex-1 flex-col items-center gap-2 text-center" data-testid={`tracker-step-${i + 1}`} data-done={done}>
              {i > 0 && <span aria-hidden className={cx("absolute top-[21px] right-1/2 h-[3px] w-full", done || pdmStepDone(v, v.steps[i - 1].n) ? "bg-primary" : "bg-line")} />}
              <button
                type="button"
                onClick={() => open(s.n)}
                aria-current={here ? "step" : undefined}
                aria-label={`Step ${i + 1}: ${s.phase}`}
                className={cx(
                  "relative z-[1] flex size-11 items-center justify-center rounded-full border-2 text-[15px] font-semibold",
                  done ? "border-primary bg-primary text-on-strong" : here ? "border-primary bg-surface text-primary-ink" : "border-line bg-surface text-muted",
                  here && "ring-4 ring-primary-soft",
                )}
              >
                {done ? "✓" : i + 1}
              </button>
              <span className={cx("px-1 text-[14px] leading-tight", here ? "font-bold" : "font-semibold text-ink-2")}>{s.phase}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** ST-10 … ST-50 on a line ticket, with this ticket's station and gun marked. */
function Stations({ v }: { v: PdmTicketView }) {
  if (!v.station || v.stations.length === 0) return null;
  return (
    <div className="grid grid-cols-5 gap-2" role="list" aria-label="Stations" data-testid="stations">
      {v.stations.map((st) => {
        const here = st === v.station;
        return (
          <span
            key={st}
            role="listitem"
            aria-current={here ? "true" : undefined}
            className={cx("flex min-h-[36px] items-center justify-center rounded-[10px] border text-[14px]", here ? "border-2 border-primary bg-primary-soft font-bold text-primary-ink" : "border-line bg-surface text-ink")}
            data-testid={`station-${st}`}
          >
            {here ? v.stationLabel : st}
          </span>
        );
      })}
    </div>
  );
}

function RepairBox({ v, locked, send }: { v: PdmTicketView; locked: boolean; send: (a: PdmAction) => void }) {
  const [text, setText] = useState("");
  if (v.repair) {
    return (
      <p className="rounded-[14px] border border-primary-line bg-primary-soft px-4 py-3 text-[15px] text-primary-ink" data-testid="repair-made">
        Repair ticket {v.repair.workOrder} created → shows in Breakdown repair. This ticket stays open until it is fixed{v.repair.done ? " (fixed ✓)" : ""}.
      </p>
    );
  }
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-[16px] border border-red/40 bg-red-soft px-4 py-3" data-testid="repair-box">
      <input
        type="text"
        aria-label="What needs repairing"
        placeholder="What needs repairing, and where"
        value={text}
        disabled={locked}
        onChange={(e) => setText(e.target.value)}
        className="h-[42px] min-w-[240px] flex-1 rounded-[12px] border border-line bg-surface px-3 text-[15px]"
      />
      <button
        type="button"
        disabled={locked || !text.trim()}
        onClick={() => send({ type: "repair", text: text.trim() })}
        className="min-h-[42px] rounded-full border border-primary bg-primary px-4 text-[14px] font-semibold text-on-strong hover:bg-primary-hover disabled:opacity-60"
        data-testid="create-repair"
      >
        Create repair ticket
      </button>
    </div>
  );
}

/** The cause and what was done: needed to close, and shown on the Closed list and in "What usually causes this". */
function CauseNote({ v, locked, send }: { v: PdmTicketView; locked: boolean; send: (a: PdmAction) => void }) {
  const [cause, setCause] = useState(v.cause);
  const [outcome, setOutcome] = useState(v.outcome);
  const save = () => (cause.trim() !== v.cause || outcome.trim() !== v.outcome) && send({ type: "note", cause: cause.trim(), outcome: outcome.trim() });
  return (
    <div className="flex flex-col gap-2 rounded-[16px] border border-line bg-surface-2 px-4 py-3" data-testid="cause-note">
      <b className="text-[15px]">Cause and fix</b>
      <input
        type="text"
        aria-label="Cause found"
        placeholder="Cause found (e.g. Kinked hose)"
        value={cause}
        disabled={locked}
        onChange={(e) => setCause(e.target.value)}
        onBlur={save}
        className="h-[40px] rounded-[10px] border border-line bg-surface px-3 text-[15px]"
      />
      <input
        type="text"
        aria-label="What was done"
        placeholder="What was done (e.g. Hose replaced · 7.6 L/min)"
        value={outcome}
        disabled={locked}
        onChange={(e) => setOutcome(e.target.value)}
        onBlur={save}
        className="h-[40px] rounded-[10px] border border-line bg-surface px-3 text-[15px]"
      />
    </div>
  );
}

function StepCard({ v, s, locked, send }: { v: PdmTicketView; s: PdmStep; locked: boolean; send: (a: PdmAction) => void }) {
  const pos = v.steps.indexOf(s) + 1;
  const last = pos === v.steps.length;
  const rq = repairQuestion(s);
  const bad = last ? outOfRange(v) : [];
  return (
    <section className={cx(CARD, "flex min-w-0 flex-col gap-3 px-6 py-5")} data-testid="step-card">
      <span className="text-[13px] font-bold tracking-[0.1em] text-primary-ink uppercase">
        Step {pos} · {s.phase}
      </span>
      <h2 className="text-[24px] leading-tight font-bold">{s.title}</h2>
      {s.intro && <p className="text-[15px] text-ink-2">{s.intro}</p>}
      <Stations v={v} />
      <ul className="flex flex-col">
        {s.questions.map((q) => {
          const a = v.answers[answerKey(s.n, q.n)];
          const st = pdmQuestionState(v, s.n, q);
          const outLast = bad.includes(q);
          return (
            <li key={q.n} className="flex flex-col gap-2 border-b border-line py-3" data-testid={`question-${s.n}.${q.n}`} data-answered={st.answered}>
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex min-w-[220px] flex-1 flex-col">
                  <span className="text-[16px]">
                    {q.label}
                    {q.safety && (
                      <span className="ml-2 rounded-[6px] bg-red-soft px-1.5 py-0.5 align-middle text-[11px] font-bold tracking-wide text-red-ink" data-testid="safety">
                        SAFETY
                      </span>
                    )}
                  </span>
                  {q.hint && <span className="text-[13px] text-muted">{q.hint}</span>}
                </div>
                {q.kind === "number" ? (
                  <Reading q={q} value={a?.number ?? null} locked={locked} save={(n) => send({ type: "answer", step: s.n, question: q.n, value: null, number: n })} />
                ) : (
                  <Options q={q} value={a?.value ?? null} locked={locked} choose={(o) => send({ type: "answer", step: s.n, question: q.n, value: o, number: null })} />
                )}
              </div>
              {st.safetyStop && (
                <p className="text-[14px] font-semibold text-red-ink" role="alert" data-testid="safety-stop">
                  SAFETY: do not continue until this is done.
                </p>
              )}
              {outLast ? (
                <p className="text-[14px] font-semibold text-red-ink" role="alert" data-testid="not-in-range">
                  Not back in range ({limitText(q)}). Fix it before closing.
                </p>
              ) : (
                st.outOfLimit && (
                  <p className="text-[14px] font-semibold text-amber-ink" data-testid="out-of-limit">
                    Outside the limit ({limitText(q)}).
                  </p>
                )
              )}
              {rq?.n === q.n && a?.value === "Yes" && <RepairBox v={v} locked={locked} send={send} />}
            </li>
          );
        })}
      </ul>
      {last && <CauseNote v={v} locked={locked} send={send} />}
    </section>
  );
}

function Checklist({ v, s, locked, send, onNext }: { v: PdmTicketView; s: PdmStep; locked: boolean; send: (a: PdmAction) => void; onNext: () => void }) {
  const states = s.questions.map((q) => pdmQuestionState(v, s.n, q));
  const ok = (i: number) => states[i].answered && !states[i].safetyStop;
  const done = states.filter((_, i) => ok(i)).length;
  const block = pdmStepBlock(v, s.n);
  const last = nextPdmStep(v, s.n) === null;
  const pct = s.questions.length ? (done / s.questions.length) * 100 : 100;
  let button: ReactNode;
  if (v.status === "closed") {
    button = (
      <span className="flex min-h-[56px] items-center justify-center rounded-[14px] bg-primary-soft text-[17px] font-bold text-primary-ink" data-testid="ticket-closed">
        Ticket closed ✓
      </span>
    );
  } else if (block) {
    button = (
      <button type="button" disabled className="min-h-[56px] rounded-[14px] bg-line px-3 text-[17px] font-bold text-muted" data-testid={last ? "close-ticket" : "next-step"}>
        {block}
      </button>
    );
  } else {
    button = (
      <button
        type="button"
        disabled={locked}
        onClick={() => (last ? send({ type: "close" }) : onNext())}
        className="min-h-[56px] rounded-[14px] bg-primary text-[17px] font-bold text-on-strong hover:bg-primary-hover disabled:opacity-60"
        data-testid={last ? "close-ticket" : "next-step"}
      >
        {last ? "Close ticket ✓" : "Next step →"}
      </button>
    );
  }
  return (
    <section className={cx(CARD, "flex flex-col gap-3 px-5 py-5")} data-testid="step-checklist">
      <div className="flex items-baseline justify-between">
        <h2 className="text-[20px] font-bold">Step checklist</h2>
        <span className="text-[14px] text-muted" data-testid="checklist-count">
          {done} of {s.questions.length}
        </span>
      </div>
      <span className="h-[6px] overflow-hidden rounded-full bg-line" aria-hidden>
        <span className="block h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
      </span>
      <ul className="flex flex-col">
        {s.questions.map((q, i) => (
          <li key={q.n} className="flex items-center justify-between border-b border-line py-2 text-[15px]">
            {q.shortLabel}
            <span aria-label={ok(i) ? "done" : "to do"} className={ok(i) ? "text-primary" : "text-line-strong"}>
              {ok(i) ? "✓" : "○"}
            </span>
          </li>
        ))}
      </ul>
      {button}
    </section>
  );
}

function UsualCauses({ v }: { v: PdmTicketView }) {
  return (
    <section className={cx(CARD, "flex flex-col gap-1 px-5 py-5")} data-testid="usual-causes">
      <div className="flex items-baseline justify-between pb-1">
        <h2 className="text-[20px] font-bold">What usually causes this</h2>
        <span className="text-[14px] text-muted">last 12 months</span>
      </div>
      {v.usualCauses.length === 0 ? (
        <p className="py-2 text-[15px] text-muted">No closed tickets for this alarm yet.</p>
      ) : (
        <ul className="flex flex-col">
          {v.usualCauses.map((c) => (
            <li key={c.cause} className="flex items-center justify-between gap-2 border-b border-line py-2.5 text-[15px]">
              {c.cause}
              <Chip tone="gray" size="sm" className="px-2! text-[12px]!">
                {c.n}×
              </Chip>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function PdmTicketApp({ initial }: { initial: PdmTicketView }) {
  const [v, setV] = useState(initial);
  const closed = v.status === "closed";
  const [viewing, setViewing] = useState(closed ? (initial.steps.at(-1)?.n ?? 1) : initial.currentStep);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const paused = v.status === "paused";
  const locked = paused || closed;

  // Actions go one at a time, in order; the stored ticket is shown once the last one is back.
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const waiting = useRef(0);
  const post = (a: PdmAction): Promise<boolean> => {
    waiting.current += 1;
    const run = queue.current.then(async () => {
      setError(null);
      const url = `/api/maintenance/pdm/${encodeURIComponent(v.id)}`;
      try {
        const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(a) });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) {
          setError((body as { error?: string }).error ?? "That could not be saved. Try again.");
          const again = await fetch(url);
          if (again.ok) setV(await again.json());
          return false;
        }
        if (waiting.current === 1) setV(body as PdmTicketView);
        return true;
      } catch {
        setError("No connection. Your answer was not saved: try again.");
        return false;
      } finally {
        waiting.current -= 1;
      }
    });
    queue.current = run;
    return run;
  };

  const send = (a: PdmAction) => {
    if (a.type === "answer") {
      setV((cur) => ({ ...cur, status: cur.status === "open" ? "in_progress" : cur.status, answers: { ...cur.answers, [answerKey(a.step, a.question)]: { value: a.value, number: a.number } } }));
    }
    if (a.type === "note") setV((cur) => ({ ...cur, cause: a.cause, outcome: a.outcome }));
    start(async () => {
      const ok = await post(a);
      // Closed: back to the PdM list.
      if (ok && a.type === "close") router.push(`${ROLE_HOME.maintenance_technician}/pdm?closed=${encodeURIComponent(v.ticketNo)}`);
    });
  };

  const step = v.steps.find((s) => s.n === viewing) ?? v.steps[0];
  const dot = closed ? "bg-primary" : v.status === "in_progress" ? "bg-red" : paused ? "bg-amber" : "bg-line-strong";
  const sub = [`Sensor ${v.sensor.code}${v.sensor.point && !v.station ? ` on ${v.sensor.point}` : ""}`, `now ${v.sensor.now}`, `checksheet ${v.checklist.code} rev ${v.checklist.revision}`];

  return (
    <main className="page-main flex flex-col gap-5" aria-busy={pending}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1">
          <span className="text-[13px] font-semibold tracking-[0.12em] text-muted uppercase" data-testid="ticket-eyebrow">
            Predictive ticket {v.ticketNo} · raised {v.raised} · {v.level}
          </span>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-[30px] leading-tight font-bold">
              {v.machine} · {v.title}
            </h1>
            {v.demo && (
              <Chip tone="amber" size="sm">
                Demo data
              </Chip>
            )}
          </div>
          <p className="text-[16px] text-muted" data-testid="ticket-sub">
            {sub.join(" · ")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Pill testId="pdm-status" className={closed ? "border-primary-line bg-primary-soft text-primary-ink" : v.status === "in_progress" ? "border-red/40 bg-red-soft text-red-ink" : ""}>
            <span aria-hidden className={cx("size-2.5 rounded-full", dot)} />
            {PDM_STATUS_LABEL[v.status]}
          </Pill>
          <Pill testId="technician">{v.technician}</Pill>
          <Clock />
          {v.status === "in_progress" && (
            <button type="button" onClick={() => send({ type: "pause" })} className="min-h-[36px] rounded-full border border-line bg-surface px-4 text-[15px] font-semibold hover:bg-surface-2" data-testid="pause">
              Pause
            </button>
          )}
        </div>
      </div>

      {paused && (
        <div className="flex flex-wrap items-center gap-4 rounded-[16px] border border-amber/40 bg-amber-soft px-5 py-3" role="status" data-testid="paused">
          <span className="flex-1 text-[16px] text-amber-ink">
            <b>Paused.</b> Your answers are saved. Continue where you stopped.
          </span>
          <button type="button" onClick={() => send({ type: "resume" })} className="min-h-[44px] rounded-[12px] bg-primary px-5 text-[16px] font-bold text-on-strong hover:bg-primary-hover" data-testid="resume">
            Continue
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="rounded-[14px] border border-red/40 bg-red-soft px-4 py-3 text-[15px] text-red-ink" data-testid="pdm-error">
          {error}
        </p>
      )}

      <Chart v={v} />
      <Tracker v={v} viewing={step.n} open={setViewing} />

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <StepCard key={step.n} v={v} s={step} locked={locked} send={send} />
        <div className="flex flex-col gap-5">
          <Checklist
            v={v}
            s={step}
            locked={locked || pending}
            send={send}
            onNext={() =>
              start(async () => {
                const to = nextPdmStep(v, step.n);
                if ((await post({ type: "next", step: step.n })) && to !== null) setViewing(to);
              })
            }
          />
          <UsualCauses v={v} />
        </div>
      </div>
    </main>
  );
}
