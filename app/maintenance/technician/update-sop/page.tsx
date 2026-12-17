// /maintenance/technician/update-sop: the Maintenance Technician's Update SOP, one maintenance type at a time (?type=).
import { InsightPage } from "@/components/maintenance/InsightScreens";

export const metadata = { title: "FactoryLens AI: Maintenance Technician Update SOP" };

export default function UpdateSop({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <InsightPage area="maint" page="update-sop" searchParams={searchParams} />;
}
