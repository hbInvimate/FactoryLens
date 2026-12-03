// The body of the three /…/soon/[slug] routes: the Gate for the role, then the Coming soon page.
import { notFound } from "next/navigation";
import { Gate } from "@/components/auth/Gate";
import { MAINT_BASE, isSoonSlug, type MaintArea } from "@/lib/maintenance/nav";
import { ComingSoonPage } from "./ComingSoon";

async function Body({ area, params }: { area: MaintArea; params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!isSoonSlug(slug)) notFound();
  return <ComingSoonPage area={area} slug={slug} />;
}

export function SoonRoute({ area, params }: { area: MaintArea; params: Promise<{ slug: string }> }) {
  return (
    <Gate area={area} next={MAINT_BASE[area]}>
      <Body area={area} params={params} />
    </Gate>
  );
}
