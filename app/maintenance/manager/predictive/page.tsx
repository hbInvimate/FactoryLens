// /maintenance/manager/predictive: the Maintenance Manager's Predictive maintenance page.
import { EngineerTypePage } from "@/components/maintenance/EngineerScreens";

export const metadata = { title: "FactoryLens AI: Predictive maintenance" };

export default function ManagerPredictive() {
  return <EngineerTypePage slug="predictive" who="maintenance_manager" />;
}
