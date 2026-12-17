// The one "Coming soon" page for every Maintenance item that is not built yet.
import { ButtonLink, Card, Chip } from "@/components/ds";
import { MAINT_BASE, SOON, soonCurrent, type MaintArea, type SoonSlug } from "@/lib/maintenance/nav";
import { MaintPage } from "./MaintShell";
import { WorkHeader } from "./TypeHeader";

/** The Maintenance Technician's Predictive and Preventive pages are tabs of their work pages. */
const WORK_TYPE = { "predictive-maintenance": "predictive", "preventive-maintenance": "preventive" } as const;

export function ComingSoonPage({ area, slug }: { area: MaintArea; slug: SoonSlug }) {
  const s = SOON[slug];
  return (
    <MaintPage
      area={area}
      current={soonCurrent(slug)}
      title={s.title}
      sub="FactoryLens Maintenance"
      header={area === "maint" && Object.hasOwn(WORK_TYPE, slug) ? <WorkHeader type={WORK_TYPE[slug as keyof typeof WORK_TYPE]} /> : undefined}
    >
      <Card className="flex max-w-[720px] flex-col items-start gap-4 px-7 py-7" testId="coming-soon">
        <Chip tone="gray" size="sm">
          Coming soon
        </Chip>
        <h2 className="text-[24px] font-bold">{s.title} is coming soon</h2>
        <p className="text-[17px] text-ink-2">{s.line}</p>
        <p className="text-[16px] text-muted">For now, Breakdown repair is the part of FactoryLens Maintenance you can use.</p>
        <ButtonLink variant="primary" href={MAINT_BASE[area]}>
          Go to Breakdown repair
        </ButtonLink>
      </Card>
    </MaintPage>
  );
}
