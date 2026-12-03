"use client";
// Start a repair: the big button on the Technician home and the one in the sidebar. Both start a new E-217
// breakdown repair on Cold press 2 (the andon call is now) and open it.
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { cx } from "@/components/ds";

export function StartRepair({ variant }: { variant: "hero" | "sidebar" }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const go = () =>
    start(async () => {
      setError(null);
      try {
        const res = await fetch("/api/maintenance/repairs", { method: "POST" });
        const body = (await res.json().catch(() => ({}))) as { id?: string; error?: string };
        if (!res.ok || !body.id) throw new Error(body.error ?? "The repair could not be started.");
        router.push(`/maintenance/repair/${body.id}`);
      } catch (e) {
        setError(e instanceof Error ? e.message : "The repair could not be started.");
      }
    });

  if (variant === "sidebar") {
    return (
      <>
        <button
          type="button"
          onClick={go}
          disabled={pending}
          className="tap inline-flex items-center justify-center gap-2 rounded-[14px] bg-primary px-4 text-[17px] font-bold text-on-strong hover:bg-primary-hover disabled:opacity-60"
          data-testid="sidebar-start-repair"
        >
          ▶ {pending ? "Starting…" : "Start a repair"}
        </button>
        {error && (
          <span role="alert" className="text-[14px] text-red-ink">
            {error}
          </span>
        )}
      </>
    );
  }
  return (
    <div className="flex flex-col items-end gap-1.5">
      <button
        type="button"
        onClick={go}
        disabled={pending}
        className={cx("inline-flex min-h-[64px] items-center gap-2 rounded-[16px] bg-primary px-8 text-[22px] font-bold text-on-strong shadow-card hover:bg-primary-hover disabled:opacity-60")}
        data-testid="start-the-repair"
      >
        ▶ {pending ? "Starting…" : "Start the repair"}
      </button>
      {error && (
        <span role="alert" className="max-w-[320px] text-right text-[14px] text-red-ink">
          {error}
        </span>
      )}
    </div>
  );
}
