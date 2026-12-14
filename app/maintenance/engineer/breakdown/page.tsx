// /maintenance/engineer/breakdown: the Maintenance Engineer's Breakdown repair page.
import { EngineerTypePage } from "@/components/maintenance/EngineerScreens";

export const metadata = { title: "FactoryLens AI: Breakdown repair" };

export default function EngineerBreakdown() {
  return <EngineerTypePage slug="breakdown" />;
}
