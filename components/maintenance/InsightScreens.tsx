// Dashboard, Update SOP, SOP history and Measurements: the same four pages for every Maintenance role, each for one
// maintenance type at a time (?type=, Breakdown repair when there is none). The Dashboard picks the type with cards
// on top, the other three with a pill switch in a header that stays at the top while the page scrolls.
// Under the cards and tabs, first the picked type itself (its name, what it covers, on the Dashboard its six numbers),
// then the Quality Engineer's screens (components/quality-engineer), the same for every type until
// maintenance has data of its own. Their filters, sorting and paging stay on the Maintenance page and keep the type;
// links to one check or one SOP revision open the Quality Engineer's pages.
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { Gate } from "@/components/auth/Gate";
import { Page, Skeleton } from "@/components/dashboard/light";
import { cx } from "@/components/ds";
import { DashboardBody } from "@/components/quality-engineer/DashboardScreen";
import { MeasurementsBody } from "@/components/quality-engineer/MeasurementsScreen";
import { SopHistoryBody } from "@/components/quality-engineer/SopHistoryScreen";
import { UpdateSopBody } from "@/components/quality-engineer/UpdateSopScreen";
import type { EngineerPaths } from "@/lib/dashboard/params";
import { MAINT_TYPES, maintType, type MaintTypeSlug } from "@/lib/maintenance/engineer";
import { DEFAULT_TYPE, INSIGHT_PAGES, MAINT_BASE, insightHref, isMaintType, typeCurrent, type InsightKey, type MaintArea } from "@/lib/maintenance/nav";
import { MaintShell } from "./MaintShell";
import { TypeHeader } from "./TypeHeader";

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/** The four screens' addresses on this role's Maintenance pages, for this type. */
const pathsFor = (area: MaintArea, type: MaintTypeSlug): EngineerPaths => ({
  dashboard: insightHref(area, "dashboard", type),
  updateSop: insightHref(area, "update-sop", type),
  sop: insightHref(area, "sop", type),
  measurements: insightHref(area, "measurements", type),
});

/** The four types as cards: the picked one is green. */
function TypeCards({ area, type }: { area: MaintArea; type: MaintTypeSlug }) {
  return (
    <nav aria-label="Pick a type" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" data-testid="type-cards">
      {MAINT_TYPES.map((t) => {
        const on = t.slug === type;
        return (
          <Link
            key={t.slug}
            href={insightHref(area, "dashboard", t.slug)}
            aria-current={on ? "page" : undefined}
            data-testid={`type-card-${t.slug}`}
            className={cx(
              "flex min-h-[96px] flex-col justify-between gap-2 rounded-card border-2 px-5 py-4 shadow-card transition",
              on ? "border-primary bg-primary-soft text-primary-ink" : "border-line bg-surface text-ink hover:border-primary-line",
            )}
          >
            <span className="text-[18px] leading-snug font-semibold">{t.title}</span>
            <span className={cx("text-[14px]", on ? "text-primary-ink" : "text-muted")}>{on ? "Showing below" : "Show"}</span>
          </Link>
        );
      })}
    </nav>
  );
}

/** The Maintenance Technician's work page for each type (the sidebar's cost centers). */
const TECH_WORK: Record<MaintTypeSlug, { href: string; label: string }> = {
  breakdown: { href: MAINT_BASE.maint, label: "Open your repairs" },
  tpm: { href: `${MAINT_BASE.maint}/tpm`, label: "Open your TPM tickets" },
  predictive: { href: `${MAINT_BASE.maint}/soon/predictive-maintenance`, label: "Open predictive maintenance" },
  preventive: { href: `${MAINT_BASE.maint}/soon/preventive-maintenance`, label: "Open preventive maintenance" },
};

/**
 * What the picked card or tab is about: the type's name and what it covers; on the Dashboard its six numbers too
 * ("—" until jobs are logged). The Maintenance Technician gets a link to their work for that type.
 */
