// Maintenance: the Technician home (their breakdown tickets), the repair screen and Repair complete, on the demo work orders the in-memory
// database gets on first use (lib/maintenance/seed.ts), and one full repair by a second technician.
import { expect, test, type Page } from "@playwright/test";
import { signInAs } from "./auth-helpers";

test.use({ storageState: { cookies: [], origins: [] } });

async function asTechnician(page: Page, who: "maintenance_technician" | "maintenance_technician2" = "maintenance_technician") {
  await signInAs(page, who, "/signin");
  await expect(page).toHaveURL(/\/maintenance\/technician$/);
}

test("the Technician home shows their breakdown tickets, not pickers or stat cards", async ({ page }) => {
  await asTechnician(page);
  // No asset, fault or guide to pick, and no stat cards.
  for (const k of ["hero-start", "start-the-repair", "stat-today", "stat-ftf", "stat-repair-time", "stat-lockout", "sidebar-start-repair"]) await expect(page.getByTestId(k)).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Your breakdown tickets" })).toBeVisible();
  // By priority, then newest first: urgent WO-DEMO-002, high WO-DEMO-001 (running), normal WO-DEMO-003.
  const tickets = page.getByTestId("ticket");
  await expect(tickets).toHaveCount(3);
  await expect(tickets.getByTestId("ticket-no")).toHaveText(["WO-DEMO-002", "WO-DEMO-001", "WO-DEMO-003"]);
  await expect(tickets.getByTestId("ticket-priority")).toHaveText(["Urgent", "High", "Normal"]);
  // WO-DEMO-003 is started by the Start test, which may run first.
  await expect(tickets.getByTestId("repair-status")).toHaveText(["Not started", "In progress", /^(Not started|In progress)$/]);
  const first = tickets.nth(0);
  await expect(first.getByTestId("ticket-machine")).toHaveText("Cold press 2 · HU-2");
  await expect(first.getByTestId("ticket-fault")).toContainText("E-217");
  await expect(first.getByTestId("ticket-raised")).toHaveText(/\d\d \w{3}, \d\d:\d\d/);
  await expect(first.getByRole("button", { name: /^Start / })).toBeVisible();
  await expect(tickets.nth(1).getByRole("link", { name: /^Continue / })).toBeVisible();
  // Past repairs are on the same page, under the tickets; Before you start beside them.
  const recent = page.getByTestId("past-repairs");
  await expect(recent).toContainText("Laser cell 3");
  await expect(recent).toContainText("2 visits");
  await expect(page.getByTestId("tip")).toContainText("Check PS-3 first.");
  await expect(page.getByTestId("guide-version")).toContainText("Guide rev C");
});

test("Start on a ticket opens step 1 with the ticket's machine, fault and guide", async ({ page }) => {
  await asTechnician(page);
  const t = page.locator('[data-repair="mnt-demo-003"]');
  await t.getByRole("button", { name: /^Start / }).click();
  await expect(page).toHaveURL(/\/maintenance\/technician\/repair\/mnt-demo-003$/);
  await expect(page.getByTestId("step-of")).toHaveText(/^Step 1 of 8/);
  await expect(page.getByText("Cold press line 1 · HU-1").first()).toBeVisible();
  await page.goto("/maintenance/technician");
  await expect(page.locator('[data-repair="mnt-demo-003"]').getByTestId("repair-status")).toHaveText("In progress");
  await expect(page.locator('[data-repair="mnt-demo-003"]').getByRole("link", { name: /^Continue / })).toBeVisible();
});

test("a technician with no tickets sees the empty state", async ({ page }) => {
  await signInAs(page, "admin", "/signin");
  await expect(page).toHaveURL(/\/quality\/technician$/);
  await page.goto("/maintenance/technician");
  await expect(page.getByTestId("no-tickets")).toHaveText("No breakdown tickets assigned to you.");
});

test("Repair complete for WO-DEMO-000 matches screen 04", async ({ page }) => {
  await asTechnician(page);
  await page.goto("/maintenance/technician/repair/mnt-demo-000");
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
  await page.locator('[data-repair="mnt-demo-001"]').getByRole("link", { name: /^Continue / }).click();
  await expect(page).toHaveURL(/\/maintenance\/technician\/repair\/mnt-demo-001$/);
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
  await asTechnician(page, "maintenance_technician2");
  await page.locator('[data-repair="mnt-demo-201"]').getByRole("button", { name: /^Start / }).click();
  await page.waitForURL(/\/maintenance\/technician\/repair\/[A-Za-z0-9-]+$/);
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

  // Straight back to the Breakdown repair home, with a message; the ticket is no longer in the queue.
  await expect(page).toHaveURL(/\/maintenance\/technician$/);
  await expect(page.getByTestId("closed-notice")).toHaveText("WO-DEMO-201 closed");
  await expect(page.locator(`[data-testid=ticket][data-repair="${id}"]`)).toHaveCount(0);
  // Repair complete is still there for the finished repair.
  await page.goto(`/maintenance/technician/repair/${id}`);
  await expect(page.getByRole("heading", { name: "Repair complete" })).toBeVisible();
  await expect(page.getByTestId("deviation-count")).toHaveText("1");
  await expect(page.getByTestId("result-step-1")).toBeVisible();
  await expect(page.getByTestId("cause-hint")).toContainText("Cause confirmed");
  await expect(page.getByTestId("cmms")).toContainText("1 × PS-3 from B-14");

  // It is in their Past repairs (on the Repairs page; the old address goes there too), and nobody else can open it.
  await page.getByRole("link", { name: "Past repairs" }).click();
  await expect(page).toHaveURL(/\/maintenance\/technician#past$/);
  await expect(page.locator(`tr[data-repair="${id}"]`)).toContainText("Pressure sensor PS-3");
  await page.goto("/maintenance/technician/past");
  await expect(page).toHaveURL(/\/maintenance\/technician#past$/);
  await expect(page.locator(`tr[data-repair="${id}"]`)).toContainText("Pressure sensor PS-3");
  await context.clearCookies();
  await asTechnician(page);
  expect((await context.request.get(`/api/maintenance/repairs/${id}`)).status()).toBe(404);
  await page.goto(`/maintenance/technician/repair/${id}`);
  await expect(page.getByText(/could not be found|not found/i).first()).toBeVisible();
});

test("only Maintenance Technicians use the repair APIs", async ({ page, context }) => {
  await signInAs(page, "quality_technician", "/signin");
  await expect(page).toHaveURL(/\/quality\/technician$/);
  expect((await context.request.post("/api/maintenance/repairs/mnt-demo-002/start")).status()).toBe(403);
  expect((await context.request.get("/api/maintenance/repairs/mnt-demo-001")).status()).toBe(403);
});
