"use client";
// "Show demo data" on/off in the user box, and "Reset demo" under it while it is ON.
import { useState, useTransition } from "react";
import { resetDemo, toggleDemo } from "@/app/demo-actions";
import { cx } from "../ui";

export function DemoSwitch({ initial }: { initial: boolean }) {
  const [on, setOn] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const [resetting, setResetting] = useState(false);

  const flip = () => {
    const next = !on;
    setOn(next);
    setError(null);
    start(async () => {
      const r = await toggleDemo(next).catch(() => ({ error: "Could not save. Try again." }));
      if (r.error) {
        setOn(!next);
        setError(r.error);
      }
    });
  };
  const reset = () => {
    if (!window.confirm("Reset all demo tickets to the start?")) return;
    setError(null);
    setResetting(true);
    start(async () => {
      const r = await resetDemo().catch(() => ({ error: "Could not reset. Try again." }));
      setResetting(false);
      if (r.error) setError(r.error);
    });
  };

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        role="switch"
        aria-checked={on}
        onClick={flip}
        disabled={busy}
        className="tap flex w-full items-center justify-between gap-3 rounded-[var(--fl-radius-md)] px-1 text-[15px] font-semibold text-ink disabled:opacity-70"
        data-testid="demo-switch"
      >
        Show demo data
        <span className={cx("relative inline-flex h-6 w-11 flex-none rounded-full transition-colors", on ? "bg-primary" : "bg-line-strong")} aria-hidden>
          <span className={cx("absolute top-0.5 h-5 w-5 rounded-full bg-surface shadow transition-all", on ? "left-[22px]" : "left-0.5")} />
        </span>
      </button>
      {on && (
        <button
          type="button"
          onClick={reset}
          disabled={busy}
          className="tap inline-flex w-full items-center justify-center rounded-[var(--fl-radius-md)] border border-line-strong bg-surface px-3 text-[15px] font-semibold text-ink hover:bg-surface-2 disabled:opacity-70"
          data-testid="reset-demo"
        >
          {resetting ? "Resetting…" : "Reset demo"}
        </button>
      )}
      {error && (
        <span role="alert" className="text-[13px] text-red-ink">
          {error}
        </span>
      )}
    </div>
  );
}
