// /quality/engineer: the Quality Engineer's Dashboard. The body is in components/quality-engineer/DashboardScreen.tsx, which the Maintenance pages show too.
import { Suspense } from "react";
import { Gate } from "@/components/auth/Gate";
import { Page, Skeleton } from "@/components/dashboard/light";
import { DashboardBody } from "@/components/quality-engineer/DashboardScreen";

export const metadata = { title: "FactoryLens AI: dashboard" };

export default function DashboardPage(props: PageProps<"/quality/engineer">) {
  return (
    <Gate area="dashboard" next="/quality/engineer">
      <Page>
        <main className="page-main flex min-h-dvh flex-col gap-4">
          <Suspense fallback={<Skeleton />}>
            <DashboardBody searchParams={props.searchParams} />
          </Suspense>
        </main>
      </Page>
    </Gate>
  );
}
