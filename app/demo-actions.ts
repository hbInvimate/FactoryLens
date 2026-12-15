"use server";
// The "Show demo data" switch and "Reset demo" in the user box. Both refresh the page and the side panel badges.
import { refresh } from "next/cache";
import { currentUser } from "@/lib/auth/server";
import { setShowDemo, showDemo } from "@/lib/demo";
import { resetDemo as reset } from "@/lib/maintenance/demo";
import { ActionError } from "@/lib/maintenance/server";

export async function toggleDemo(on: boolean): Promise<{ error?: string }> {
  const user = await currentUser();
  if (!user) return { error: "You are signed out. Sign in again." };
  await setShowDemo(user.id, on === true);
  refresh();
  return {};
}

export async function resetDemo(): Promise<{ error?: string }> {
  const user = await currentUser();
  if (!user) return { error: "You are signed out. Sign in again." };
  // Only with the switch ON, where the button is.
  if (!(await showDemo(user.id))) return { error: "Turn on Show demo data first." };
  try {
    await reset();
  } catch (e) {
    if (e instanceof ActionError) return { error: e.message };
    throw e;
  }
  refresh();
  return {};
}
