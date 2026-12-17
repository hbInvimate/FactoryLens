// /maintenance/technician/pdm/[id]: one PdM ticket, step by step (docs/maintenance/pdm 02 and 03).
import { connection } from "next/server";
import { Suspense } from "react";
import { Gate } from "@/components/auth/Gate";
import { ButtonLink, Card } from "@/components/ds";
import { MaintShell } from "@/components/maintenance/MaintShell";
import { PdmTicketApp } from "@/components/maintenance/PdmTicketApp";
import { ROLE_HOME } from "@/lib/auth/roles";
import { currentUser } from "@/lib/auth/server";
import { canOpenPdm, loadPdmTicket } from "@/lib/maintenance/pdmTicket";
import { maintDb } from "@/lib/maintenance/server";
import { NotConfigured } from "@/lib/server/repo";

export const metadata = { title: "FactoryLens AI: PdM ticket" };

const PDM_BASE = `${ROLE_HOME.maintenance_technician}/pdm`;

function Missing() {
  return (
    <main className="page-main">
      <Card className="flex max-w-[640px] flex-col items-start gap-4 px-7 py-7" testId="not-found">
        <h1 className="text-[24px] font-bold">This PdM ticket could not be found</h1>
        <p className="text-[16px] text-ink-2">It may belong to another technician, or the link is wrong.</p>
        <ButtonLink variant="primary" href={PDM_BASE}>
          Back to Predictive maintenance
        </ButtonLink>
      </Card>
    </main>
  );
}

async function Body({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const [{ id }, user] = await Promise.all([params, currentUser()]);
  if (!user) return null;
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) return <Missing />;
  let found;
  try {
    found = await loadPdmTicket(await maintDb(), id);
  } catch (e) {
    if (e instanceof NotConfigured) return <Card className="m-8 px-6 py-5 text-[17px]">{e.message}</Card>;
    throw e;
  }
  if (!found || !canOpenPdm(user, found.userId) || found.view.steps.length === 0) return <Missing />;
  return <PdmTicketApp initial={found.view} />;
}

export default function PdmTicketPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Gate area="maint" next={PDM_BASE}>
      <MaintShell area="maint" current={{ costCenter: "predictive-maintenance" }}>
        <Suspense fallback={<p className="page-main text-[17px] text-muted">Loading…</p>}>
          <Body params={params} />
        </Suspense>
      </MaintShell>
    </Gate>
  );
}
