// /maintenance/supervisor/update-sop: the Maintenance Supervisor's Update SOP, one maintenance type at a time (?type=).
import { InsightPage } from "@/components/maintenance/InsightScreens";

export const metadata = { title: "FactoryLens AI: Maintenance Supervisor Update SOP" };

export default function UpdateSop({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <InsightPage area="maint_supervisor" page="update-sop" searchParams={searchParams} />;
}
