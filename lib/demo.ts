// The "Show demo data" switch in the user box: saved per person (users.show_demo), OFF by default. OFF, the
// maintenance lists, badges and counts leave out rows marked demo (is_sample); machines and checklists always show.
import "server-only";
import { eq, type Column, type SQL } from "drizzle-orm";
import { cache } from "react";
import * as t from "@/db/schema";
import { authConn } from "@/lib/auth/server";

/** Once per request: is this person's switch ON? */
export const showDemo = cache(async (userId: string): Promise<boolean> => {
  const { db } = await authConn();
  const [r] = await db.select({ on: t.users.showDemo }).from(t.users).where(eq(t.users.id, userId));
  return r?.on === true;
});

export async function setShowDemo(userId: string, on: boolean): Promise<void> {
  const { db } = await authConn();
  await db.update(t.users).set({ showDemo: on, updatedAt: new Date() }).where(eq(t.users.id, userId));
}

/** A where-condition for an is_sample column: nothing when demo rows show, otherwise only real rows. */
export function realOnly(isSample: Column, show: boolean): SQL | undefined {
  return show ? undefined : eq(isSample, false);
}
