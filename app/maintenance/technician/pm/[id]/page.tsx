// /maintenance/technician/pm/[id]: one PM ticket. The step-by-step screen (docs/maintenance/pm 02 and 03) comes next;
// for now this says which ticket it is and goes back to the list.
import { connection } from "next/server";
import { Suspense } from "react";
import { eq } from "drizzle-orm";
import * as t from "@/db/schema";
import { Gate } from "@/components/auth/Gate";
import { ButtonLink, Card, Chip } from "@/components/ds";
import { MaintShell } from "@/components/maintenance/MaintShell";
import { ROLE_HOME } from "@/lib/auth/roles";
import { currentUser } from "@/lib/auth/server";
import { maintDb } from "@/lib/maintenance/server";
import { NotConfigured } from "@/lib/server/repo";

export const metadata = { title: "FactoryLens AI: PM ticket" };

const PM_BASE = `${ROLE_HOME.maintenance_technician}/pm`;

async function Body({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const [user, { id }] = await Promise.all([currentUser(), params]);
  if (!user) return null;
  let r: typeof t.mntPmTickets.$inferSelect | undefined;
  try {
    [r] = await (await maintDb()).select().from(t.mntPmTickets).where(eq(t.mntPmTickets.id, id));
  } catch (e) {
    if (e instanceof NotConfigured) return <Card className="px-6 py-5 text-[17px]">{e.message}</Card>;
    throw e;
  }
  const mine = r && (r.userId === user.id || user.role === "admin");
  return (
    <Card className="flex max-w-[720px] flex-col items-start gap-4 px-7 py-7" testId={mine ? "pm-ticket" : "not-found"}>
      {mine ? (
        <>
          <Chip tone="gray" size="sm">
            {r!.ticketNo}
          </Chip>
          <h1 className="text-[24px] font-bold">{r!.pmTypeLabel}</h1>
          <p className="text-[17px] text-ink-2">The step-by-step PM ticket screen is coming next.</p>
        </>
      ) : (
        <>
          <h1 className="text-[24px] font-bold">This PM ticket could not be found</h1>
          <p className="text-[16px] text-ink-2">It may belong to another technician, or the link is wrong.</p>
        </>
      )}
      <ButtonLink variant="primary" href={PM_BASE}>
        Back to Preventive maintenance
      </ButtonLink>
    </Card>
  );
}

export default function PmTicketPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Gate area="maint" next={PM_BASE}>
      <MaintShell area="maint" current={{ costCenter: "preventive-maintenance" }}>
        <main className="page-main flex flex-col gap-5">
          <Suspense fallback={<p className="text-[17px] text-muted">Loading…</p>}>
            <Body params={params} />
          </Suspense>
        </main>
      </MaintShell>
    </Gate>
  );
}
