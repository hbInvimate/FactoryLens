// /maintenance/supervisor/soon/[slug]: a Maintenance Supervisor's page that is not built yet
// (cost centers, Team, Analytics, Tasks, live view and replay).
import { SoonRoute } from "@/components/maintenance/SoonRoute";

export const metadata = { title: "FactoryLens AI: Coming soon" };

export default function SupervisorSoon(props: PageProps<"/maintenance/supervisor/soon/[slug]">) {
  return <SoonRoute area="maint_supervisor" params={props.params} />;
}
