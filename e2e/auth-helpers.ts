import type { Page } from "@playwright/test";
import { TEST_USERS } from "../lib/auth/testUsers";
import type { Role } from "../lib/auth/roles";

/** Saved cookie of the signed-in test admin (git-ignored). */
export const ADMIN_STATE = "e2e/.auth/admin.json";

export type Who = Role | "locked" | "quality_technician2" | "maintenance_technician2" | "maintenance_technician3";

const EMAIL: Record<Who, string> = {
  quality_technician: "technician@test.local",
  quality_technician2: "technician2@test.local",
  quality_supervisor: "supervisor@test.local",
  quality_engineer: "engineer@test.local",
  admin: "admin@test.local",
  locked: "locked@test.local",
  maintenance_technician: "maint-technician@test.local",
  maintenance_technician2: "maint-technician2@test.local",
  maintenance_technician3: "maint-technician3@test.local",
  maintenance_supervisor: "maint-supervisor@test.local",
  reliability_engineer: "reliability@test.local",
  maintenance_engineer: "maint-engineer@test.local",
  maintenance_manager: "maint-manager@test.local",
};

export function testUser(who: Who) {
  const u = TEST_USERS.find((x) => x.email === EMAIL[who]);
  if (!u) throw new Error(`No test user for ${who}`);
  return u;
}

/** Fills in a sign-in page and submits. `password` overrides the right one. */
export async function signInAs(page: Page, role: Who, path: "/signin", password?: string) {
  const u = testUser(role);
  if (new URL(page.url()).pathname !== path) await page.goto(path);
  await page.getByLabel("Email").fill(u.email);
  await page.getByLabel("Password").fill(password ?? u.password);
  await page.getByRole("button", { name: "Sign in" }).click();
}
