// Maintenance: the Technician home, the repair screen and Repair complete, on the demo work orders the in-memory
// database gets on first use (lib/maintenance/seed.ts), and one full repair by a second technician.
import { expect, test, type Page } from "@playwright/test";
import { signInAs } from "./auth-helpers";

test.use({ storageState: { cookies: [], origins: [] } });

async function asTechnician(page: Page, who: "maint_technician" | "maint_technician2" = "maint_technician") {
  await signInAs(page, who, "/maintenance/signin");
  await expect(page).toHaveURL(/\/maintenance$/);
}

test("the Technician home shows the demo repairs and numbers computed from them", async ({ page }) => {
  await asTechnician(page);
  await expect(page.getByTestId("hero-meta")).toHaveText("8 steps · lock-out 4 points · E-217");
  // Start the repair is only in the top banner, not in the sidebar.
  await expect(page.getByTestId("start-the-repair")).toBeVisible();
  await expect(page.getByTestId("sidebar-start-repair")).toHaveCount(0);
  await expect(page.getByTestId("stat-ftf")).toContainText("3 of 4");
  await expect(page.getByTestId("stat-ftf")).toContainText("75%");
  await expect(page.getByTestId("stat-repair-time")).toContainText("40 min");
  await expect(page.getByTestId("stat-lockout")).toContainText("every point confirmed");
  const row = page.locator('[data-repair="mnt-demo-001"]');
  await expect(row).toContainText("WO-DEMO-001 · step 4: Find the cause");
  await expect(row.getByTestId("repair-status")).toHaveText("In progress");
  const recent = page.getByTestId("recent-repairs");
  await expect(recent).toContainText("Guard switch · Laser cell 3");
  await expect(recent).toContainText("2 visits");
  await expect(page.getByTestId("tip")).toContainText("Check PS-3 first.");
  await expect(page.getByTestId("guide-version")).toContainText("Guide rev C");
});

test("Repair complete for WO-DEMO-000 matches screen 04", async ({ page }) => {
  await asTechnician(page);
  await page.goto("/maintenance/repair/mnt-demo-000");
  await expect(page.getByRole("heading", { name: "Repair complete" })).toBeVisible();
  const times = ["0:02 / 0:05", "0:03 / 0:05", "0:04 / 0:08", "0:06 / 0:10", "0:07 / 0:10", "0:35 / 0:30", "0:14 / 0:15", "0:02 / 0:05"];
  for (const [i, t] of times.entries()) await expect(page.getByTestId(`result-step-${i + 1}`)).toContainText(t);
  await expect(page.getByTestId("line-down")).toHaveText("1:13");
  await expect(page.getByTestId("repair-time")).toHaveText("35 min");
  await expect(page.getByTestId("vs-median")).toHaveText("E-217 median 51 min · this repair 16 min faster");
  await expect(page.getByTestId("ftf-card")).toContainText("no second visit");
  await expect(page.getByTestId("clips-card")).toContainText("added to the E-217 guide");
  await expect(page.getByTestId("conformance-value")).toHaveText("100%");
  await expect(page.getByTestId("cause-hint")).toContainText("Cause confirmed: pressure sensor PS-3.");
  await expect(page.getByTestId("cmms")).toContainText("part used (1 × PS-3 from B-14)");
  await expect(page.getByTestId("result-vs-1")).toHaveText("3 min under target");
  await expect(page.getByTestId("result-vs-6")).toHaveText("over by 5 min");
  await expect(page.getByTestId("result-total")).toContainText("1:13 / 1:28");
  await expect(page.getByTestId("result-total")).toContainText("15 min under target");
  await expect(page.getByTestId("step-chart").locator("[data-step]")).toHaveCount(8);
  await expect(page.getByTestId("done-cause")).toHaveText("Pressure sensor PS-3");
  await expect(page.getByTestId("done-part")).toHaveText("1 × PS-3 from B-14");
  await expect(page.getByTestId("done-lockout")).toContainText(/^4\/4 · confirmed \d\d:\d\d$/);
  await expect(page.getByTestId("done-readings")).toContainText("matches the PS-3 failure pattern");
  await expect(page.getByTestId("done-hint")).not.toHaveText("—");
  await expect(page.getByTestId("clips").getByRole("button")).toHaveCount(8);
  await expect(page.getByTestId("clip-6")).toContainText("35 min");
  await page.getByTestId("clip-6").click();
  await expect(page.getByTestId("replay-soon")).toHaveText("Replay coming soon.");
});

