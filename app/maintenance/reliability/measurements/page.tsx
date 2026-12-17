// /maintenance/reliability/measurements: the Reliability Engineer's Measurements, one maintenance type at a time (?type=).
import { InsightPage } from "@/components/maintenance/InsightScreens";

export const metadata = { title: "FactoryLens AI: Reliability Engineer Measurements" };

export default function Measurements({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <InsightPage area="reliability" page="measurements" searchParams={searchParams} />;
}
