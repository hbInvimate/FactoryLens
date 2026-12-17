// Sign-in: one sign-in page, each role lands on its own home, roles enforced on the server, generic errors, the rate limit, sign out.
import { expect, test } from "@playwright/test";
import { GENERIC_SIGN_IN_ERROR } from "../lib/auth/roles";
import { signInAs, testUser } from "./auth-helpers";
import { startCheck } from "./helpers";

// These tests start signed out.
test.use({ storageState: { cookies: [], origins: [] } });

test("a Quality Technician signs in at /signin and starts a check from an assigned task", async ({ page }) => {
  // Signed out, / goes straight to the one sign-in page: email and password only, no role cards.
  await page.goto("/");
  await expect(page).toHaveURL(/\/signin$/);
  await expect(page.locator("[data-testid^=mode-]")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeVisible();
  await signInAs(page, "quality_technician", "/signin");
  await expect(page).toHaveURL(/localhost:\d+\/quality\/technician$/);
  await expect(page.getByTestId("signed-in-user")).toContainText(testUser("quality_technician").name);
  await startCheck(page);
});

test("a Quality Technician cannot open the dashboard", async ({ page, context }) => {
  await signInAs(page, "quality_technician", "/signin");
  await expect(page).toHaveURL(/localhost:\d+\/quality\/technician$/);
  await page.goto("/quality/engineer");
  await expect(page.getByRole("heading", { name: "This page is for Quality Engineers" })).toBeVisible();
  await expect(page.getByTestId("own-home")).toHaveText("Go to the check app");
  await expect(page.getByTestId("own-home")).toHaveAttribute("href", "/quality/technician");
  await expect(page.getByTestId("tile-sessions")).toHaveCount(0);
  // A session report is closed too.
  await page.goto("/quality/engineer/00000000-0000-4000-8000-000000000000");
  await expect(page.getByRole("heading", { name: "This page is for Quality Engineers" })).toBeVisible();
  // The technician's own APIs still work.
  expect((await context.request.get("/api/sessions")).status()).toBe(200);
});

test("a Quality Engineer signs in at /signin and comes back to the dashboard", async ({ page }) => {
  await page.goto("/quality/engineer");
  await expect(page).toHaveURL(/\/signin\?next=%2Fquality%2Fengineer$/);
  await signInAs(page, "quality_engineer", "/signin");
  await expect(page).toHaveURL(/\/quality\/engineer$/);
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  await expect(page.getByTestId("signed-in-user")).toContainText(testUser("quality_engineer").name);
  await expect(page.getByTestId("signed-in-user")).toContainText("Quality Engineer");
});

test("a Quality Engineer cannot start a check, on the page or through the API", async ({ page, context }) => {
  await signInAs(page, "quality_engineer", "/signin");
  await expect(page).toHaveURL(/\/quality\/engineer$/);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "This page is for Quality Technicians" })).toBeVisible();
  await expect(page.getByTestId("own-home")).toHaveText("Go to the dashboard");
  await expect(page.getByTestId("own-home")).toHaveAttribute("href", "/quality/engineer");
  await expect(page.getByRole("button", { name: "Start the check" })).toHaveCount(0);
  await page.goto("/quality/technician/sessions");
  await expect(page.getByRole("heading", { name: "This page is for Quality Technicians" })).toBeVisible();
  const id = crypto.randomUUID();
  const meta = { id, part: "B-pillar outer", sop: "First-off check, rev A", fixture: "Laser cell 3 · FX-014", operator: "x", createdAt: Date.now() };
  expect((await context.request.post(`/api/sessions/${id}/actions`, { data: { meta, actions: [] } })).status()).toBe(403);
  expect((await context.request.get("/api/sessions")).status()).toBe(403);
});

test("each role lands on its own home after sign-in", async ({ page }) => {
  const HOME = [
    ["quality_technician", /localhost:\d+\/quality\/technician$/],
    ["quality_supervisor", /localhost:\d+\/quality\/supervisor$/],
    ["quality_engineer", /localhost:\d+\/quality\/engineer$/],
    ["admin", /localhost:\d+\/quality\/technician$/],
    ["maintenance_technician", /localhost:\d+\/maintenance\/technician$/],
    ["maintenance_supervisor", /localhost:\d+\/maintenance\/supervisor$/],
    ["reliability_engineer", /localhost:\d+\/maintenance\/reliability$/],
    ["maintenance_engineer", /localhost:\d+\/maintenance\/engineer$/],
    ["maintenance_manager", /localhost:\d+\/maintenance\/manager$/],
  ] as const;
  for (const [who, home] of HOME) {
    await signInAs(page, who, "/signin");
    await expect(page).toHaveURL(home);
    await page.context().clearCookies();
  }
});

