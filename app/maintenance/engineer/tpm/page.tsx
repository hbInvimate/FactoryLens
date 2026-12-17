// /maintenance/engineer/tpm: moved. TPM is now a card on the Maintenance Engineer's Dashboard.
import { permanentRedirect } from "next/navigation";

export default function EngineerTpm() {
  permanentRedirect("/maintenance/engineer?type=tpm");
}
