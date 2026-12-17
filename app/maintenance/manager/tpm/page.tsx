// /maintenance/manager/tpm: the Maintenance Manager's Total productive maintenance (TPM) page.
import { EngineerTypePage } from "@/components/maintenance/EngineerScreens";

export const metadata = { title: "FactoryLens AI: Total productive maintenance (TPM)" };

export default function ManagerTpm() {
  return <EngineerTypePage slug="tpm" who="maintenance_manager" />;
}
