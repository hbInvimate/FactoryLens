// /maintenance/engineer/preventive: the Maintenance Engineer's Preventive maintenance page.
import { EngineerTypePage } from "@/components/maintenance/EngineerScreens";

export const metadata = { title: "FactoryLens AI: Preventive maintenance" };

export default function EngineerPreventive() {
  return <EngineerTypePage slug="preventive" />;
}
