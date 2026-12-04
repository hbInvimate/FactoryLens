// Maintenance: the department chooser, the Maintenance sign-in, the roles kept apart from Quality, and the
// "Coming soon" pages.
import { expect, test } from "@playwright/test";
import { GENERIC_SIGN_IN_ERROR } from "../lib/auth/roles";
import { signInAs, testUser } from "./auth-helpers";

test.use({ storageState: { cookies: [], origins: [] } });

test("the department chooser opens Quality and Maintenance; the rest are coming soon", async ({ page }) => {
  await page.goto("/departments");
  await expect(page.getByRole("heading", { name: "Choose your department" })).toBeVisible();
  for (const d of ["process", "manufacturing"]) {
    await expect(page.getByTestId(`dept-${d}`)).toContainText("Coming soon");
    await expect(page.getByTestId(`dept-${d}`).getByRole("button", { name: "Not available yet" })).toBeDisabled();
  }
  // HR & training is not a department here.
  await expect(page.getByTestId("dept-hr")).toHaveCount(0);
  await expect(page.locator("[data-testid^=dept-]")).toHaveCount(4);
  await page.getByRole("link", { name: "Open Maintenance →" }).click();
  await expect(page).toHaveURL(/\/maintenance\/signin$/);
  await expect(page.getByText("Maintenance, guided by AI. Every machine, every job.")).toBeVisible();
  await page.getByTestId("all-departments").click();
  await expect(page).toHaveURL(/\/departments$/);
});

test("each Maintenance role signs in to its own home", async ({ page, context }) => {
  await signInAs(page, "maint_technician", "/maintenance/signin");
  await expect(page).toHaveURL(/\/maintenance$/);
  await expect(page.getByTestId("signed-in-user")).toContainText(testUser("maint_technician").name);
  await context.clearCookies();

  await page.goto("/maintenance/signin");
  await page.getByTestId("mode-maint_supervisor").click();
  await expect(page.getByRole("button", { name: "Sign in as Supervisor" })).toBeVisible();
  await signInAs(page, "maint_supervisor", "/maintenance/signin");
  await expect(page).toHaveURL(/\/maintenance\/supervisor$/);
  await context.clearCookies();

  await page.goto("/maintenance/signin");
  await page.getByTestId("mode-reliability_engineer").click();
  await signInAs(page, "reliability_engineer", "/maintenance/signin");
  await expect(page).toHaveURL(/\/maintenance\/reliability$/);
  await expect(page.getByTestId("reliability-placeholder")).toBeVisible();
});

test("Quality and Maintenance accounts are kept apart", async ({ page, context }) => {
  // A Quality Technician cannot sign in to Maintenance…
  await signInAs(page, "technician", "/maintenance/signin");
  await expect(page.getByTestId("signin-error")).toHaveText(GENERIC_SIGN_IN_ERROR);
  // …nor a Maintenance Technician to Quality.
  await signInAs(page, "maint_technician", "/signin");
  await expect(page.getByTestId("signin-error")).toHaveText(GENERIC_SIGN_IN_ERROR);

  await signInAs(page, "maint_technician", "/maintenance/signin");
  await expect(page).toHaveURL(/\/maintenance$/);
  await page.goto("/tasks");
  await expect(page.getByRole("heading", { name: "This page is for Quality Technicians" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Go to Repairs" })).toHaveAttribute("href", "/maintenance");
  await page.goto("/maintenance/supervisor");
  await expect(page.getByRole("heading", { name: "This page is for Maintenance Supervisors" })).toBeVisible();
  expect((await context.request.get("/api/sessions")).status()).toBe(403);
});

test("signed out, Maintenance pages go to the Maintenance sign-in", async ({ page }) => {
  await page.goto("/maintenance/supervisor");
  await expect(page).toHaveURL(/\/maintenance\/signin\?next=%2Fmaintenance%2Fsupervisor$/);
});

test("cost centers other than Breakdown repair open Coming soon", async ({ page }) => {
  await signInAs(page, "maint_technician", "/maintenance/signin");
  await expect(page).toHaveURL(/\/maintenance$/);
  const nav = page.getByRole("navigation", { name: "Main" });
  await nav.getByRole("link", { name: "Spare parts & MRO inventory" }).click();
  await expect(page).toHaveURL(/\/maintenance\/soon\/spare-parts$/);
  await expect(page.getByTestId("coming-soon").filter({ visible: true })).toContainText("Spare parts & MRO inventory is coming soon");
  await nav.getByRole("link", { name: "Preventive maintenance" }).click();
  await expect(page.getByTestId("coming-soon").filter({ visible: true })).toContainText("Preventive maintenance is coming soon");
  await nav.getByRole("link", { name: "Breakdown repair" }).click();
  await expect(page).toHaveURL(/\/maintenance$/);
  await page.goto("/maintenance/soon/not-a-page");
  await expect(page.getByText(/could not be found|not found/i).first()).toBeVisible();
});
