// /quality/engineer/update-sop: Update SOP. The body is in components/quality-engineer/UpdateSopScreen.tsx, which the Maintenance pages show too.
import { Suspense } from "react";
import { Gate } from "@/components/auth/Gate";
import { Page, Skeleton } from "@/components/dashboard/light";
import { UpdateSopBody } from "@/components/quality-engineer/UpdateSopScreen";

export const metadata = { title: "FactoryLens AI: Update SOP" };

export default function UpdateSopPage(props: PageProps<"/quality/engineer/update-sop">) {
  return (
    <Gate area="dashboard" next="/quality/engineer/update-sop">
      <Page>
        <main className="page-main flex flex-col gap-4">
          <Suspense fallback={<Skeleton />}>
            <UpdateSopBody searchParams={props.searchParams} />
          </Suspense>
        </main>
      </Page>
    </Gate>
  );
}
