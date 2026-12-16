"use client";
import { ROLE_HOME } from "@/lib/auth/roles";
import { useRouter } from "next/navigation";
import { useOptimistic, useTransition } from "react";

/** "Include sample data", as on /quality/engineer: ?sample=1 or 0, the same default. */
export function SampleSwitch({ on }: { on: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [shown, setShown] = useOptimistic(on);
  return (
    <label className="tap inline-flex cursor-pointer items-center gap-3 rounded-[var(--fl-radius-md)] border border-line-strong bg-surface px-4 text-[18px]" aria-busy={pending}>
      <input
        type="checkbox"
        className="size-6 accent-primary"
        checked={shown}
        onChange={(e) => {
          const next = e.target.checked;
          start(() => {
            setShown(next);
            router.push(`${ROLE_HOME.quality_technician}/sessions?sample=${next ? 1 : 0}`);
          });
        }}
      />
      Include sample data
    </label>
  );
}