function TypeSection({ area, page, type }: { area: MaintArea; page: InsightKey; type: MaintTypeSlug }) {
  const t = maintType(type);
  const work = area === "maint" ? TECH_WORK[type] : null;
  return (
    <section className="flex flex-col gap-4 rounded-card border border-line bg-surface-2 px-5 py-5" data-testid={`type-section-${type}`} aria-labelledby={`type-title-${type}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col">
          <h2 id={`type-title-${type}`} className="text-[22px] leading-tight font-bold" data-testid="type-title">
            {t.title}
          </h2>
          <p className="text-[15px] text-muted">{t.line}</p>
        </div>
        {work && (
          <Link href={work.href} className="text-[15px] font-semibold whitespace-nowrap text-primary-ink hover:underline" data-testid="type-work-link">
            {work.label} →
          </Link>
        )}
      </div>
      {page === "dashboard" && (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" data-testid={`tiles-${type}`}>
          {t.tiles.map((l) => (
            <div key={l} className="flex min-w-0 flex-col gap-1 rounded-[16px] border border-line bg-surface px-4 py-3 shadow-card" data-testid="tile">
              <span className="text-[14px] text-muted">{l}</span>
              <b className="text-[28px] leading-tight tabular-nums">—</b>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

/** The Quality Engineer's screen for this page, with its links kept on this role's pages. */
function Content({ area, page, type, searchParams }: { area: MaintArea; page: InsightKey; type: MaintTypeSlug; searchParams: SearchParams }) {
  const paths = pathsFor(area, type);
  switch (page) {
    case "dashboard":
      return <DashboardBody searchParams={searchParams} paths={paths} />;
    case "update-sop":
      return <UpdateSopBody searchParams={searchParams} paths={paths} />;
    case "sop":
      return <SopHistoryBody searchParams={searchParams} paths={paths} />;
    case "measurements":
      return <MeasurementsBody searchParams={searchParams} paths={paths} />;
  }
}

function Screen({ area, page, type, children }: { area: MaintArea; page: InsightKey; type: MaintTypeSlug; children: ReactNode }) {
  const title = INSIGHT_PAGES.find((p) => p.key === page)!.label;
  return (
    <MaintShell area={area} current={typeCurrent(type, page)}>
      {page !== "dashboard" && (
        <TypeHeader crumb={title} type={type} tabs={MAINT_TYPES.map((m) => ({ type: m.slug, href: insightHref(area, page, m.slug) }))} />
      )}
      <Page>
        <main className="page-main flex flex-col gap-4" data-testid={`insight-${page}`}>
          {page === "dashboard" && <TypeCards area={area} type={type} />}
          <TypeSection area={area} page={page} type={type} />
          {children}
        </main>
      </Page>
    </MaintShell>
  );
}

async function FromUrl({ area, page, searchParams }: { area: MaintArea; page: InsightKey; searchParams: SearchParams }) {
  const t = (await searchParams).type;
  const type = isMaintType(t) ? t : DEFAULT_TYPE;
  return (
    <Screen area={area} page={page} type={type}>
      <Suspense fallback={<Skeleton />}>
        <Content area={area} page={page} type={type} searchParams={searchParams} />
      </Suspense>
    </Screen>
  );
}

/** One insight page of a role. Until the URL is read the Breakdown repair screen shows, loading. */
export function InsightPage({ area, page, searchParams }: { area: MaintArea; page: InsightKey; searchParams: SearchParams }) {
  return (
    <Gate area={area} next={page === "dashboard" && area === "maint_engineer" ? MAINT_BASE[area] : `${MAINT_BASE[area]}/${page}`}>
      <Suspense
        fallback={
          <Screen area={area} page={page} type={DEFAULT_TYPE}>
            <Skeleton />
          </Screen>
        }
      >
        <FromUrl area={area} page={page} searchParams={searchParams} />
      </Suspense>
    </Gate>
  );
}
