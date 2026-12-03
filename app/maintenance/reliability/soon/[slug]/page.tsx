// /maintenance/reliability/soon/[slug]: a Reliability Engineer's sidebar item that is not built yet.
import { SoonRoute } from "@/components/maintenance/SoonRoute";

export const metadata = { title: "FactoryLens AI: Coming soon" };

export default function ReliabilitySoon(props: PageProps<"/maintenance/reliability/soon/[slug]">) {
  return <SoonRoute area="reliability" params={props.params} />;
}