test("?next= is followed only to the person's own pages", async ({ page }) => {
  // A Quality Technician sent to the dashboard after sign-in goes to their own home instead.
  await page.goto("/signin?next=%2Fdashboard");
  await signInAs(page, "quality_technician", "/signin");
  await expect(page).toHaveURL(/localhost:\d+\/quality\/technician$/);
  await page.context().clearCookies();
  // Off-site: home.
  await page.goto("/signin?next=%2F%2Fexample.com");
  await signInAs(page, "quality_engineer", "/signin");
  await expect(page).toHaveURL(/localhost:\d+\/quality\/engineer$/);
  await page.context().clearCookies();
  // An old address of their own page: its new address.
  await page.goto("/signin?next=%2Fdashboard%2Fsop");
  await signInAs(page, "quality_engineer", "/signin");
  await expect(page).toHaveURL(/localhost:\d+\/quality\/engineer\/sop$/);
});

test("the department chooser and the old sign-in pages go to /signin", async ({ page }) => {
  for (const old of ["/departments", "/dashboard/signin", "/supervisor/signin", "/maintenance/signin"]) {
    await page.goto(old);
    await expect(page).toHaveURL(/localhost:\d+\/signin$/);
  }
});

test("the old page addresses go to the pages under each role, with the query", async ({ page }) => {
  const OLD: [string, string][] = [
    ["/tasks", "/quality/technician"],
    ["/check/abc", "/quality/technician/check/abc"],
    ["/sessions?sample=1", "/quality/technician/sessions?sample=1"],
    ["/supervisor/tasks?status=all", "/quality/supervisor/tasks?status=all"],
    ["/dashboard/sop", "/quality/engineer/sop"],
    ["/maintenance", "/maintenance/technician"],
    ["/maintenance/tpm/tpm-demo-1184", "/maintenance/technician/tpm/tpm-demo-1184"],
    ["/maintenance/repair/mnt-demo-002", "/maintenance/technician/repair/mnt-demo-002"],
  ];
  for (const [from, to] of OLD) {
    const res = await page.request.get(from, { maxRedirects: 0 });
    expect(res.status(), from).toBe(307);
    expect(res.headers()["location"], from).toBe(to);
  }
  // The pages that did not move stay where they are.
  for (const path of ["/maintenance/supervisor", "/maintenance/engineer", "/maintenance/reliability"]) {
    expect((await page.request.get(path, { maxRedirects: 0 })).status(), path).not.toBe(307);
  }
});

test("a wrong password or an unknown email gives the same generic message", async ({ page }) => {
  await signInAs(page, "quality_engineer", "/signin", "not-the-password");
  await expect(page.getByTestId("signin-error")).toHaveText(GENERIC_SIGN_IN_ERROR);
  await page.getByLabel("Email").fill("nobody@test.local");
  await page.getByLabel("Password").fill("whatever-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByTestId("signin-error")).toHaveText(GENERIC_SIGN_IN_ERROR);
  // The email stays filled in; the password does not.
  await expect(page.getByLabel("Email")).toHaveValue("nobody@test.local");
  await expect(page.getByLabel("Password")).toHaveValue("");
});

test("the rate limit locks after 5 failed attempts, even with the right password", async ({ page }) => {
  for (let i = 1; i <= 5; i++) {
    await signInAs(page, "locked", "/signin", `wrong-password-${i}`);
    await expect(page.getByTestId("signin-error")).toHaveText(GENERIC_SIGN_IN_ERROR);
    await page.goto("/signin");
  }
  await signInAs(page, "locked", "/signin");
  await expect(page.getByTestId("signin-error")).toHaveText(/^Too many attempts\. Wait 15 minutes/);
  await expect(page).toHaveURL(/\/signin/);
});

test("anonymous API reads and writes get 401", async ({ request }) => {
  const id = crypto.randomUUID();
  const meta = { id, part: "B-pillar outer", sop: "First-off check, rev A", fixture: "Laser cell 3 · FX-014", operator: "x", createdAt: Date.now() };
  const write = await request.post(`/api/sessions/${id}/actions`, {
    data: { meta, actions: [{ id: `${id}-1`, seq: 1, at: Date.now(), type: "next_step", step: 1 }] },
  });
  expect(write.status()).toBe(401);
  expect((await request.get("/api/sessions")).status()).toBe(401);
  expect((await request.get(`/api/sessions/${id}`)).status()).toBe(401);
  expect((await request.get("/api/stations")).status()).toBe(401);
  expect((await request.post("/api/stations", { data: { name: "Laser cell 99 · FX-1" } })).status()).toBe(401);
});

test("sign out ends the session", async ({ page, context }) => {
  await signInAs(page, "quality_technician", "/signin");
  await expect(page).toHaveURL(/localhost:\d+\/quality\/technician$/);
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/signin$/);
  await page.goto("/quality/technician/sessions");
  await expect(page).toHaveURL(/\/signin\?next=%2Fquality%2Ftechnician%2Fsessions$/);
  expect((await context.request.get("/api/sessions")).status()).toBe(401);
});
