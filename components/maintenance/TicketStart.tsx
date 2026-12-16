"use client";
// Start on a breakdown ticket: its asset, fault and repair guide come from the ticket. Opens the repair steps.
import { ROLE_HOME } from "@/lib/auth/roles";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { cx } from "@/components/ds";

export function TicketStart({ id, label }: { id: string; label: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const go = () =>
    start(async () => {
      setError(null);
      try {
        const res = await fetch(`/api/maintenance/repairs/${encodeURIComponent(id)}/start`, { method: "POST" });
        const body = (await res.json().catch(() => ({}))) as { id?: string; error?: string };
        if (!res.ok || !body.id) throw new Error(body.error ?? "The repair could not be started.");
        router.push(`${ROLE_HOME.maintenance_technician}/repair/${body.id}`);
      } catch (e) {
        setError(e instanceof Error ? e.message : "The repair could not be started.");
      }
    });

  return (
    <div className="flex flex-col items-end gap-1.5">
      <button
        type="button"
        onClick={go}
        disabled={pending}
        aria-label={`Start ${label}`}
        className={cx("inline-flex min-h-[56px] items-center gap-2 rounded-[14px] bg-primary px-7 text-[18px] font-bold whitespace-nowrap text-on-strong shadow-card hover:bg-primary-hover disabled:opacity-60")}
        data-testid="ticket-start"
      >
        ▶ {pending ? "Starting…" : "Start"}
      </button>
      {error && (
        <span role="alert" className="max-w-[260px] text-right text-[14px] text-red-ink">
          {error}
        </span>
      )}
    </div>
  );
}
