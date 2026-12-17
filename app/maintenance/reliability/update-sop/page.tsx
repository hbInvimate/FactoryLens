// /maintenance/reliability/update-sop: the Reliability Engineer's Update SOP, one maintenance type at a time (?type=).
import { InsightPage } from "@/components/maintenance/InsightScreens";

export const metadata = { title: "FactoryLens AI: Reliability Engineer Update SOP" };

export default function UpdateSop({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <InsightPage area="reliability" page="update-sop" searchParams={searchParams} />;
}
