// /maintenance/engineer/measurements: the Maintenance Engineer's Measurements, one maintenance type at a time (?type=).
import { InsightPage } from "@/components/maintenance/InsightScreens";

export const metadata = { title: "FactoryLens AI: Maintenance Engineer Measurements" };

export default function Measurements({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <InsightPage area="maint_engineer" page="measurements" searchParams={searchParams} />;
}
