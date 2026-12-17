"use server";
// Preventive maintenance actions on the Maintenance Technician's PM page.
import { refresh } from "next/cache";
import { canUse } from "@/lib/auth/roles";
import { currentUser } from "@/lib/auth/server";
import { askForSlot as ask } from "@/lib/maintenance/pm";
import { ActionError } from "@/lib/maintenance/server";

/** "Ask for a slot" on a past due ticket: alerts the supervisor once. */
export async function askForSlot(id: string): Promise<{ error?: string }> {
  const user = await currentUser();
  if (!user) return { error: "You are signed out. Sign in again." };
  if (!canUse(user.role, "maint")) return { error: "Not allowed for this role." };
  try {
    await ask(user, String(id));
  } catch (e) {
    if (e instanceof ActionError) return { error: e.message };
    throw e;
  }
  refresh();
  return {};
}
