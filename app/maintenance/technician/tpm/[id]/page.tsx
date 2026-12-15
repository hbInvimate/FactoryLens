// /maintenance/technician/tpm/[id]: one TPM ticket, step by step (screens 03-16 in docs/maintenance/tpm/screens).
import { connection } from "next/server";
import { Suspense } from "react";
import { Gate } from "@/components/auth/Gate";
import { ButtonLink, Card } from "@/components/ds";
import { MaintShell } from "@/components/maintenance/MaintShell";
import { TpmTicketApp } from "@/components/maintenance/TpmTicketApp";
import { currentUser } from "@/lib/auth/server";
import { maintDb } from "@/lib/maintenance/server";
import { dayWord } from "@/lib/maintenance/tpm";
import { canOpenTpm, loadTpmTicket } from "@/lib/maintenance/tpmTicket";
import { NotConfigured } from "@/lib/server/repo";

export const metadata = { title: "FactoryLens AI: TPM ticket" };

function Missing() {
  return (
    <main className="page-main">
      <Card className="flex max-w-[640px] flex-col items-start gap-4 px-7 py-7" testId="not-found">
        <h1 className="text-[24px] font-bold">This TPM ticket could not be found</h1>
        <p className="text-[16px] text-ink-2">It may belong to another technician, or the link is wrong.</p>
        <ButtonLink variant="primary" href="/maintenance/technician/tpm">
          Back to TPM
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
    found = await loadTpmTicket(await maintDb(), id);
  } catch (e) {
    if (e instanceof NotConfigured) return <Card className="m-8 px-6 py-5 text-[17px]">{e.message}</Card>;
    throw e;
  }
  if (!found || !canOpenTpm(user, found.userId)) return <Missing />;
  return <TpmTicketApp initial={found.view} when={dayWord(new Date(found.view.createdAt))} />;
}

export default function TpmTicket({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Gate area="maint" next="/maintenance/technician/tpm">
      <MaintShell area="maint" current={{ costCenter: "tpm" }}>
        <Suspense fallback={<p className="page-main text-[17px] text-muted">Loading…</p>}>
          <Body params={params} />
        </Suspense>
      </MaintShell>
    </Gate>
  );
}
