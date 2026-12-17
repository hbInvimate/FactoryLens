// /maintenance/supervisor/dashboard: the Maintenance Supervisor's Dashboard, one maintenance type at a time (?type=).
import { InsightPage } from "@/components/maintenance/InsightScreens";

export const metadata = { title: "FactoryLens AI: Maintenance Supervisor Dashboard" };

export default function Dashboard({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <InsightPage area="maint_supervisor" page="dashboard" searchParams={searchParams} />;
}
