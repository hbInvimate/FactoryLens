// The Maintenance Engineer's screens, in the Quality dashboard's style: the sidebar shell, white cards and KPI tiles.
// Screens only: every tile shows "—" until jobs are logged.
import { ROLE_LABEL } from "@/lib/auth/roles";
import Link from "next/link";
import type { ReactNode } from "react";
import { Gate } from "@/components/auth/Gate";
import { Card, Page } from "@/components/dashboard/light";
import { StateBanner } from "@/components/ds";
import { DashboardShell } from "@/components/ds/DashboardShell";
import { ENGINEER_BASE, maintType, typeHref, MAINT_TYPES, type MaintTypeSlug } from "@/lib/maintenance/engineer";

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

function Shell({ next, title, sub, children }: { next: string; title: string; sub: string; children: ReactNode }) {
  return (
    <Gate area="maint_engineer" next={next}>
      <DashboardShell nav="maint_engineer" area="maint_engineer">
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

/** /maintenance/engineer: one card per maintenance type, six tiles each. */
export function EngineerOverview() {
  return (
    <Shell next={ENGINEER_BASE} title="Overview" sub="Breakdown repair, TPM, predictive and preventive maintenance">
      <StateBanner tone="amber" testId="empty-note">
        {EMPTY_NOTE}
      </StateBanner>
      <div className="grid gap-5 2xl:grid-cols-2">
        {MAINT_TYPES.map((t) => (
          <Card key={t.slug} className="flex min-w-0 flex-col gap-4 bg-surface-2 px-5 py-5" testId={`card-${t.slug}`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-[20px] font-semibold">{t.title}</h2>
              <Link href={typeHref(t.slug)} className="text-[15px] font-semibold text-primary-ink hover:underline">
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

/** /maintenance/engineer/<type>: the type's six tiles and its jobs (none yet). */
export function EngineerTypePage({ slug }: { slug: MaintTypeSlug }) {
  const t = maintType(slug);
  return (
    <Shell next={typeHref(slug)} title={t.title} sub={ROLE_LABEL.maintenance_engineer}>
      <Tiles labels={t.tiles} slug={slug} />
      <h2 className="pt-2 text-[20px] font-semibold">Jobs</h2>
      <Card className="px-5 py-8 text-center" testId="no-jobs">
        <p className="text-[18px] font-semibold">No jobs yet</p>
        <p className="text-[15px] text-muted">Jobs show here once they are logged.</p>
      </Card>
    </Shell>
  );
}
