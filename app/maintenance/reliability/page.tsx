// /maintenance/reliability: the Reliability Engineer's home. A placeholder for now.
import { ROLE_HOME } from "@/lib/auth/roles";
import { Gate } from "@/components/auth/Gate";
import { Card, Chip } from "@/components/ds";
import { MaintPage } from "@/components/maintenance/MaintShell";

export const metadata = { title: "FactoryLens AI: Reliability Engineer" };

export default function ReliabilityHome() {
  return (
    <Gate area="reliability" next={ROLE_HOME.reliability_engineer}>
      <MaintPage area="reliability" current={{ costCenter: "breakdown", page: "home" }} title="Home" sub="Repair guides, PM plans and maintenance cost.">
        <Card className="flex max-w-[720px] flex-col items-start gap-4 px-7 py-7" testId="reliability-placeholder">
          <Chip tone="gray" size="sm">
            Coming soon
          </Chip>
          <h2 className="text-[24px] font-bold">The Reliability Engineer&apos;s pages are coming soon</h2>
          <p className="text-[17px] text-ink-2">
            Here you will update repair guides from the best repairs, plan PMs and see what downtime and maintenance cost each asset.
          </p>
        </Card>
      </MaintPage>
    </Gate>
  );
}
