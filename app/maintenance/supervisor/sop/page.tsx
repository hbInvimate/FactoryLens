// /maintenance/supervisor/sop: the Maintenance Supervisor's SOP history, one maintenance type at a time (?type=).
import { InsightPage } from "@/components/maintenance/InsightScreens";

export const metadata = { title: "FactoryLens AI: Maintenance Supervisor SOP history" };

export default function SopHistory({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <InsightPage area="maint_supervisor" page="sop" searchParams={searchParams} />;
}
