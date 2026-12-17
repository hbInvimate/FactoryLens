// /maintenance/manager/preventive: the Maintenance Manager's Preventive maintenance page.
import { EngineerTypePage } from "@/components/maintenance/EngineerScreens";

export const metadata = { title: "FactoryLens AI: Preventive maintenance" };

export default function ManagerPreventive() {
  return <EngineerTypePage slug="preventive" who="maintenance_manager" />;
}
