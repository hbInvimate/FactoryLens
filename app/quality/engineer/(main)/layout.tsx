import type { ReactNode } from "react";
import { DashboardShell } from "@/components/ds/DashboardShell";

/** Every /quality/engineer page, its loading state and its error state sit in the sidebar shell. */
export default function DashboardLayout({ children }: { children: ReactNode }) {
  return <DashboardShell>{children}</DashboardShell>;
}
