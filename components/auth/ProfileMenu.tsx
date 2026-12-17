// The profile menu at the top right of every Maintenance Technician page: the avatar (initials) opens the signed-in
// person's name and role, the "Show demo data" switch (with Reset demo while it is ON) and Sign out. Reads the session,
// so it sits behind its own Suspense; the switch is read at request time, as in the old user box (SignedInUser).
import { connection } from "next/server";
import { Suspense } from "react";
import { ROLE_LABEL } from "@/lib/auth/roles";
import { currentUser } from "@/lib/auth/server";
import { showDemo } from "@/lib/demo";
import { ProfileMenuButton } from "./ProfileMenuButton";

async function Menu() {
  await connection();
  const user = await currentUser().catch(() => null);
  if (!user) return null;
  const on = await showDemo(user.id).catch(() => false);
  return <ProfileMenuButton name={user.name} role={ROLE_LABEL[user.role]} demo={on} />;
}

export function ProfileMenu() {
  return (
    <Suspense fallback={<span aria-hidden className="size-10 rounded-full bg-surface-2" />}>
      <Menu />
    </Suspense>
  );
}
