// /maintenance/reliability/dashboard: the Reliability Engineer's Dashboard, one maintenance type at a time (?type=).
import { InsightPage } from "@/components/maintenance/InsightScreens";

export const metadata = { title: "FactoryLens AI: Reliability Engineer Dashboard" };

export default function Dashboard({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <InsightPage area="reliability" page="dashboard" searchParams={searchParams} />;
}
