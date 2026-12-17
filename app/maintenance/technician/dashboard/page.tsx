// /maintenance/technician/dashboard: the Maintenance Technician's Dashboard, one maintenance type at a time (?type=).
import { InsightPage } from "@/components/maintenance/InsightScreens";

export const metadata = { title: "FactoryLens AI: Maintenance Technician Dashboard" };

export default function Dashboard({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <InsightPage area="maint" page="dashboard" searchParams={searchParams} />;
}
