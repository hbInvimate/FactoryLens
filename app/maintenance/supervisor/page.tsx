// /maintenance/supervisor: the Maintenance Supervisor's home. Filled in stage 3.
import { Gate } from "@/components/auth/Gate";
import { Card } from "@/components/ds";
import { MaintPage } from "@/components/maintenance/MaintShell";

export const metadata = { title: "FactoryLens AI: Maintenance Supervisor" };

export default function MaintenanceSupervisorHome() {
  return (
    <Gate area="maint_supervisor" next="/maintenance/supervisor">
      <MaintPage area="maint_supervisor" current={{ costCenter: "breakdown", page: "home" }} title="Home" sub="Breakdowns on the floor right now, and the last 7 days. Read-only.">
        <Card className="px-7 py-7" testId="maint-supervisor-home">
          <p className="text-[17px] text-ink-2">Breakdowns will show here.</p>
        </Card>
      </MaintPage>
    </Gate>
  );
}
