// /maintenance/supervisor/measurements: the Maintenance Supervisor's Measurements, one maintenance type at a time (?type=).
import { InsightPage } from "@/components/maintenance/InsightScreens";

export const metadata = { title: "FactoryLens AI: Maintenance Supervisor Measurements" };

export default function Measurements({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <InsightPage area="maint_supervisor" page="measurements" searchParams={searchParams} />;
}
