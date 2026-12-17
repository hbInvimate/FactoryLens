// /quality/engineer/sop: SOP history. The body is in components/quality-engineer/SopHistoryScreen.tsx, which the Maintenance pages show too.
import { Suspense } from "react";
import { Gate } from "@/components/auth/Gate";
import { Page, Skeleton } from "@/components/dashboard/light";
import { SopHistoryBody } from "@/components/quality-engineer/SopHistoryScreen";

export const metadata = { title: "FactoryLens AI: SOP history" };

export default function SopPage(props: PageProps<"/quality/engineer/sop">) {
  return (
    <Gate area="dashboard" next="/quality/engineer/sop">
      <Page>
        <main className="page-main flex min-h-dvh flex-col gap-4">
          <Suspense fallback={<Skeleton />}>
            <SopHistoryBody searchParams={props.searchParams} />
          </Suspense>
        </main>
      </Page>
    </Gate>
  );
}
