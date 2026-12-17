// /maintenance/technician/sop: the Maintenance Technician's SOP history, one maintenance type at a time (?type=).
import { InsightPage } from "@/components/maintenance/InsightScreens";

export const metadata = { title: "FactoryLens AI: Maintenance Technician SOP history" };

export default function SopHistory({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <InsightPage area="maint" page="sop" searchParams={searchParams} />;
}
