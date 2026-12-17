// /quality/engineer/measurements: Measurements. The body is in components/quality-engineer/MeasurementsScreen.tsx, which the Maintenance pages show too.
import { Suspense } from "react";
import { Gate } from "@/components/auth/Gate";
import { Page, Skeleton } from "@/components/dashboard/light";
import { MeasurementsBody } from "@/components/quality-engineer/MeasurementsScreen";

export const metadata = { title: "FactoryLens AI: measurements" };

export default function MeasurementsPage(props: PageProps<"/quality/engineer/measurements">) {
  return (
    <Gate area="dashboard" next="/quality/engineer/measurements">
      <Page>
        <main className="page-main flex flex-col gap-4">
          <Suspense fallback={<Skeleton />}>
            <MeasurementsBody searchParams={props.searchParams} />
          </Suspense>
        </main>
      </Page>
    </Gate>
  );
}
