// /maintenance/manager: the Maintenance Manager's Overview. Only a Maintenance Manager may open it.
import { EngineerOverview } from "@/components/maintenance/EngineerScreens";

export const metadata = { title: "FactoryLens AI: Maintenance Manager overview" };

export default function MaintenanceManagerOverview() {
  return <EngineerOverview who="maintenance_manager" />;
}