test("WO-DEMO-001 opens at step 4, Find the cause, with lock-out verified", async ({ page }) => {
  await asTechnician(page);
  await page.locator('[data-repair="mnt-demo-001"]').getByRole("link", { name: /Resume/ }).click();
  await expect(page).toHaveURL(/\/maintenance\/repair\/mnt-demo-001$/);
  await expect(page.getByTestId("step-of")).toHaveText("Step 4 of 8 · Diagnose");
  await expect(page.locator("li[aria-current=step]")).toContainText("Find the cause");
  await expect(page.getByTestId("step-hint")).toContainText("You asked: what usually causes E-217 here?");
  await expect(page.getByTestId("lockout-card")).toContainText("Verified");
  await expect(page.getByTestId("conformance-card")).toContainText("3 of 3 steps");
  await expect(page.locator('[data-phase="Diagnose"]')).toBeVisible();
  // Next waits for both readings.
  await expect(page.getByRole("button", { name: "Next step" })).toBeDisabled();
});

test("a whole repair: lock-out, readings, a step done again, a discrepancy, Repair complete", async ({ page, context }) => {
  await asTechnician(page, "maint_technician2");
  await page.getByTestId("start-the-repair").click();
  await page.waitForURL(/\/maintenance\/repair\/[A-Za-z0-9-]+$/);
  const id = page.url().split("/").pop()!;
  const next = () => page.getByRole("button", { name: "Next step" }).click();
  const at = (n: number) => expect(page.getByTestId("step-of")).toHaveText(new RegExp(`^Step ${n} of 8`));

  await at(1);
  await next();
  await at(2);
  // Back to step 1: it is done again and counts as a deviation.
  await page.getByTestId("back-step").click();
  await at(1);
  await next();
  await at(2);
  await expect(page.getByTestId("deviation-count")).toHaveText("1");
  await next();

  // Lock-out: all 4 points before Next.
  await at(3);
  await expect(page.getByRole("button", { name: "Next step" })).toBeDisabled();
  const points = page.getByRole("group", { name: "Lock-out points" }).getByRole("button");
  for (let i = 0; i < 4; i++) await points.nth(i).click();
  await expect(page.getByTestId("lockout-card")).toContainText("Verified");
  await next();

  // Readings that match the PS-3 pattern.
  await at(4);
  await page.getByLabel("PS-3 reading (bar)").fill("0");
  await page.getByLabel("Gauge (bar)").fill("180");
  await page.getByRole("button", { name: "Record readings" }).click();
  await expect(page.getByTestId("readings-result")).toContainText("Readings match the PS-3 failure pattern");
  await next();

  // Pause and resume.
  await at(5);
  await page.getByRole("button", { name: "Pause" }).click();
  await expect(page.getByRole("dialog", { name: "Paused" })).toBeVisible();
  await page.getByRole("button", { name: "Resume" }).click();
  await expect(page.getByRole("dialog", { name: "Paused" })).toHaveCount(0);

  // A discrepancy.
  await page.getByRole("button", { name: "Lodge a discrepancy" }).click();
  await page.getByLabel("What is wrong?").fill("PS-3 connector was loose");
  await page.getByRole("button", { name: "Lodge it" }).click();
  await expect(page.getByTestId("lodged")).toBeVisible();

  await next();
  await at(6);
  await next();
  await at(7);
  await next();
  await at(8);
  await page.getByRole("button", { name: "Close the repair" }).click();

  await expect(page.getByRole("heading", { name: "Repair complete" })).toBeVisible();
  await expect(page.getByTestId("deviation-count")).toHaveText("1");
  await expect(page.getByTestId("result-step-1")).toBeVisible();
  await expect(page.getByTestId("cause-hint")).toContainText("Cause confirmed");
  await expect(page.getByTestId("cmms")).toContainText("1 × PS-3 from B-14");

  // It is in their Past repairs, and nobody else can open it.
  await page.getByRole("link", { name: "Past repairs" }).click();
  await expect(page.locator(`[data-repair="${id}"]`)).toContainText("Pressure sensor PS-3");
  await context.clearCookies();
  await asTechnician(page);
  expect((await context.request.get(`/api/maintenance/repairs/${id}`)).status()).toBe(404);
  await page.goto(`/maintenance/repair/${id}`);
  await expect(page.getByText(/could not be found|not found/i).first()).toBeVisible();
});

test("only Maintenance Technicians use the repair APIs", async ({ page, context }) => {
  await signInAs(page, "technician", "/signin");
  await expect(page).toHaveURL(/\/tasks$/);
  expect((await context.request.post("/api/maintenance/repairs")).status()).toBe(403);
  expect((await context.request.get("/api/maintenance/repairs/mnt-demo-001")).status()).toBe(403);
});
