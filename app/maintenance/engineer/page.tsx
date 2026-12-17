// /maintenance/engineer: the Maintenance Engineer's home, the Dashboard: one card per maintenance type, Breakdown repair first.
import { InsightPage } from "@/components/maintenance/InsightScreens";

export const metadata = { title: "FactoryLens AI: Maintenance Engineer Dashboard" };

export default function Dashboard({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <InsightPage area="maint_engineer" page="dashboard" searchParams={searchParams} />;
}
