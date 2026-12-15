// /maintenance/technician/soon/[slug]: a Maintenance Technician's sidebar item that is not built yet.
import { SoonRoute } from "@/components/maintenance/SoonRoute";

export const metadata = { title: "FactoryLens AI: Coming soon" };

export default function TechSoon(props: PageProps<"/maintenance/technician/soon/[slug]">) {
  return <SoonRoute area="maint" params={props.params} />;
}
