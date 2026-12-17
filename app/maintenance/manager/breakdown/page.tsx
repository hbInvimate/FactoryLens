// /maintenance/manager/breakdown: the Maintenance Manager's Breakdown repair page.
import { EngineerTypePage } from "@/components/maintenance/EngineerScreens";

export const metadata = { title: "FactoryLens AI: Breakdown repair" };

export default function ManagerBreakdown() {
  return <EngineerTypePage slug="breakdown" who="maintenance_manager" />;
}
