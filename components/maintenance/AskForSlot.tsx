"use client";
// "Ask for a slot" on a past due PM ticket with no downtime booked: alerts the supervisor, then shows it was asked.
import { useState, useTransition } from "react";
import { askForSlot } from "@/app/pm-actions";
import { buttonClass } from "@/components/ds";

export function AskForSlot({ id }: { id: string }) {
  const [busy, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [asked, setAsked] = useState(false);
  if (asked) {
    return (
      <span className="inline-flex min-h-[38px] items-center rounded-[var(--fl-radius-md)] border border-line px-3 text-[14px] font-semibold text-muted" data-testid="slot-asked">
        Slot asked
      </span>
    );
  }
  return (
    <>
      <button
        type="button"
        disabled={busy}
        onClick={() =>
          start(async () => {
            setError(null);
            const r = await askForSlot(id).catch(() => ({ error: "Could not ask. Try again." }));
            if (r.error) setError(r.error);
            else setAsked(true);
          })
        }
        className={buttonClass("secondary", "min-h-[38px]! px-3! text-[14px]! font-bold")}
        data-testid="ask-for-slot"
      >
        {busy ? "Asking…" : "Ask for a slot"}
      </button>
      {error && (
        <span role="alert" className="w-full text-[14px] text-red-ink">
          {error}
        </span>
      )}
    </>
  );
}
