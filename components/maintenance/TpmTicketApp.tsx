"use client";
// The TPM ticket screen (screens 03-16 in docs/maintenance/tpm/screens): the header, the step tracker (any step opens),
// the step's questions on the left, the step checklist with Next step / Close ticket on the right, and the glasses
// box. Every answer is stored as it is given, so a paused ticket continues where it stopped.
import { ROLE_HOME } from "@/lib/auth/roles";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { Chip, cx } from "@/components/ds";
import { fmtTime } from "@/lib/maintenance/model";
import {
  MAX_PHOTOS, TPM_STATUS_LABEL, answerKey, limitText, questionState, stepBlock, stepDone,
  type TagColour, type TpmAction, type TpmQuestion, type TpmStep, type TpmTag, type TpmTicketView,
} from "@/lib/maintenance/tpmModel";

const CARD = "rounded-[22px] border border-line bg-surface shadow-card";

/** A photo from the camera or a file, made small enough to store: at most 800 px, JPEG. */
async function shrink(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 800 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.7);
}

export function Pill({ children, testId, className }: { children: ReactNode; testId?: string; className?: string }) {
  return (
    <span className={cx("inline-flex min-h-[36px] items-center gap-2 rounded-full border border-line bg-surface px-3.5 text-[15px] font-semibold", className)} data-testid={testId}>
      {children}
    </span>
  );
}

export function Clock() {
  const [now, setNow] = useState<string | null>(null);
  useEffect(() => {
    const tick = () => setNow(fmtTime(Date.now()));
    tick();
    const t = setInterval(tick, 15_000);
    return () => clearInterval(t);
  }, []);
  return <Pill testId="clock">{now ?? "--:--"}</Pill>;
}

