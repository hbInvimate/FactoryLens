// /maintenance/engineer/update-sop: the Maintenance Engineer's Update SOP, one maintenance type at a time (?type=).
import { InsightPage } from "@/components/maintenance/InsightScreens";

export const metadata = { title: "FactoryLens AI: Maintenance Engineer Update SOP" };

export default function UpdateSop({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <InsightPage area="maint_engineer" page="update-sop" searchParams={searchParams} />;
}
