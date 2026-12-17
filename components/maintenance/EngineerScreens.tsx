// The Maintenance Engineer's and the Maintenance Manager's screens (the same layout, each under its own home), in the Quality dashboard's style: the sidebar shell, white cards and KPI tiles.
// Screens only: every tile shows "—" until jobs are logged.
import { ROLE_LABEL } from "@/lib/auth/roles";
import Link from "next/link";
import type { ReactNode } from "react";
import { Gate } from "@/components/auth/Gate";
import { Card, Page } from "@/components/dashboard/light";
import { StateBanner } from "@/components/ds";
import { DashboardShell } from "@/components/ds/DashboardShell";
import { ENGINEER_BASE, MANAGER_BASE, maintType, typeHref, MAINT_TYPES, type MaintTypeSlug } from "@/lib/maintenance/engineer";

/** Whose screens: the area, side panel and home of each. */
const WHO = {
  maintenance_engineer: { area: "maint_engineer", base: ENGINEER_BASE },
  maintenance_manager: { area: "maint_manager", base: MANAGER_BASE },
} as const;
export type MaintScreensRole = keyof typeof WHO;

const DASH = "—";
const TILE = "flex min-w-0 flex-col gap-1 rounded-[20px] border border-line bg-surface px-5 py-4 shadow-card";

function Tiles({ labels, slug }: { labels: readonly string[]; slug: MaintTypeSlug }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" data-testid={`tiles-${slug}`}>
      {labels.map((l) => (
        <div key={l} className={TILE} data-testid="tile">
          <span className="text-[14px] text-muted">{l}</span>
          <b className="text-[34px] leading-tight tabular-nums" data-testid="tile-value">
            {DASH}
          </b>
        </div>
      ))}
    </div>
  );
}

function Shell({ who, next, title, sub, children }: { who: MaintScreensRole; next: string; title: string; sub: string; children: ReactNode }) {
  const { area } = WHO[who];
  return (
    <Gate area={area} next={next}>
      <DashboardShell nav={area} area={area}>
        <Page>
          <main className="page-main flex min-h-dvh flex-col gap-5">
            <div className="flex flex-col">
              <h1 className="text-[30px] leading-tight font-bold">{title}</h1>
              <p className="text-[15px] text-muted" data-testid="page-sub">
                {sub}
              </p>
            </div>
            {children}
          </main>
        </Page>
      </DashboardShell>
    </Gate>
  );
}

const EMPTY_NOTE = "Empty screen - numbers fill in once jobs are logged. No demo data.";

/** /maintenance/engineer and /maintenance/manager: one card per maintenance type, six tiles each. */
export function EngineerOverview({ who = "maintenance_engineer" }: { who?: MaintScreensRole }) {
  const { base } = WHO[who];
  return (
    <Shell who={who} next={base} title="Overview" sub="Breakdown repair, TPM, predictive and preventive maintenance">
      <StateBanner tone="amber" testId="empty-note">
        {EMPTY_NOTE}
      </StateBanner>
      <div className="grid gap-5 2xl:grid-cols-2">
        {MAINT_TYPES.map((t) => (
          <Card key={t.slug} className="flex min-w-0 flex-col gap-4 bg-surface-2 px-5 py-5" testId={`card-${t.slug}`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-[20px] font-semibold">{t.title}</h2>
              <Link href={typeHref(t.slug, base)} className="text-[15px] font-semibold text-primary-ink hover:underline">
                Open →
              </Link>
            </div>
            <Tiles labels={t.tiles} slug={t.slug} />
          </Card>
        ))}
      </div>
    </Shell>
  );
}

/** /maintenance/engineer/<type> and /maintenance/manager/<type>: the type's six tiles and its jobs (none yet). */
export function EngineerTypePage({ slug, who = "maintenance_engineer" }: { slug: MaintTypeSlug; who?: MaintScreensRole }) {
  const t = maintType(slug);
  return (
    <Shell who={who} next={typeHref(slug, WHO[who].base)} title={t.title} sub={ROLE_LABEL[who]}>
      <Tiles labels={t.tiles} slug={slug} />
      <h2 className="pt-2 text-[20px] font-semibold">Jobs</h2>
      <Card className="px-5 py-8 text-center" testId="no-jobs">
        <p className="text-[18px] font-semibold">No jobs yet</p>
        <p className="text-[15px] text-muted">Jobs show here once they are logged.</p>
      </Card>
    </Shell>
  );
}