function Tracker({ v, viewing, open }: { v: TpmTicketView; viewing: number; open: (n: number) => void }) {
  return (
    <section className={cx(CARD, "px-6 py-5")} data-testid="tracker">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-[18px] font-bold">TPM steps</h2>
        <span className="text-[14px] text-muted" data-testid="step-of">
          Step {viewing} of {v.steps.length} · click any step to open it
        </span>
      </div>
      <ol className="mt-4 flex items-start">
        {v.steps.map((s, i) => {
          const done = stepDone(v, s.n) && (s.n < v.currentStep || v.status === "closed");
          const here = s.n === viewing;
          return (
            <li key={s.n} className="relative flex flex-1 flex-col items-center gap-2 text-center" data-testid={`tracker-step-${s.n}`} data-done={done}>
              {i > 0 && <span aria-hidden className={cx("absolute top-[21px] right-1/2 h-[3px] w-full", done || stepDone(v, s.n - 1) ? "bg-primary" : "bg-line")} />}
              <button
                type="button"
                onClick={() => open(s.n)}
                aria-current={here ? "step" : undefined}
                aria-label={`Step ${s.n}: ${s.phase}`}
                className={cx(
                  "relative z-[1] flex size-11 items-center justify-center rounded-full border-2 text-[15px] font-semibold",
                  done ? "border-primary bg-primary text-on-strong" : here ? "border-primary bg-surface text-primary-ink" : "border-line bg-surface text-muted",
                  here && "ring-4 ring-primary-soft",
                )}
              >
                {done ? "✓" : s.n}
              </button>
              <span className={cx("px-1 text-[14px] leading-tight", here ? "font-bold" : "font-semibold text-ink-2")}>{s.phase}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

export function Options({ q, value, locked, choose }: { q: TpmQuestion; value: string | null; locked: boolean; choose: (v: string) => void }) {
  return (
    <div className="flex flex-none flex-wrap justify-end gap-2">
      {q.options.map((o) => {
        const on = value === o;
        const bad = q.tagAnswers.includes(o);
        return (
          <button
            key={o}
            type="button"
            disabled={locked}
            aria-pressed={on}
            onClick={() => choose(o)}
            className={cx(
              "min-h-[40px] rounded-full border px-4 text-[15px] font-semibold disabled:cursor-not-allowed",
              on ? (bad ? "border-red bg-red text-on-strong" : "border-primary bg-primary text-on-strong") : "border-line bg-surface text-ink hover:bg-surface-2",
            )}
          >
            {o}
          </button>
        );
      })}
    </div>
  );
}

export function Reading({ q, value, locked, save }: { q: TpmQuestion; value: number | null; locked: boolean; save: (n: number | null) => void }) {
  const [text, setText] = useState(value === null ? "" : String(value));
  const commit = () => {
    const t = text.trim().replace(",", ".");
    const n = t === "" ? null : Number(t);
    if (n !== null && !Number.isFinite(n)) return;
    if (n !== value) save(n);
  };
  const lim = limitText(q);
  return (
    <div className="flex flex-none items-center gap-3">
      <span className="relative">
        <input
          type="text"
          inputMode="decimal"
          aria-label={q.label}
          value={text}
          disabled={locked}
          onChange={(e) => setText(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => e.key === "Enter" && (e.currentTarget as HTMLInputElement).blur()}
          className={cx("h-[42px] w-[150px] rounded-[12px] border px-3 pr-12 text-[16px]", value !== null ? "border-primary bg-primary-soft" : "border-line bg-surface")}
        />
        <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-[14px] text-muted">{q.unit}</span>
      </span>
      {lim && <span className="w-[110px] text-[13px] text-muted">{lim}</span>}
    </div>
  );
}

function TagEditor({ v, step, q, locked, send }: { v: TpmTicketView; step: number; q: TpmQuestion; locked: boolean; send: (a: TpmAction) => void }) {
  const tag = v.tags.find((g) => g.step === step && g.question === q.n);
  const [text, setText] = useState(tag?.text ?? "");
  const [colour, setColour] = useState<TagColour>(tag?.colour ?? "red");
  const photos = (tag?.photos ?? []).map((p) => p.url).filter((u): u is string => !!u);
  const [error, setError] = useState<string | null>(null);
  const save = (over: Partial<{ text: string; colour: TagColour; photos: string[] }>) =>
    send({ type: "tag", step, question: q.n, text: over.text ?? text, colour: over.colour ?? colour, photos: over.photos ?? photos });
  const add = async (files: FileList | null) => {
    setError(null);
    const list = Array.from(files ?? []).slice(0, MAX_PHOTOS - photos.length);
    if (!list.length) return;
    try {
      const urls = await Promise.all(list.map(shrink));
      save({ photos: [...photos, ...urls] });
    } catch {
      setError("That photo could not be read. Try another.");
    }
  };
  const fixed = !!tag?.repairWorkOrder;
  return (
    <div className="flex flex-col gap-3 rounded-[16px] border border-red/40 bg-red-soft px-4 py-3" data-testid={`tag-editor-${step}.${q.n}`}>
      <p className="text-[15px] text-red-ink">
        <b>Abnormality tag will be raised{text ? ":" : "."}</b> {text}
        {text ? "." : ""} Goes to step {v.steps.length}.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <input
          type="text"
          aria-label="What was found and where"
          placeholder="What was found and where"
          value={text}
          disabled={locked}
          onChange={(e) => setText(e.target.value)}
          onBlur={() => text.trim() !== (tag?.text ?? "") && save({ text: text.trim() })}
          className="h-[42px] min-w-[260px] flex-1 rounded-[12px] border border-line bg-surface px-3 text-[15px]"
        />
        <div className="flex gap-2" role="group" aria-label="Tag colour">
          {(["red", "white"] as const).map((c) => (
            <button
              key={c}
              type="button"
              aria-pressed={colour === c}
              disabled={locked || fixed}
              onClick={() => {
                setColour(c);
                save({ colour: c });
              }}
              className={cx("min-h-[40px] rounded-full border px-4 text-[14px] font-semibold", colour === c ? (c === "red" ? "border-red bg-red text-on-strong" : "border-ink bg-ink text-surface") : "border-line bg-surface")}
            >
              {c === "red" ? "Red tag" : "White tag"}
            </button>
          ))}
        </div>
      </div>
      <p className="text-[13px] text-ink-2">Red = repair by maintenance (a repair ticket). White = you fix it during this TPM.</p>
      <div className="flex flex-wrap gap-3">
        {photos.map((url, i) => (
          // eslint-disable-next-line @next/next/no-img-element -- a stored data URL, not a remote image
          <img key={i} src={url} alt={`Photo ${i + 1}`} className="h-[72px] w-[110px] rounded-[10px] border border-line object-cover" data-testid="tag-photo" />
        ))}
        {photos.length < MAX_PHOTOS && !locked && (
          <label className="flex h-[72px] w-[110px] cursor-pointer items-end rounded-[10px] bg-surface-2 p-2 text-[13px] text-ink-2 hover:bg-line">
            + Add photo
            <input type="file" accept="image/*" capture="environment" className="sr-only" aria-label="Add photo" onChange={(e) => add(e.target.files)} data-testid="tag-photo-input" />
          </label>
        )}
      </div>
      {photos.length === 0 && <p className="text-[13px] font-semibold text-red-ink">A photo is needed for this finding.</p>}
      {error && (
        <p role="alert" className="text-[13px] text-red-ink">
          {error}
        </p>
      )}
    </div>
  );
}

function Tags({ v, locked, send }: { v: TpmTicketView; locked: boolean; send: (a: TpmAction) => void }) {
  if (v.tags.length === 0) {
    return (
      <p className="rounded-[14px] border-2 border-dashed border-line px-4 py-3 text-[15px] text-muted" data-testid="no-tags">
        No abnormality tags on this ticket.
      </p>
    );
  }
  const made = v.tags.filter((g) => g.repairWorkOrder);
  return (
    <>
      <ul className="flex flex-col" data-testid="tag-list">
        {v.tags.map((g: TpmTag) => (
          <li key={g.n} className="flex flex-wrap items-center gap-3 border-b border-line py-3" data-testid={`tag-${g.n}`}>
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="text-[16px]">
                <b>
                  Tag {g.n} · {g.colour === "red" ? "Red" : "White"}
                </b>{" "}
                · {g.text || "no description yet"}
              </span>
              <span className="text-[13px] text-muted">
                Found in step {g.step} · {g.photos.length} {g.photos.length === 1 ? "photo" : "photos"} · {g.immediateStop ? "immediate stop" : "not an immediate stop"}
              </span>
            </div>
            {g.repairWorkOrder ? (
              <Chip tone="green" size="sm">
                <span data-testid={`repair-no-${g.n}`}>{g.repairWorkOrder}</span>
              </Chip>
            ) : g.colour === "red" ? (
              <button
                type="button"
                disabled={locked}
                onClick={() => send({ type: "repair", tag: g.n })}
                className="min-h-[40px] rounded-full border border-primary bg-primary px-4 text-[14px] font-semibold text-on-strong hover:bg-primary-hover disabled:opacity-60"
                data-testid={`create-repair-${g.n}`}
              >
                Create repair ticket
              </button>
            ) : (
              <Chip tone="gray" size="sm">
                Fixed in TPM
              </Chip>
            )}
          </li>
        ))}
      </ul>
      {made.length > 0 && (
        <p className="rounded-[14px] border border-primary-line bg-primary-soft px-4 py-3 text-[15px] text-primary-ink" data-testid="repairs-made">
          Repair ticket{made.length > 1 ? "s" : ""} {made.map((g) => g.repairWorkOrder).join(", ")} created → shows in Breakdown repair (badge updates).
        </p>
      )}
    </>
  );
}

function StepCard({ v, s, locked, send }: { v: TpmTicketView; s: TpmStep; locked: boolean; send: (a: TpmAction) => void }) {
  const last = s.n === v.steps.length;
  return (
    <section className={cx(CARD, "flex min-w-0 flex-col gap-3 px-6 py-5")} data-testid="step-card">
      <span className="text-[13px] font-bold tracking-[0.1em] text-primary-ink uppercase">
        Step {s.n} · {s.phase}
      </span>
      <h2 className="text-[24px] leading-tight font-bold">{s.title}</h2>
      {s.intro && <p className="text-[15px] text-ink-2">{s.intro}</p>}
      {last && <Tags v={v} locked={locked} send={send} />}
      {s.questions.length === 0 && <p className="text-[15px] text-muted">No checks on this step.</p>}
      <ul className="flex flex-col">
        {s.questions.map((q) => {
          const a = v.answers[answerKey(s.n, q.n)];
          const st = questionState(v, s.n, q);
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
                  <Reading
                    q={q}
                    value={a?.number ?? null}
                    locked={locked}
                    save={(n) => send({ type: "answer", step: s.n, question: q.n, value: null, number: n })}
                  />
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
              {st.needsTag && <TagEditor key={`${s.n}.${q.n}`} v={v} step={s.n} q={q} locked={locked} send={send} />}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Checklist({ v, s, locked, send, onNext }: { v: TpmTicketView; s: TpmStep; locked: boolean; send: (a: TpmAction) => void; onNext: () => void }) {
  const states = s.questions.map((q) => questionState(v, s.n, q));
  const done = states.filter((x) => x.answered && !x.safetyStop).length;
  const block = stepBlock(v, s.n);
  const last = s.n === v.steps.length;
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
            <span aria-label={states[i].answered && !states[i].safetyStop ? "done" : "to do"} className={states[i].answered && !states[i].safetyStop ? "text-primary" : "text-line-strong"}>
              {states[i].answered && !states[i].safetyStop ? "✓" : "○"}
            </span>
          </li>
        ))}
      </ul>
      {button}
    </section>
  );
}

export function TpmTicketApp({ initial, when }: { initial: TpmTicketView; /** "Today 06:02". */ when: string }) {
  const [v, setV] = useState(initial);
  const [viewing, setViewing] = useState(initial.status === "closed" ? initial.steps.length : initial.currentStep);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const paused = v.status === "paused";
  const closed = v.status === "closed";
  const locked = paused || closed;

  // Actions go one at a time, in order; the stored ticket is shown once the last one is back.
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const waiting = useRef(0);
  const post = (a: TpmAction): Promise<boolean> => {
    waiting.current += 1;
    const run = queue.current.then(async () => {
      setError(null);
      const url = `/api/maintenance/tpm/${encodeURIComponent(v.id)}`;
      try {
        const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(a) });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) {
          setError((body as { error?: string }).error ?? "That could not be saved. Try again.");
          const again = await fetch(url);
          if (again.ok) setV(await again.json());
          return false;
        }
        if (waiting.current === 1) setV(body as TpmTicketView);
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

  const send = (a: TpmAction) => {
    // An answer shows at once; the stored ticket replaces it when the server answers.
    if (a.type === "answer") {
      setV((cur) => ({ ...cur, status: cur.status === "not_started" ? "in_progress" : cur.status, answers: { ...cur.answers, [answerKey(a.step, a.question)]: { value: a.value, number: a.number } } }));
    }
    start(async () => {
      const ok = await post(a);
      // Closed: straight back to the TPM page, which says so and lists it first in Past tickets.
      if (ok && a.type === "close") router.push(`${ROLE_HOME.maintenance_technician}/tpm?closed=${encodeURIComponent(v.ticketNo)}`);
    });
  };

  const step = v.steps.find((s) => s.n === viewing) ?? v.steps[0];
  const status = TPM_STATUS_LABEL[v.status];
  const dot = closed ? "bg-primary" : v.status === "in_progress" ? "bg-red" : paused ? "bg-amber" : "bg-line-strong";

  return (
    <main className="page-main flex flex-col gap-5" aria-busy={pending}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1">
          <span className="text-[13px] font-semibold tracking-[0.12em] text-muted uppercase" data-testid="ticket-eyebrow">
            TPM ticket {v.ticketNo} · {when} · Shift {v.shift}
          </span>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-[30px] leading-tight font-bold">
              {v.machine} · {v.checklist.name}
            </h1>
            {v.demo && (
              <Chip tone="amber" size="sm">
                Demo data
              </Chip>
            )}
          </div>
          <p className="text-[16px] text-muted" data-testid="ticket-sub">
            {[v.area, `${v.steps.length} steps`, v.lockoutPoints ? `${v.lockoutPoints} lock-out points` : null, `guide ${v.checklist.code} rev ${v.checklist.revision}`].filter(Boolean).join(" · ")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Pill testId="tpm-status" className={closed ? "border-primary-line bg-primary-soft text-primary-ink" : v.status === "in_progress" ? "border-red/40 bg-red-soft text-red-ink" : ""}>
            <span aria-hidden className={cx("size-2.5 rounded-full", dot)} />
            {status}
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
            <b>Paused at step {v.currentStep}.</b> Your answers are saved. Continue where you stopped.
          </span>
          <button type="button" onClick={() => send({ type: "resume" })} className="min-h-[44px] rounded-[12px] bg-primary px-5 text-[16px] font-bold text-on-strong hover:bg-primary-hover">
            Continue
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="rounded-[14px] border border-red/40 bg-red-soft px-4 py-3 text-[15px] text-red-ink" data-testid="tpm-error">
          {error}
        </p>
      )}

      <Tracker v={v} viewing={step.n} open={setViewing} />

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_400px]">
        <StepCard key={step.n} v={v} s={step} locked={locked} send={send} />
        <div className="flex flex-col gap-5">
          <Checklist
            v={v}
            s={step}
            locked={locked || pending}
            send={send}
            onNext={() =>
              start(async () => {
                if (await post({ type: "next", step: step.n })) setViewing(step.n + 1);
              })
            }
          />
          <section className="flex min-h-[170px] flex-col justify-between rounded-[22px] bg-[#111827] px-5 py-4 text-[#e5e7eb]" data-testid="glasses">
            <span className="flex items-center gap-2 text-[14px]">
              <span aria-hidden className="size-2.5 rounded-full bg-[#6b7280]" />
              Glasses · {v.unit}
            </span>
            <span className="self-center text-[16px] font-semibold">Glasses not connected</span>
            <span className="text-[13px] text-[#9ca3af]">Video will be saved to the ticket when glasses are connected.</span>
          </section>
        </div>
      </div>
    </main>
  );
}
