// /maintenance/technician/measurements: the Maintenance Technician's Measurements, one maintenance type at a time (?type=).
import { InsightPage } from "@/components/maintenance/InsightScreens";

export const metadata = { title: "FactoryLens AI: Maintenance Technician Measurements" };

export default function Measurements({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <InsightPage area="maint" page="measurements" searchParams={searchParams} />;
}
