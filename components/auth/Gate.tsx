// Server-side page guard. Nothing inside renders (and no data is read) unless the signed-in person's
// role may use this area. Nobody signed in: off to the sign-in page.
import { redirect } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { ButtonLink, Card } from "@/components/ds";
import { signOut } from "@/app/auth-actions";
import { AREA_FOR, AREA_NEEDS as NEEDS, ROLE_HOME, ROLE_HOME_TEXT, ROLE_LABEL, SIGN_IN_PATH, canUse, type Area } from "@/lib/auth/roles";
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
      return (
        <Centered logo={area === "check"}>
          <h1 className="text-[24px] font-bold">Sign-in is not set up</h1>
          <p className="text-[17px] text-ink-2">{e.message}</p>
        </Centered>
      );
    }
    throw e;
  }
  if (!user) redirect(signedOutTo ?? `${SIGN_IN_PATH}?next=${encodeURIComponent(next)}`);
  if (!canUse(user.role, area)) {
    return (
      <Centered logo={area !== "dashboard"}>
        <h1 className="text-[26px] font-bold" data-testid="wrong-area">
          This page is for {AREA_FOR[area]}
        </h1>
        <p className="text-[17px] text-ink-2">
          You are signed in as {user.name}, {ROLE_LABEL[user.role]}. To open it, sign in with a {NEEDS[area]} account.
        </p>
        <div className="flex flex-wrap gap-3">
          <ButtonLink variant="primary" href={ROLE_HOME[user.role]} data-testid="own-home">
            {ROLE_HOME_TEXT[user.role]}
          </ButtonLink>
        </div>
        {/* The dashboard's sidebar card has its own Sign out. */}
        {area !== "dashboard" && (
          <form action={signOut}>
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
 * `signedOutTo`: where nobody signed in goes instead of /signin?next=… (/ sends them to plain /signin).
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
