"use client";
// "Reset TPM demo" next to the Demo data label on the TPM page (with Show demo data ON): the TPM demo tickets back to
// the start, TPM-1184 HU-2 open again. Breakdown tickets are not touched.
import { useState, useTransition } from "react";
import { resetTpmDemo } from "@/app/demo-actions";

export function ResetTpmDemo() {
  const [busy, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const reset = () => {
    if (!window.confirm("Reset TPM demo tickets?")) return;
    setError(null);
    start(async () => {
      const r = await resetTpmDemo().catch(() => ({ error: "Could not reset. Try again." }));
      if (r.error) setError(r.error);
    });
  };
  return (
    <>
      <button
        type="button"
        onClick={reset}
        disabled={busy}
        className="tap inline-flex min-h-[36px]! items-center rounded-[var(--fl-radius-md)] border border-line-strong bg-surface px-3 text-[14px] font-semibold text-ink hover:bg-surface-2 disabled:opacity-70"
        data-testid="reset-tpm-demo"
      >
        {busy ? "Resetting…" : "Reset TPM demo"}
      </button>
      {error && (
        <span role="alert" className="text-[14px] text-red-ink">
          {error}
        </span>
      )}
    </>
  );
}
