// /maintenance/technician/repair/[id]: one repair. While it runs, the repair screen; once closed, Repair complete.
// A Maintenance Technician opens only their own repairs (an admin any); anyone else's looks like no repair.
import { ROLE_HOME } from "@/lib/auth/roles";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { Gate } from "@/components/auth/Gate";
import { RepairApp } from "@/components/maintenance/RepairApp";
import { PageCenter } from "@/components/ui";
import { currentUser } from "@/lib/auth/server";
import { canOpenRepair, loadRepair, maintDb } from "@/lib/maintenance/server";
import { NotConfigured } from "@/lib/server/repo";

export const metadata = { title: "FactoryLens AI: Breakdown repair" };

async function Body({ id }: { id: string }) {
  await connection();
  const user = await currentUser();
  if (!user) return null;
  let found;
  try {
    found = /^[A-Za-z0-9_-]{1,64}$/.test(id) ? await loadRepair(await maintDb(), id) : null;
  } catch (e) {
    if (e instanceof NotConfigured) return <PageCenter title="Repairs are not set up" body={e.message} />;
    throw e;
  }
  if (!found || !canOpenRepair(user, found.userId)) notFound();
  return <RepairApp initial={found.view} />;
}

async function Repair({ params }: { params: PageProps<"/maintenance/technician/repair/[id]">["params"] }) {
  const { id } = await params;
  return (
    <Gate area="maint" next={`${ROLE_HOME.maintenance_technician}/repair/${id}`}>
      <Body id={id} />
    </Gate>
  );
}

export default function RepairPage(props: PageProps<"/maintenance/technician/repair/[id]">) {
  return (
    <Suspense fallback={<PageCenter title="Loading the repair…" />}>
      <Repair params={props.params} />
    </Suspense>
  );
}
