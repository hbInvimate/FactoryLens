"use client";
// "TPM-1184 closed": a small message on the list a closed ticket goes back to. Taken off the address, so a reload
// does not show it again.
import { useEffect } from "react";
import { Dot } from "../ui";

export function ClosedNotice({ text }: { text: string }) {
  useEffect(() => {
    const u = new URL(window.location.href);
    if (!u.searchParams.has("closed")) return;
    u.searchParams.delete("closed");
    window.history.replaceState(window.history.state, "", u.pathname + u.search + u.hash);
  }, []);
  return (
    <div role="status" className="flex w-fit flex-none items-center gap-3 rounded-[12px] border border-primary-line bg-primary-soft px-4 py-2 text-[16px] font-semibold text-primary-ink" data-testid="closed-notice">
      <Dot color="green" />
      {text}
    </div>
  );
}

