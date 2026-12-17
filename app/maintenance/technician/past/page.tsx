// /maintenance/technician/past: Past repairs are now a section of the Repairs page.
import { permanentRedirect } from "next/navigation";

export default function PastRepairs() {
  permanentRedirect("/maintenance/technician#past");
}
