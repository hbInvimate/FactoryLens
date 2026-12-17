// The header on top of the Maintenance pages that switch between the four maintenance types: where you are on the left,
// the types as a pill switch in the middle. Sticks to the top while the page scrolls.
// The Maintenance Technician's work pages (Repairs, TPM, …) show a red badge with their open tickets on each type.
import Link from "next/link";
import { Suspense, cache } from "react";
import { connection } from "next/server";
import { cx } from "@/components/ds";
import { currentUser } from "@/lib/auth/server";
import { MAINT_TYPES, type MaintTypeSlug } from "@/lib/maintenance/engineer";
import { MAINT_BASE } from "@/lib/maintenance/nav";
import { openCounts, type OpenCounts } from "@/lib/maintenance/tpm";

/** The pill switch is narrow: short names, the full one on hover. */
export const SHORT: Record<MaintTypeSlug, string> = { breakdown: "Breakdown", tpm: "TPM", predictive: "Predictive", preventive: "Preventive" };

export interface TypeTab {
  type: MaintTypeSlug;
  href: string;
  /** Open tickets: a red number on the tab. */
  badge?: number;
}

/** A red number that pulses: the technician's open tickets. Nothing when there are none. */
function Badge({ n, name }: { n: number; name: string }) {
  if (n <= 0) return null;
  return (
    <span
      className="inline-flex h-6 min-w-6 flex-none animate-pulse items-center justify-center rounded-full bg-red px-1.5 text-[13px] font-bold text-on-strong motion-reduce:animate-none"
      aria-label={`${n} open`}
      data-testid={`badge-${name}`}
    >
      {n}
    </span>
  );
}

export function TypeHeader({ crumb, type, tabs }: { crumb: string; type: MaintTypeSlug; tabs: TypeTab[] }) {
  return (
    <header
      className="sticky top-0 z-20 grid min-h-[64px] grid-cols-1 items-center gap-2 border-b border-line bg-surface px-4 py-2 lg:grid-cols-[1fr_auto_1fr] lg:px-8 print:static"
      data-testid="type-header"
    >
      <nav aria-label="Breadcrumb" className="min-w-0">
        <ol className="flex min-w-0 items-center gap-2 text-[15px] text-muted">
          <li className="truncate">Maintenance</li>
          <li aria-hidden>›</li>
          <li className="truncate">{crumb}</li>
          <li aria-hidden>›</li>
          <li aria-current="page" className="truncate font-semibold text-ink" data-testid="crumb-type">
            {SHORT[type]}
          </li>
        </ol>
      </nav>
      <nav aria-label="Pick a type" className="flex max-w-full justify-self-start overflow-x-auto lg:justify-self-center">
        <div className="inline-flex gap-1 rounded-[14px] border border-line bg-surface-2 p-1">
          {tabs.map((t) => {
            const on = t.type === type;
            const title = MAINT_TYPES.find((m) => m.slug === t.type)!.title;
            return (
              <Link
                key={t.type}
                href={t.href}
                title={title}
                aria-current={on ? "page" : undefined}
                className={cx(
                  "inline-flex min-h-[40px] items-center gap-2 rounded-[10px] px-4 text-[15px] whitespace-nowrap transition",
                  on ? "bg-surface font-semibold text-primary-ink shadow-card" : "font-medium text-ink-2 hover:text-ink",
                )}
              >
                {SHORT[t.type]}
                {t.badge !== undefined && <Badge n={t.badge} name={t.type} />}
              </Link>
            );
          })}
        </div>
      </nav>
      <span aria-hidden className="hidden lg:block" />
    </header>
  );
}

// ---------- The Maintenance Technician's work pages ----------

const base = MAINT_BASE.maint;
/** Where each type's work is for the Maintenance Technician; the key of its count in OpenCounts. */
const WORK: { type: MaintTypeSlug; href: string; count: keyof OpenCounts }[] = [
  { type: "breakdown", href: base, count: "breakdown" },
  { type: "tpm", href: `${base}/tpm`, count: "tpm" },
  { type: "predictive", href: `${base}/soon/predictive-maintenance`, count: "predictive" },
  { type: "preventive", href: `${base}/soon/preventive-maintenance`, count: "preventive" },
];

/** The technician's open tickets, read once per request. */
const techCounts = cache(async (): Promise<OpenCounts | null> => {
  await connection();
  try {
    const user = await currentUser();
    return user ? await openCounts(user) : null;
  } catch {
    return null;
  }
});

const workTabs = (counts: OpenCounts | null): TypeTab[] => WORK.map((w) => ({ type: w.type, href: w.href, badge: counts ? counts[w.count] : undefined }));

async function WorkHeaderWithCounts({ type }: { type: MaintTypeSlug }) {
  return <TypeHeader crumb="Your jobs" type={type} tabs={workTabs(await techCounts())} />;
}

/** The header of the Maintenance Technician's Repairs, TPM, Predictive and Preventive pages, with their open tickets. */
export function WorkHeader({ type }: { type: MaintTypeSlug }) {
  return (
    <Suspense fallback={<TypeHeader crumb="Your jobs" type={type} tabs={workTabs(null)} />}>
      <WorkHeaderWithCounts type={type} />
    </Suspense>
  );
}
