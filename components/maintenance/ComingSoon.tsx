// The one "Coming soon" page for every Maintenance item that is not built yet.
import { ButtonLink, Card, Chip } from "@/components/ds";
import { MAINT_BASE, SOON, soonCurrent, type MaintArea, type SoonSlug } from "@/lib/maintenance/nav";
import { MaintPage } from "./MaintShell";

export function ComingSoonPage({ area, slug }: { area: MaintArea; slug: SoonSlug }) {
  const s = SOON[slug];
  return (
    <MaintPage area={area} current={soonCurrent(slug)} title={s.title} sub="FactoryLens Maintenance">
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
