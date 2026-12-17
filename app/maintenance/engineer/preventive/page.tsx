// /maintenance/engineer/preventive: moved. Preventive maintenance is now a card on the Maintenance Engineer's Dashboard.
import { permanentRedirect } from "next/navigation";

export default function EngineerPreventive() {
  permanentRedirect("/maintenance/engineer?type=preventive");
}
