// /maintenance/engineer/breakdown: moved. Breakdown repair is now a card on the Maintenance Engineer's Dashboard.
import { permanentRedirect } from "next/navigation";

export default function EngineerBreakdown() {
  permanentRedirect("/maintenance/engineer");
}
