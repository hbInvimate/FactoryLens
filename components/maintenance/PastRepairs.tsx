// The Maintenance Technician's finished repairs, newest first: a section of their Repairs page.
import Link from "next/link";
import { Table, Td, Th } from "@/components/ds";
import { fmtDayTime, fmtHm, fmtMin } from "@/lib/maintenance/model";
import type { pastRepairs } from "@/lib/maintenance/server";

export type PastRepair = Awaited<ReturnType<typeof pastRepairs>>[number];

export function PastRepairs({ rows }: { rows: PastRepair[] }) {
  return (
    <section id="past" className="flex min-w-0 scroll-mt-20 flex-col gap-4 rounded-[22px] border border-line bg-surface px-6 py-5 shadow-card" data-testid="past">
      <h2 className="text-[22px] font-bold">Past repairs</h2>
      {rows.length === 0 ? (
        <p className="text-[15px] text-muted" data-testid="no-past">
          No finished repairs yet.
        </p>
      ) : (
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
                    <Link href={`/maintenance/technician/repair/${r.id}`} className="font-semibold text-primary-ink underline">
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
      )}
    </section>
  );
}
