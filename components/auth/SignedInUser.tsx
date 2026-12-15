// The signed-in person, the "Show demo data" switch and a Sign out button. Reads the session, so it sits behind its
// own Suspense.
import { Suspense } from "react";
import { UserCard } from "@/components/ds";
import { signOut } from "@/app/auth-actions";
import { ROLE_LABEL, type Area } from "@/lib/auth/roles";
import { currentUser } from "@/lib/auth/server";
import { showDemo } from "@/lib/demo";
import { DemoSwitch } from "./DemoSwitch";
import { cx } from "../ui";

function SignOutButton({ className }: { className?: string }) {
  return (
    <form action={signOut}>
      <button
        type="submit"
        className={cx("tap inline-flex items-center rounded-[var(--fl-radius-md)] border border-line-strong bg-surface px-3 text-[15px] font-semibold text-ink hover:bg-surface-2", className)}
      >
        Sign out
      </button>
    </form>
  );
}

async function Card({ compact }: { compact?: boolean }) {
  const user = await currentUser().catch(() => null);
  if (!user) return null;
  if (compact) {
    return (
      <span className="flex items-center gap-3" data-testid="signed-in-user">
        <span className="flex flex-col text-right leading-tight">
          <span className="text-[16px] font-semibold text-ink">{user.name}</span>
          <span className="text-[13px] text-primary-ink">{ROLE_LABEL[user.role]}</span>
        </span>
        <SignOutButton />
      </span>
    );
  }
  const demo = await showDemo(user.id).catch(() => false);
  return (
    <div data-testid="signed-in-user">
      <UserCard
        name={user.name}
        role={ROLE_LABEL[user.role]}
        action={
          <div className="flex flex-col gap-3">
            <DemoSwitch initial={demo} />
            <SignOutButton className="w-full justify-center" />
          </div>
        }
      />
    </div>
  );
}

/** The sidebar card (dashboard) or a compact one for the check app's top bar. */
// `area` is kept for the callers; everyone signs out to the one sign-in page.
export function SignedInUser({ compact }: { area?: Area; compact?: boolean }) {
  return (
    <Suspense fallback={null}>
      <Card compact={compact} />
    </Suspense>
  );
}
