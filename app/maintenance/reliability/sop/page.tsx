// /maintenance/reliability/sop: the Reliability Engineer's SOP history, one maintenance type at a time (?type=).
import { InsightPage } from "@/components/maintenance/InsightScreens";

export const metadata = { title: "FactoryLens AI: Reliability Engineer SOP history" };

export default function SopHistory({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <InsightPage area="reliability" page="sop" searchParams={searchParams} />;
}
