"use client";
// "Line down 10:00": how long since the andon call, ticking. Server-rendered from `initial` until the clock starts.
import { useNow } from "@/lib/client/hooks";
import { fmtClock } from "@/lib/format";

export function LineDown({ andonAt, initial }: { andonAt: number; initial: number }) {
  const now = useNow();
  return <>{fmtClock((now || initial) - andonAt)}</>;
}
