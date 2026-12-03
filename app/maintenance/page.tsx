// /maintenance: the Maintenance Technician's home (Repairs). Filled in stage 2.
import { Gate } from "@/components/auth/Gate";
import { Card } from "@/components/ds";
import { MaintPage } from "@/components/maintenance/MaintShell";

export const metadata = { title: "FactoryLens AI: Maintenance" };

export default function MaintenanceHome() {
  return (
    <Gate area="maint" next="/maintenance">
      <MaintPage area="maint" current={{ costCenter: "breakdown", page: "repairs" }} title="Good morning" sub="Maintenance Technician · Press shop · Shift A">
        <Card className="px-7 py-7" testId="maint-home">
          <p className="text-[17px] text-ink-2">Repairs will show here.</p>
        </Card>
      </MaintPage>
    </Gate>
  );
}
