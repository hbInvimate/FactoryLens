// /maintenance/tpm/[id]: one TPM ticket. The steps screen (screens 03 to 16) is not built yet.
import { Gate } from "@/components/auth/Gate";
import { ButtonLink, Card, Chip } from "@/components/ds";
import { MaintPage } from "@/components/maintenance/MaintShell";

export const metadata = { title: "FactoryLens AI: TPM ticket" };

export default function TpmTicket() {
  return (
    <Gate area="maint" next="/maintenance/tpm">
      <MaintPage area="maint" current={{ costCenter: "tpm" }} title="TPM ticket" sub="Total productive maintenance">
        <Card className="flex max-w-[720px] flex-col items-start gap-4 px-7 py-7" testId="coming-soon">
          <Chip tone="gray" size="sm">
            Coming soon
          </Chip>
          <h2 className="text-[24px] font-bold">The TPM steps are coming soon</h2>
          <p className="text-[17px] text-ink-2">Prepare, lock-out, clean and inspect, checks, lubricate, restart and tags, guided step by step.</p>
          <ButtonLink variant="primary" href="/maintenance/tpm">
            Back to TPM
          </ButtonLink>
        </Card>
      </MaintPage>
    </Gate>
  );
}
