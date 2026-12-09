// Server-side page guard. Nothing inside renders (and no data is read) unless the signed-in person's
// role may use this area. Nobody signed in: off to the area's sign-in page.
import { redirect } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { ButtonLink, Card } from "@/components/ds";
import { signOut } from "@/app/auth-actions";
import { AREA_FOR, AREA_HOME, AREA_NEEDS as NEEDS, ROLE_LABEL, SIGN_IN_PATH, canUse, ownArea, type Area } from "@/lib/auth/roles";

const HOME_TEXT: Record<Area, string> = {
  check: "Go to the check app",
  dashboard: "Go to the dashboard",
  supervisor: "Go to the Supervisor pages",
  session: "Go to the check app",
  maint: "Go to Repairs",
  maint_supervisor: "Go to the Maintenance Supervisor pages",
  reliability: "Go to the Reliability Engineer pages",
};
import { AuthNotConfigured, currentUser } from "@/lib/auth/server";
import { NotConfigured } from "@/lib/server/repo";
import { Logo } from "../ui";

/** In the dashboard the sidebar already shows the app name, so only the check app shows the logo here. */
function Centered({ children, logo = true }: { children: ReactNode; logo?: boolean }) {
  return (
    <main className="flex min-h-dvh flex-1 flex-col items-center justify-center gap-6 bg-page px-6 py-10">
      {logo && <Logo />}
      <Card className="flex w-full max-w-[560px] flex-col gap-4 px-7 py-7">{children}</Card>
    </main>
  );
}

function GateLoading() {
  return (
    <div role="status" aria-label="Loading" className="flex min-h-dvh flex-1 items-center justify-center bg-page text-[18px] text-muted">
      Loading…
    </div>
  );
}

async function Check({ area, next, signedOutTo, children }: { area: Area; next: string; signedOutTo?: string; children: ReactNode }) {
  let user;
  try {
    user = await currentUser();
  } catch (e) {
    if (e instanceof AuthNotConfigured || e instanceof NotConfigured) {
      // Pages with a signed-out home (/ → /departments) send visitors there when sign-in isn't set up.
      if (signedOutTo) redirect(signedOutTo);
      return (
        <Centered logo={area === "check"}>
          <h1 className="text-[24px] font-bold">Sign-in is not set up</h1>
          <p className="text-[17px] text-ink-2">{e.message}</p>
        </Centered>
      );
    }
    throw e;
  }
  if (!user) redirect(signedOutTo ?? `${SIGN_IN_PATH[area]}?next=${encodeURIComponent(next)}`);
  if (!canUse(user.role, area)) {
    // Their own pages; an admin (who may use every area) gets the other of check and dashboard.
    const own = ownArea(user.role);
    const other: Area = own && own !== area ? own : area === "check" ? "dashboard" : "check";
    return (
      <Centered logo={area !== "dashboard"}>
        <h1 className="text-[26px] font-bold" data-testid="wrong-area">
          This page is for {AREA_FOR[area]}
        </h1>
        <p className="text-[17px] text-ink-2">
          You are signed in as {user.name}, {ROLE_LABEL[user.role]}. To open it, sign in with a {NEEDS[area]} account.
        </p>
        <div className="flex flex-wrap gap-3">
          <ButtonLink variant="primary" href={SIGN_IN_PATH[area]}>
            Sign in as a {NEEDS[area]}
          </ButtonLink>
          <ButtonLink href={AREA_HOME[other]}>{HOME_TEXT[other]}</ButtonLink>
        </div>
        {/* The dashboard's sidebar card has its own Sign out. */}
        {area !== "dashboard" && (
          <form action={signOut.bind(null, area)}>
            <button type="submit" className="tap text-[16px] font-semibold text-primary-ink hover:underline">
              Sign out
            </button>
          </form>
        )}
      </Centered>
    );
  }
  return children;
}

/**
 * Wrap a whole page. `next` is where to come back to after signing in.
 * `signedOutTo`: where nobody signed in goes instead of the area's sign-in page (/ sends them to /departments).
 */
export function Gate({ area, next, signedOutTo, children }: { area: Area; next: string; signedOutTo?: string; children: ReactNode }) {
  return (
    <Suspense fallback={<GateLoading />}>
      <Check area={area} next={next} signedOutTo={signedOutTo}>
        {children}
      </Check>
    </Suspense>
  );
}
