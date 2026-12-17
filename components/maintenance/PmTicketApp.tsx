"use client";
// The PM ticket screen (docs/maintenance/pm 02 and 03): the header, the step tracker (any step opens), the step's
// questions on the left (with the station row on a line's station steps), the step checklist with Next step / Close
// ticket and the parts kit on the right. Every answer is stored as it is given, so a paused ticket continues where
// it stopped. No signature: the technician is recorded from their sign-in.
import { ROLE_HOME } from "@/lib/auth/roles";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type ReactNode } from "react";
import { Chip, cx } from "@/components/ds";
import {
  PM_STATUS_LABEL, nextStepOf, partStatus, pmQuestionState, pmStepBlock, pmStepDone, problemQuestion,
  type PmAction, type PmStep, type PmTicketView,
} from "@/lib/maintenance/pmModel";
import { answerKey, limitText } from "@/lib/maintenance/tpmModel";
import { Clock, Options, Pill, Reading } from "./TpmTicketApp";

const CARD = "rounded-[22px] border border-line bg-surface shadow-card";
const num = (n: number) => Math.round(n).toLocaleString("en-US");

function Tracker({ v, viewing, open }: { v: PmTicketView; viewing: number; open: (n: number) => void }) {
  const pos = v.steps.findIndex((s) => s.n === viewing) + 1;
  const closed = v.status === "completed";
  return (
    <section className={cx(CARD, "px-6 py-5")} data-testid="tracker">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-[18px] font-bold">PM steps</h2>
        <span className="text-[14px] text-muted" data-testid="step-of">
          Step {pos} of {v.steps.length} · click any step to open it
        </span>
      </div>
      <ol className="mt-4 flex items-start">
        {v.steps.map((s, i) => {
          const done = pmStepDone(v, s.n) && (s.n < v.currentStep || closed);
          const here = s.n === viewing;
          return (
            <li key={s.n} className="relative flex flex-1 flex-col items-center gap-2 text-center" data-testid={`tracker-step-${i + 1}`} data-done={done}>
              {i > 0 && <span aria-hidden className={cx("absolute top-[21px] right-1/2 h-[3px] w-full", done || pmStepDone(v, v.steps[i - 1].n) ? "bg-primary" : "bg-line")} />}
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

/** ST-10 … ST-50 on a line's station steps: each opens its step; a station this PM type skips is greyed out. */
function Stations({ v, s, open }: { v: PmTicketView; s: PmStep; open: (n: number) => void }) {
  if (!s.station || v.stations.length === 0) return null;
  return (
    <div className="grid grid-cols-5 gap-2" role="group" aria-label="Stations" data-testid="stations">
      {v.stations.map((st) => {
        const here = st.code === s.station;
        const done = st.step !== null && pmStepDone(v, st.step) && st.step < v.currentStep;
        return (
          <button
            key={st.code}
            type="button"
            disabled={st.step === null}
            onClick={() => st.step !== null && open(st.step)}
            aria-current={here ? "step" : undefined}
            title={st.step === null ? "Not on this PM type" : undefined}
            className={cx(
              "min-h-[36px] rounded-[10px] border text-[14px]",
              here ? "border-2 border-primary bg-primary-soft font-bold text-primary-ink" : done ? "border-primary-line bg-primary-faint text-primary-ink" : "border-line bg-surface text-ink",
              "disabled:cursor-not-allowed disabled:text-subtle disabled:opacity-60",
            )}
            data-testid={`station-${st.code}`}
          >
            {st.code}
            {done ? " ✓" : ""}
          </button>
        );
      })}
    </div>
  );
}

function RepairBox({ v, locked, send }: { v: PmTicketView; locked: boolean; send: (a: PmAction) => void }) {
  const [text, setText] = useState("");
  if (v.repairWorkOrders.length) {
    return (
      <p className="rounded-[14px] border border-primary-line bg-primary-soft px-4 py-3 text-[15px] text-primary-ink" data-testid="repairs-made">
        Repair ticket{v.repairWorkOrders.length > 1 ? "s" : ""} {v.repairWorkOrders.join(", ")} created → shows in Breakdown repair. The PM still closes.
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

function PartsUsed({ v, locked, send }: { v: PmTicketView; locked: boolean; send: (a: PmAction) => void }) {
  const [name, setName] = useState("");
  const [qty, setQty] = useState("1");
  return (
    <div className="flex flex-col gap-2 rounded-[16px] border border-line bg-surface-2 px-4 py-3" data-testid="parts-used">
      <b className="text-[15px]">Parts used</b>
      {v.kit.map((p) => (
        <label key={p.n} className="flex items-center gap-3 text-[15px]">
          <span className="min-w-0 flex-1">
            {p.name}
            <span className="text-muted"> · kit {num(p.qty)}{p.unit ? ` ${p.unit}` : ""}</span>
          </span>
          <input
            type="number"
            min={0}
            step="any"
            disabled={locked}
            defaultValue={p.used ?? ""}
            placeholder="0"
            aria-label={`${p.name} used`}
            onBlur={(e) => {
              const n = e.target.value === "" ? null : Number(e.target.value);
              if (n !== null && Number.isFinite(n) && n >= 0 && n !== p.used) send({ type: "part", kit: p.n, qty: n });
            }}
            className="h-[38px] w-[90px] rounded-[10px] border border-line bg-surface px-2 text-right"
            data-testid={`part-used-${p.n}`}
          />
        </label>
      ))}
      {v.extras.map((x) => (
        <span key={x.n} className="flex items-center justify-between text-[15px]" data-testid="extra-part">
          {x.name}
          <span className="text-muted">
            extra · {num(x.qty)}
            {x.unit ? ` ${x.unit}` : ""}
          </span>
        </span>
      ))}
      <div className="flex flex-wrap items-center gap-2 pt-1">
        <input
          type="text"
          placeholder="Extra part"
          aria-label="Extra part"
          value={name}
          disabled={locked}
          onChange={(e) => setName(e.target.value)}
          className="h-[38px] min-w-[160px] flex-1 rounded-[10px] border border-line bg-surface px-2"
        />
        <input
          type="number"
          min={1}
          aria-label="Extra part quantity"
          value={qty}
          disabled={locked}
          onChange={(e) => setQty(e.target.value)}
          className="h-[38px] w-[70px] rounded-[10px] border border-line bg-surface px-2 text-right"
        />
        <button
          type="button"
          disabled={locked || !name.trim() || !(Number(qty) > 0)}
          onClick={() => {
            send({ type: "extra", name: name.trim(), qty: Number(qty), unit: "" });
            setName("");
            setQty("1");
          }}
          className="min-h-[38px] rounded-full border border-line-strong bg-surface px-3 text-[14px] font-semibold hover:bg-surface-2 disabled:opacity-60"
        >
          Add
        </button>
      </div>
    </div>
  );
}

function StepCard({ v, s, locked, send, open }: { v: PmTicketView; s: PmStep; locked: boolean; send: (a: PmAction) => void; open: (n: number) => void }) {
  const pos = v.steps.indexOf(s) + 1;
  const last = pos === v.steps.length;
  const problem = problemQuestion(s);
  return (
    <section className={cx(CARD, "flex min-w-0 flex-col gap-3 px-6 py-5")} data-testid="step-card">
      <span className="text-[13px] font-bold tracking-[0.1em] text-primary-ink uppercase">
        Step {pos} · {s.phase}
      </span>
      <h2 className="text-[24px] leading-tight font-bold">{s.title}</h2>
      {s.intro && <p className="text-[15px] text-ink-2">{s.intro}</p>}
      <Stations v={v} s={s} open={open} />
      <ul className="flex flex-col">
        {s.questions.map((q) => {
          const a = v.answers[answerKey(s.n, q.n)];
          const st = pmQuestionState(v, s.n, q);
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
              {st.outOfLimit && (
                <p className="text-[14px] font-semibold text-amber-ink" data-testid="out-of-limit">
                  Outside the limit ({limitText(q)}).
                </p>
              )}
              {problem?.n === q.n && a?.value === "Yes" && <RepairBox v={v} locked={locked} send={send} />}
            </li>
          );
        })}
      </ul>
      {last && <PartsUsed key={v.kit.map((p) => p.used).join(",")} v={v} locked={locked} send={send} />}
    </section>
  );
}

function Checklist({ v, s, locked, send, onNext }: { v: PmTicketView; s: PmStep; locked: boolean; send: (a: PmAction) => void; onNext: () => void }) {
  const states = s.questions.map((q) => pmQuestionState(v, s.n, q));
  const ok = (i: number) => states[i].answered && !states[i].safetyStop;
  const done = states.filter((_, i) => ok(i)).length;
  const block = pmStepBlock(v, s.n);
  const last = nextStepOf(v, s.n) === null;
  const pct = s.questions.length ? (done / s.questions.length) * 100 : 100;
  let button: ReactNode;
  if (v.status === "completed") {
    button = (
      <span className="flex min-h-[56px] items-center justify-center rounded-[14px] bg-primary-soft text-[17px] font-bold text-primary-ink" data-testid="ticket-closed">
        Ticket closed ✓
      </span>
    );
  } else if (block) {
    button = (
      <button type="button" disabled className="min-h-[56px] rounded-[14px] bg-line text-[17px] font-bold text-muted" data-testid={last ? "close-ticket" : "next-step"}>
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

function Kit({ v }: { v: PmTicketView }) {
  if (v.kit.length === 0) return null;
  const position = (n: number) => {
    const i = v.steps.findIndex((s) => s.n === n);
    return i < 0 ? null : i + 1;
  };
  return (
    <section className={cx(CARD, "flex flex-col gap-1 px-5 py-5")} data-testid="parts-kit">
      <div className="flex items-baseline justify-between pb-1">
        <h2 className="text-[20px] font-bold">Parts kit</h2>
        <span className="text-[14px] text-muted">from stores</span>
      </div>
      <ul className="flex flex-col">
        {v.kit.map((p) => {
          const st = partStatus(p, position);
          return (
            <li key={p.n} className="flex items-center justify-between gap-2 border-b border-line py-2.5 text-[15px]" data-testid={`kit-${p.n}`}>
              <span className="min-w-0">
                {p.name}
                {p.spare ? " (spare)" : ""} · {num(p.qty)}
                {p.unit ? ` ${p.unit}` : ""}
              </span>
              <span data-testid="kit-status">
                <Chip tone={st.tone} size="sm" className="px-2! text-[12px]!">
                  {st.text}
                </Chip>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function PmTicketApp({ initial }: { initial: PmTicketView }) {
  const [v, setV] = useState(initial);
  const closed = v.status === "completed" || v.status === "missed";
  const [viewing, setViewing] = useState(closed ? (initial.steps.at(-1)?.n ?? 1) : initial.currentStep);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const paused = v.status === "paused";
  const locked = paused || closed;

  // Actions go one at a time, in order; the stored ticket is shown once the last one is back.
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const waiting = useRef(0);
  const post = (a: PmAction): Promise<boolean> => {
    waiting.current += 1;
    const run = queue.current.then(async () => {
      setError(null);
      const url = `/api/maintenance/pm/${encodeURIComponent(v.id)}`;
      try {
        const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(a) });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) {
          setError((body as { error?: string }).error ?? "That could not be saved. Try again.");
          const again = await fetch(url);
          if (again.ok) setV(await again.json());
          return false;
        }
        if (waiting.current === 1) setV(body as PmTicketView);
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

  const send = (a: PmAction) => {
    // An answer shows at once; the stored ticket replaces it when the server answers.
    if (a.type === "answer") {
      setV((cur) => ({ ...cur, status: cur.status === "open" ? "in_progress" : cur.status, answers: { ...cur.answers, [answerKey(a.step, a.question)]: { value: a.value, number: a.number } } }));
    }
    start(async () => {
      const ok = await post(a);
      // Closed: back to the PM list, which says so and when the plan is next due.
      if (ok && a.type === "close") router.push(`${ROLE_HOME.maintenance_technician}/pm?closed=${encodeURIComponent(v.ticketNo)}`);
    });
  };

  const step = v.steps.find((s) => s.n === viewing) ?? v.steps[0];
  const dot = closed ? "bg-primary" : v.status === "in_progress" ? "bg-red" : paused ? "bg-amber" : "bg-line-strong";
  const sub = [
    v.area,
    `${v.steps.length} steps`,
    v.lockoutPoints ? `${v.lockoutPoints} lock-out points` : null,
    v.stations.length ? `${v.stations.length} stations` : null,
    `plan ${v.plan.code} rev ${v.plan.revision}`,
    v.counterHours !== null ? `counter ${num(v.counterHours)} h` : null,
  ].filter(Boolean);

  return (
    <main className="page-main flex flex-col gap-5" aria-busy={pending}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1">
          <span className="text-[13px] font-semibold tracking-[0.12em] text-muted uppercase" data-testid="ticket-eyebrow">
            PM ticket {v.ticketNo} · {v.when} · {v.due}
          </span>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-[30px] leading-tight font-bold">
              {v.machine} · {v.pmTypeLabel}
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
          <Pill testId="pm-status" className={closed ? "border-primary-line bg-primary-soft text-primary-ink" : v.status === "in_progress" ? "border-red/40 bg-red-soft text-red-ink" : ""}>
            <span aria-hidden className={cx("size-2.5 rounded-full", dot)} />
            {PM_STATUS_LABEL[v.status]}
          </Pill>
          <Pill testId="technician">{v.technician}</Pill>
          <Clock />
          {v.status === "in_progress" && (
            <button type="button" onClick={() => send({ type: "pause" })} className="min-h-[36px] rounded-full border border-line bg-surface px-4 text-[15px] font-semibold hover:bg-surface-2">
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
          <button type="button" onClick={() => send({ type: "resume" })} className="min-h-[44px] rounded-[12px] bg-primary px-5 text-[16px] font-bold text-on-strong hover:bg-primary-hover">
            Continue
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="rounded-[14px] border border-red/40 bg-red-soft px-4 py-3 text-[15px] text-red-ink" data-testid="pm-error">
          {error}
        </p>
      )}

      <Tracker v={v} viewing={step.n} open={setViewing} />

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <StepCard key={step.n} v={v} s={step} locked={locked} send={send} open={setViewing} />
        <div className="flex flex-col gap-5">
          <Checklist
            v={v}
            s={step}
            locked={locked || pending}
            send={send}
            onNext={() =>
              start(async () => {
                const to = nextStepOf(v, step.n);
                if ((await post({ type: "next", step: step.n })) && to !== null) setViewing(to);
              })
            }
          />
          <Kit v={v} />
        </div>
      </div>
    </main>
  );
}
