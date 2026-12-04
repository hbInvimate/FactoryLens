// Maintenance Supervisor home (screen 05), on the in-memory demo work orders (lib/maintenance/seed.ts). Other tests
// may start or finish repairs on the same server, so counts are matched loosely; the demo rows are exact.
import { expect, test, type Page } from "@playwright/test";
import { signInAs } from "./auth-helpers";

test.use({ storageState: { cookies: [], origins: [] } });

async function asSupervisor(page: Page) {
  await page.goto("/maintenance/signin");
  await page.getByTestId("mode-maint_supervisor").click();
  await signInAs(page, "maint_supervisor", "/maintenance/signin");
  await expect(page).toHaveURL(/\/maintenance\/supervisor$/);
}

test("the Supervisor home shows the floor, the week and the demo repairs", async ({ page }) => {
  await asSupervisor(page);
  await expect(page.getByRole("heading", { name: "Home", exact: true })).toBeVisible();
  await expect(page.getByTestId("stat-running")).toContainText(/\d+ breakdowns?/);
  await expect(page.getByTestId("stat-week")).toContainText(/\d+ first fix/);
  await expect(page.getByTestId("stat-week")).toContainText(/needed a second visit/);
  await expect(page.getByTestId("stat-lockout")).toContainText("100%");
  await expect(page.getByTestId("stat-repair-time")).toContainText(/\d+ min/);
  await expect(page.getByTestId("stat-median")).toContainText(/Median E-217\s*\d+ min/);

  await expect(page.getByTestId("floor")).toContainText(/\d+ breakdowns? running\./);
  await expect(page.getByTestId("floor")).toContainText("Cold press 2 is down with E-217");
  await expect(page.getByTestId("floor")).toContainText("PS-3 is in stock in B-14.");

  const ongoing = page.locator('[data-testid=ongoing] [data-repair="mnt-demo-001"]');
  await expect(ongoing).toContainText("Cold press 2 · HU-2 · E-217");
  await expect(ongoing).toContainText("Test Maintenance Technician · step 4: Find the cause · lock-out verified");
  await expect(ongoing.getByTestId("line-down")).toHaveText(/Line down \d+:\d\d/);

  await expect(page.getByTestId("alerts")).toContainText(/Repeat fault\. E-217 on HU-2: \d+(st|nd|rd|th) time in 90 days\./);

  const recent = page.getByTestId("recent-completed");
  const guard = recent.locator('[data-repair="mnt-demo-101"]');
  await expect(guard).toContainText("Laser cell 3 · guard switch");
  await expect(guard).toContainText("First fix");
  await expect(guard).toContainText("22 min");
  await expect(guard).toContainText("Worn switch");
  const valve = recent.locator('[data-repair="mnt-demo-102"]');
  await expect(valve).toContainText("S. Iyer (demo)");
  await expect(valve).toContainText("2 visits");
  await expect(valve).toContainText("58 min");
  await expect(recent.locator('[data-repair="mnt-demo-000"]')).toContainText("35 min");
  // Older than 7 days: not here.
  await expect(recent.locator('[data-repair="mnt-demo-103"]')).toHaveCount(0);
});

test("Watch live, Open live view, Watch replay and See all in Tasks open Coming soon", async ({ page }) => {
  await asSupervisor(page);
  const links = [
    () => page.locator('[data-repair="mnt-demo-001"]').getByRole("link", { name: "Watch live" }),
    () => page.getByRole("link", { name: "Open live view" }),
    () => page.locator('[data-repair="mnt-demo-101"]').getByRole("link", { name: "Watch replay" }),
    () => page.getByRole("link", { name: "See all in Tasks" }),
  ];
  for (const link of links) {
    await link().click();
    await expect(page).toHaveURL(/\/maintenance\/supervisor\/soon\/[a-z-]+$/);
    await expect(page.getByTestId("coming-soon").filter({ visible: true })).toBeVisible();
    await page.goto("/maintenance/supervisor");
  }
});

test("the Supervisor home is the Supervisor's: technicians are sent to their own home, the repair APIs are closed", async ({ page, context }) => {
  await asSupervisor(page);
  expect((await context.request.post("/api/maintenance/repairs")).status()).toBe(403);
  expect((await context.request.post("/api/maintenance/repairs/mnt-demo-001", { data: { type: "pause" } })).status()).toBe(403);
  await context.clearCookies();
  await signInAs(page, "maint_technician", "/maintenance/signin");
  await expect(page).toHaveURL(/\/maintenance$/);
  await page.goto("/maintenance/supervisor");
  await expect(page.getByRole("heading", { name: "This page is for Maintenance Supervisors" })).toBeVisible();
  await expect(page.getByTestId("maint-supervisor-home")).toHaveCount(0);
});
