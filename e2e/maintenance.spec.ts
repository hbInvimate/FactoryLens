// Maintenance: signing in at the one sign-in page, the roles kept apart from Quality, and the "Coming soon" pages.
import { expect, test } from "@playwright/test";
import { signInAs, testUser } from "./auth-helpers";

test.use({ storageState: { cookies: [], origins: [] } });

test("each Maintenance role signs in to its own home", async ({ page, context }) => {
  await signInAs(page, "maint_technician", "/signin");
  await expect(page).toHaveURL(/\/maintenance$/);
  await expect(page.getByTestId("signed-in-user")).toContainText(testUser("maint_technician").name);
  await context.clearCookies();

  await signInAs(page, "maint_supervisor", "/signin");
  await expect(page).toHaveURL(/\/maintenance\/supervisor$/);
  await context.clearCookies();

  await signInAs(page, "reliability_engineer", "/signin");
  await expect(page).toHaveURL(/\/maintenance\/reliability$/);
  await expect(page.getByTestId("reliability-placeholder")).toBeVisible();
});

test("the Maintenance Engineer lands on the Overview; each side panel item opens its own page, every number shows —", async ({ page, context }) => {
  await signInAs(page, "maint_engineer", "/signin");
  await expect(page).toHaveURL(/localhost:\d+\/maintenance\/engineer$/);
  await expect(page.getByRole("heading", { name: "Overview", exact: true })).toBeVisible();
  await expect(page.getByTestId("empty-note")).toHaveText("Empty screen - numbers fill in once jobs are logged. No demo data.");
  for (const t of ["breakdown", "tpm", "predictive", "preventive"]) await expect(page.getByTestId(`card-${t}`).getByTestId("tile-value")).toHaveText(Array(6).fill("—"));
  await expect(page.getByTestId("card-breakdown")).toContainText("Top failing machine");
  // Each side panel item opens its own page: the same six tiles and No jobs yet.
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav.getByRole("link")).toHaveText(["Overview", "Breakdown repair", "Total productive maintenance (TPM)", "Predictive maintenance", "Preventive maintenance"]);
  for (const [label, slug, tile] of [
    ["Breakdown repair", "breakdown", "MTTR"],
    ["Total productive maintenance (TPM)", "tpm", "OEE"],
    ["Predictive maintenance", "predictive", "False alarms"],
    ["Preventive maintenance", "preventive", "Parts waiting"],
  ] as const) {
    await nav.getByRole("link", { name: label }).click();
    await expect(page).toHaveURL(new RegExp(`/maintenance/engineer/${slug}$`));
    await expect(page.getByRole("heading", { name: label, exact: true })).toBeVisible();
    await expect(page.getByTestId(`tiles-${slug}`).filter({ visible: true }).getByTestId("tile-value")).toHaveText(Array(6).fill("—"));
    await expect(page.getByTestId(`tiles-${slug}`).filter({ visible: true })).toContainText(tile);
    await expect(page.getByTestId("no-jobs").filter({ visible: true })).toContainText("No jobs yet");
  }
  await expect(page.getByTestId("signed-in-user").filter({ visible: true })).toContainText("Maintenance Engineer");
  // Same gate as the other roles: not the Reliability Engineer's or the Quality Engineer's pages.
  await page.goto("/maintenance/reliability");
  await expect(page.getByRole("heading", { name: "This page is for Reliability Engineers" })).toBeVisible();
  await expect(page.getByTestId("own-home")).toHaveAttribute("href", "/maintenance/engineer");
  await page.goto("/dashboard");
  await expect(page.getByRole("heading", { name: "This page is for Quality Engineers" })).toBeVisible();
  await context.clearCookies();
  // And a Reliability Engineer cannot open it.
  await signInAs(page, "reliability_engineer", "/signin");
  await expect(page).toHaveURL(/\/maintenance\/reliability$/);
  await page.goto("/maintenance/engineer");
  await expect(page.getByRole("heading", { name: "This page is for Maintenance Engineers" })).toBeVisible();
});

test("Quality and Maintenance accounts are kept apart", async ({ page, context }) => {
  // A Quality Technician cannot open Maintenance pages…
  await signInAs(page, "technician", "/signin");
  await expect(page).toHaveURL(/localhost:\d+\/tasks$/);
  await page.goto("/maintenance");
  await expect(page.getByRole("heading", { name: "This page is for Maintenance Technicians" })).toBeVisible();
  await page.getByRole("link", { name: "Go to the check app" }).click();
  await expect(page).toHaveURL(/localhost:\d+\/tasks$/);
  expect((await context.request.post("/api/maintenance/repairs/mnt-demo-002/start")).status()).toBe(403);
  await context.clearCookies();

  // …nor a Maintenance Technician Quality pages.
  await signInAs(page, "maint_technician", "/signin");
  await expect(page).toHaveURL(/\/maintenance$/);
  await page.goto("/tasks");
  await expect(page.getByRole("heading", { name: "This page is for Quality Technicians" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Go to Repairs" })).toHaveAttribute("href", "/maintenance");
  await page.goto("/maintenance/supervisor");
  await expect(page.getByRole("heading", { name: "This page is for Maintenance Supervisors" })).toBeVisible();
  expect((await context.request.get("/api/sessions")).status()).toBe(403);
});

test("signed out, Maintenance pages go to the one sign-in and come back after it", async ({ page }) => {
  await page.goto("/maintenance/supervisor");
  await expect(page).toHaveURL(/\/signin\?next=%2Fmaintenance%2Fsupervisor$/);
  await signInAs(page, "maint_supervisor", "/signin");
  await expect(page).toHaveURL(/localhost:\d+\/maintenance\/supervisor$/);
});

test("the cost centers list only Internal labour & overtime; Preventive maintenance opens Coming soon", async ({ page }) => {
  await signInAs(page, "maint_technician", "/signin");
  await expect(page).toHaveURL(/\/maintenance$/);
  const nav = page.getByRole("navigation", { name: "Main" });
  // Only Internal labour & overtime is listed; the other cost centers are not linked, but their pages remain.
  for (const gone of ["Spare parts & MRO inventory", "External contractors & OEM services", "Software, sensors & compliance"]) {
    await expect(nav.getByRole("link", { name: gone })).toHaveCount(0);
  }
  await expect(nav.getByText("Internal labour & overtime")).toBeVisible();
  await page.goto("/maintenance/soon/spare-parts");
  await expect(page.getByTestId("coming-soon").filter({ visible: true })).toContainText("Spare parts & MRO inventory is coming soon");
  await nav.getByRole("link", { name: "Preventive maintenance" }).click();
  await expect(page.getByTestId("coming-soon").filter({ visible: true })).toContainText("Preventive maintenance is coming soon");
  await nav.getByRole("link", { name: "Breakdown repair" }).click();
  await expect(page).toHaveURL(/\/maintenance$/);
  await page.goto("/maintenance/soon/not-a-page");
  await expect(page.getByText(/could not be found|not found/i).first()).toBeVisible();
});
