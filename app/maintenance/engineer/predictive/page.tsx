// /maintenance/engineer/predictive: moved. Predictive maintenance is now a card on the Maintenance Engineer's Dashboard.
import { permanentRedirect } from "next/navigation";

export default function EngineerPredictive() {
  permanentRedirect("/maintenance/engineer?type=predictive");
}
