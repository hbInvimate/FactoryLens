// /maintenance/past: the Maintenance Technician's finished repairs, newest first.
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Gate } from "@/components/auth/Gate";
import { Card, Table, Td, Th } from "@/components/ds";
import { MaintPage } from "@/components/maintenance/MaintShell";
import { StartRepair } from "@/components/maintenance/StartRepair";
import { currentUser } from "@/lib/auth/server";
import { fmtDayTime, fmtHm, fmtMin } from "@/lib/maintenance/model";
import { pastRepairs } from "@/lib/maintenance/server";
import { NotConfigured } from "@/lib/server/repo";

export const metadata = { title: "FactoryLens AI: Past repairs" };

async function Body() {
  await connection();
  const user = await currentUser();
  if (!user) return null;
  let rows: Awaited<ReturnType<typeof pastRepairs>>;
  try {
    rows = await pastRepairs(user);
  } catch (e) {
    if (e instanceof NotConfigured) return <Card className="px-6 py-5 text-[17px]">{e.message}</Card>;
    throw e;
  }
  if (!rows.length) return <Card className="px-6 py-5 text-[17px] text-muted">No finished repairs yet.</Card>;
  return (
    <Card className="px-5 py-4">
      <Table testId="past-repairs">
        <thead>
          <tr>
            <Th>Finished</Th>
            <Th>Work order</Th>
            <Th>Asset · fault</Th>
            <Th>Cause</Th>
            <Th>Result</Th>
            <Th className="text-right">Repair time</Th>
            <Th className="text-right">Line down</Th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} data-repair={r.id}>
              <Td className="font-semibold whitespace-nowrap">{fmtDayTime(r.endedAt)}</Td>
              <Td>
                {r.linked ? (
                  <Link href={`/maintenance/repair/${r.id}`} className="font-semibold text-primary-ink underline">
                    {r.workOrder}
                  </Link>
                ) : (
                  r.workOrder
                )}
              </Td>
              <Td>
                {r.asset} · {r.fault}
              </Td>
              <Td>{r.cause}</Td>
              <Td className="font-semibold text-primary-ink">{r.visits === 1 ? "First fix" : `${r.visits} visits`}</Td>
              <Td className="text-right tabular-nums">{r.repairSeconds === null ? "—" : fmtMin(r.repairSeconds)}</Td>
              <Td className="text-right tabular-nums">{r.lineDownSeconds === null ? "—" : fmtHm(r.lineDownSeconds)}</Td>
            </tr>
          ))}
        </tbody>
      </Table>
    </Card>
  );
}

export default function PastRepairs() {
  return (
    <Gate area="maint" next="/maintenance/past">
      <MaintPage area="maint" current={{ costCenter: "breakdown", page: "past" }} title="Past repairs" sub="Your finished repairs, newest first." extra={<StartRepair variant="sidebar" />}>
        <Suspense fallback={<p className="text-[17px] text-muted">Loading…</p>}>
          <Body />
        </Suspense>
      </MaintPage>
    </Gate>
  );
}
