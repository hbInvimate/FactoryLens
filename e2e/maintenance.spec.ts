// Maintenance: signing in at the one sign-in page, the roles kept apart from Quality, and the "Coming soon" pages.
import { expect, test, type Page } from "@playwright/test";
import { signInAs, testUser } from "./auth-helpers";

test.use({ storageState: { cookies: [], origins: [] } });

test("each Maintenance role signs in to its own home", async ({ page, context }) => {
  await signInAs(page, "maintenance_technician", "/signin");
  await expect(page).toHaveURL(/\/maintenance\/technician$/);
  await expect(await userBox(page)).toContainText(testUser("maintenance_technician").name);
  await context.clearCookies();

  await signInAs(page, "maintenance_supervisor", "/signin");
  await expect(page).toHaveURL(/\/maintenance\/supervisor$/);
  await context.clearCookies();

  await signInAs(page, "reliability_engineer", "/signin");
  await expect(page).toHaveURL(/\/maintenance\/reliability$/);
  await expect(page.getByTestId("reliability-placeholder")).toBeVisible();
});

test("the Maintenance Engineer lands on the Overview; each side panel item opens its own page, every number shows —", async ({ page, context }) => {
  await signInAs(page, "maintenance_engineer", "/signin");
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
  await page.goto("/quality/engineer");
  await expect(page.getByRole("heading", { name: "This page is for Quality Engineers" })).toBeVisible();
  await context.clearCookies();
  // And a Reliability Engineer cannot open it.
  await signInAs(page, "reliability_engineer", "/signin");
  await expect(page).toHaveURL(/\/maintenance\/reliability$/);
  await page.goto("/maintenance/engineer");
  await expect(page.getByRole("heading", { name: "This page is for Maintenance Engineers" })).toBeVisible();
});

test("the Maintenance Manager lands on its own Overview with the four types; only that role can open it", async ({ page, context }) => {
  await signInAs(page, "maintenance_manager", "/signin");
  await expect(page).toHaveURL(/localhost:\d+\/maintenance\/manager$/);
  await expect(page.getByRole("heading", { name: "Overview", exact: true })).toBeVisible();
  for (const t of ["breakdown", "tpm", "predictive", "preventive"]) await expect(page.getByTestId(`card-${t}`).getByTestId("tile-value")).toHaveText(Array(6).fill("—"));
  const nav = page.getByRole("navigation", { name: "Main" });
  await expect(nav.getByRole("link")).toHaveText(["Overview", "Breakdown repair", "Total productive maintenance (TPM)", "Predictive maintenance", "Preventive maintenance"]);
  for (const [label, slug] of [
    ["Breakdown repair", "breakdown"],
    ["Total productive maintenance (TPM)", "tpm"],
    ["Predictive maintenance", "predictive"],
    ["Preventive maintenance", "preventive"],
  ] as const) {
    await nav.getByRole("link", { name: label }).click();
    await expect(page).toHaveURL(new RegExp(`/maintenance/manager/${slug}$`));
    await expect(page.getByRole("heading", { name: label, exact: true })).toBeVisible();
    await expect(page.getByTestId(`tiles-${slug}`).filter({ visible: true }).getByTestId("tile-value")).toHaveText(Array(6).fill("—"));
  }
  await expect(page.getByTestId("signed-in-user").filter({ visible: true })).toContainText("Maintenance Manager");
  // Not the Maintenance Engineer's pages.
  await page.goto("/maintenance/engineer");
  await expect(page.getByRole("heading", { name: "This page is for Maintenance Engineers" })).toBeVisible();
  await expect(page.getByTestId("own-home")).toHaveAttribute("href", "/maintenance/manager");
  await context.clearCookies();
  // Nobody else opens it: not the Maintenance Engineer, not even an admin.
  for (const who of ["maintenance_engineer", "admin"] as const) {
    await signInAs(page, who, "/signin");
    await page.waitForURL((u) => u.pathname !== "/signin");
    await page.goto("/maintenance/manager/tpm");
    await expect(page.getByRole("heading", { name: "This page is for Maintenance Managers" })).toBeVisible();
    await context.clearCookies();
  }
});

test("Quality and Maintenance accounts are kept apart", async ({ page, context }) => {
  // A Quality Technician cannot open Maintenance pages…
  await signInAs(page, "quality_technician", "/signin");
  await expect(page).toHaveURL(/localhost:\d+\/quality\/technician$/);
  await page.goto("/maintenance/technician");
  await expect(page.getByRole("heading", { name: "This page is for Maintenance Technicians" })).toBeVisible();
  await page.getByRole("link", { name: "Go to the check app" }).click();
  await expect(page).toHaveURL(/localhost:\d+\/quality\/technician$/);
  expect((await context.request.post("/api/maintenance/repairs/mnt-demo-002/start")).status()).toBe(403);
  await context.clearCookies();

  // …nor a Maintenance Technician Quality pages.
  await signInAs(page, "maintenance_technician", "/signin");
  await expect(page).toHaveURL(/\/maintenance\/technician$/);
  await page.goto("/quality/technician");
  await expect(page.getByRole("heading", { name: "This page is for Quality Technicians" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Go to Repairs" })).toHaveAttribute("href", "/maintenance/technician");
  await page.goto("/maintenance/supervisor");
  await expect(page.getByRole("heading", { name: "This page is for Maintenance Supervisors" })).toBeVisible();
  expect((await context.request.get("/api/sessions")).status()).toBe(403);
});

test("the demo top-up cron route refuses calls without the secret", async ({ request }) => {
  // No CRON_SECRET in test runs: 503. With one set, a wrong bearer gets 401.
  expect((await request.get("/api/cron/demo-topup")).status()).toBe(503);
});

test("signed out, Maintenance pages go to the one sign-in and come back after it", async ({ page }) => {
  await page.goto("/maintenance/supervisor");
  await expect(page).toHaveURL(/\/signin\?next=%2Fmaintenance%2Fsupervisor$/);
  await signInAs(page, "maintenance_supervisor", "/signin");
  await expect(page).toHaveURL(/localhost:\d+\/maintenance\/supervisor$/);
});

test("the side panel lists only the four maintenance types; Preventive maintenance opens the PM page", async ({ page }) => {
  await signInAs(page, "maintenance_technician", "/signin");
  await expect(page).toHaveURL(/\/maintenance\/technician$/);
  const nav = page.getByRole("navigation", { name: "Main" }).filter({ visible: true });
  await expect(nav.getByRole("link")).toHaveText([/^Breakdown repair/, /^Total productive maintenance \(TPM\)/, /^Predictive maintenance/, /^Preventive maintenance/]);
  // No cost center headings, no Repairs / Past repairs section and no user box: those moved into the pages and the profile menu.
  await expect(page.getByText("Internal labour & overtime")).toHaveCount(0);
  await expect(page.getByText("Cost centers", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("complementary").getByTestId("demo-switch")).toHaveCount(0);
  await page.getByRole("link", { name: "See all past repairs" }).click();
  await expect(page).toHaveURL(/\/maintenance\/technician\/past$/);
  // The other cost centers are not linked, but their pages remain.
  for (const gone of ["Spare parts & MRO inventory", "External contractors & OEM services", "Software, sensors & compliance"]) {
    await expect(nav.getByRole("link", { name: gone })).toHaveCount(0);
  }
  await page.goto("/maintenance/technician/soon/spare-parts");
  await expect(page.getByTestId("coming-soon").filter({ visible: true })).toContainText("Spare parts & MRO inventory is coming soon");
  await nav.getByRole("link", { name: "Preventive maintenance" }).click();
  await expect(page).toHaveURL(/\/maintenance\/technician\/pm$/);
  await expect(page.getByRole("heading", { name: "Preventive maintenance", exact: true })).toBeVisible();
  await nav.getByRole("link", { name: "Breakdown repair" }).click();
  await expect(page).toHaveURL(/\/maintenance\/technician$/);
  await page.goto("/maintenance/technician/soon/not-a-page");
  await expect(page.getByText(/could not be found|not found/i).first()).toBeVisible();
});

test("TPM: closed tickets on the left, the technician's open tickets on the right, badges on the side panel", async ({ page }) => {
  await signInAs(page, "maintenance_technician", "/signin");
  await expect(page).toHaveURL(/\/maintenance\/technician$/);
  const nav = page.getByRole("navigation", { name: "Main" }).filter({ visible: true });
  await expect(nav.getByTestId("badge-tpm")).toHaveText("4");
  // Predictive maintenance: 2 alarms + 5 warnings.
  await expect(nav.getByTestId("badge-predictive")).toHaveText("7");
  // Preventive maintenance: 2 past due + 2 today.
  await expect(nav.getByTestId("badge-preventive")).toHaveText("4");
  await nav.getByRole("link", { name: "Total productive maintenance (TPM)" }).click();
  await expect(page).toHaveURL(/\/maintenance\/technician\/tpm$/);
  await expect(page.getByRole("heading", { name: "Total productive maintenance (TPM)" })).toBeVisible();

  const open = page.getByTestId("open-ticket");
  await expect(page.getByTestId("open-count")).toHaveText("4 open");
  await expect(open.getByTestId("ticket-no")).toHaveText(["TPM-1184", "TPM-1183", "TPM-1182", "TPM-1181"]);
  await expect(open.getByTestId("new-label")).toHaveCount(1);
  await expect(open.first().getByTestId("new-label")).toBeVisible();
  await expect(open.first()).toContainText("Hydraulic press HU-2 (Cold press 2)");
  await expect(open.first()).toContainText("Daily TPM · 7 steps · lock-out 4 points");
  await expect(open.nth(3)).toContainText("paused at step 3");
  await expect(open.getByTestId("open-ticket-button")).toHaveCount(1);

  // 60 demo tickets closed (one more when the whole-ticket test below has closed TPM-1185).
  await expect(page.getByTestId("closed-count")).toHaveText(/^6[01] closed · scroll for more$/);
  const closed = (no: number) => page.locator(`[data-testid=closed-ticket][data-ticket="tpm-demo-${no}"]`);
  await expect(closed(1180)).toContainText("No abnormalities");
  await expect(closed(1178)).toContainText("1 tag · loose guard bolt");
  await expect(closed(1175)).toContainText("2 tags · filter + lube line");
  // The closed list scrolls inside its box; the page is one screen tall.
  const list = page.getByTestId("closed-list");
  expect(await list.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
  // (In test runs the TEST MODE banner sits above the page.)
  expect(await page.locator("main").filter({ visible: true }).evaluate((el) => el.scrollHeight <= window.innerHeight)).toBe(true);
});

test("Preventive maintenance: past due, today, coming up and older than a month", async ({ page }) => {
  await signInAs(page, "maintenance_technician", "/signin");
  await page.waitForURL(/\/maintenance\/technician$/);
  await page.goto("/maintenance/technician/pm");
  await expect(page.getByRole("heading", { name: "Preventive maintenance", exact: true })).toBeVisible();
  await expect(page.getByTestId("page-sub")).toContainText("tickets appear 7 days before they're due · 5 machines: HU-1, HU-2, HU-3, AL-1, AL-2");
  const past = page.getByTestId("pm-past-due");
  await expect(past.getByTestId("ticket-no")).toHaveText(["PM-2041", "PM-2038"]);
  await expect(past.first().getByTestId("overdue")).toHaveText("3 days overdue");
  await expect(past.first()).toContainText("Supervisor alerted · slot not booked");
  await expect(past.nth(1)).toContainText("Parts reserved: electrode caps ×8, shunt");
  await expect(past.first().getByTestId("ask-for-slot")).toBeVisible();
  await expect(past.nth(1).getByTestId("ask-for-slot")).toHaveCount(0);
  const today = page.getByTestId("pm-today");
  await expect(page.getByTestId("pm-col-today").getByTestId("column-count")).toHaveText("2 scheduled");
  await expect(today.getByTestId("ticket-no")).toHaveText(["PM-2050", "PM-2051"]);
  await expect(today.first().getByTestId("new-label")).toBeVisible();
  await expect(today.first().getByTestId("slot")).toHaveText("07:00–09:00");
  await expect(today.first()).toContainText("Hour counter 9,986 h · due at 10,000 h");
  await expect(today.nth(1)).toContainText("Assembly line AL-1 (Body side) · 5 stations");
  const coming = page.getByTestId("pm-coming");
  await expect(coming.getByTestId("ticket-no")).toHaveText(["PM-2056", "PM-2058", "PM-2060", "PM-2061", "PM-2062"]);
  await expect(coming.getByTestId("days")).toHaveText(["2", "3", "5", "6", "7"]);
  await expect(coming.nth(3)).toContainText("Counter 3,940 / 4,000 h · ~4 h");
  await expect(page.getByTestId("pm-col-done").getByTestId("column-count")).toHaveText("56 · scroll");
  // The rings: 28 demo PMs done in the last 30 days, 3 of them late (one more once the close test has run).
  await expect(page.getByTestId("kpi-on-time").getByTestId("kpi-count")).toHaveText(/^(25 of 28|26 of 29)$/);
  await expect(page.getByTestId("kpi-on-time")).toHaveAttribute("data-tone", "amber");
  const done = (no: number) => page.locator(`[data-testid=pm-done][data-ticket="pm-demo-${no}"]`);
  await expect(done(2000).getByTestId("outcome")).toHaveText("Completed on time");
  await expect(done(1998).getByTestId("outcome")).toHaveText("Missed · not done");
  await expect(done(1997).getByTestId("outcome")).toHaveText("Done 4 days late");
  const list = page.getByTestId("pm-col-done").getByTestId("column-list");
  expect(await list.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
});

test("PM ticket HU-2 500-hour PM: only the 500 h steps, Next locked until the checklist is done, parts kit", async ({ page }) => {
  await signInAs(page, "maintenance_technician", "/signin");
  await page.waitForURL(/\/maintenance\/technician$/);
  await page.goto("/maintenance/technician/pm");
  await page.getByTestId("pm-today").first().getByTestId("open-ticket-button").click();
  await expect(page).toHaveURL(/\/maintenance\/technician\/pm\/pm-demo-2050$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Hydraulic press HU-2 (Cold press 2) · 500-hour PM");
  await expect(page.getByTestId("ticket-eyebrow")).toContainText("Due at 10,000 h");
  await expect(page.getByTestId("ticket-sub")).toHaveText("Press shop · 6 steps · 4 lock-out points · plan PM-HU2-500H rev C · counter 9,986 h");
  // Applies to: 500 h = monthly steps 1, 2, 4, 6, 7 + step 3; not step 5 (6-monthly).
  const tracker = page.getByTestId("tracker");
  await expect(tracker.locator("li > span:last-child")).toHaveText(["Prepare & parts", "Lock-out", "Filter & oil", "Grease & inspect", "Restart & test", "Parts & close"]);
  await expect(page.getByTestId("next-step")).toHaveText("Finish the checklist to continue");
  await expect(page.getByTestId("next-step")).toBeDisabled();
  // Any step opens: step 3 has the filter questions, the 500 h top-up and not the 2,000 h oil change.
  await tracker.getByRole("button", { name: "Step 3: Filter & oil" }).click();
  await expect(page.getByTestId("step-card")).toContainText("Change the return filter and sample the oil");
  await expect(page.getByTestId("step-card")).toContainText("Oil topped up");
  await expect(page.getByTestId("step-card")).not.toContainText("Full oil change");
  await expect(page.getByTestId("step-checklist").locator("li")).toHaveCount(5);
  const kit = page.getByTestId("parts-kit");
  await expect(kit.locator("li")).toHaveCount(4);
  await expect(page.getByTestId("kit-1")).toContainText("Return filter HF-R-25 · 1");
  await expect(page.getByTestId("kit-4").getByTestId("kit-status")).toHaveText("step 4");
});

test("a whole PM ticket on a line: weekly steps, the station row, every answer, close sets the next due date", async ({ page }) => {
  // The second technician's own ticket (PM-2052, AL-2 weekly weld PM due today), so the first one's numbers stay.
  await signInAs(page, "maintenance_technician2", "/signin");
  await page.waitForURL(/\/maintenance\/technician$/);
  await page.goto("/maintenance/technician/pm/pm-demo-2052");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Assembly line AL-2 (Rear floor) · Weekly weld PM");
  const tracker = page.getByTestId("tracker");
  // Applies to: weekly = steps 1, 3, 4, 7.
  await expect(tracker.locator("li > span:last-child")).toHaveText(["Prepare & lock-out", "ST-20 Spot weld 1", "ST-30 Spot weld 2", "Test welds & close"]);
  await expect(page.getByTestId("ticket-sub")).toContainText("5 stations");
  const READING: [RegExp, string][] = [[/water flow/i, "7.5"], [/gun force/i, "3.2"]];
  for (let i = 1; i <= 4; i++) {
    const card = page.getByTestId("step-card");
    if (i === 2) {
      // The station row: ST-20 here, ST-10 not on a weekly PM.
      await expect(card.getByTestId("station-ST-20")).toHaveAttribute("aria-current", "step");
      await expect(card.getByTestId("station-ST-10")).toBeDisabled();
      await expect(card).not.toContainText("calibration certificate");
    }
    const questions = card.locator("[data-testid^=question-]");
    const n = await questions.count();
    for (let j = 0; j < n; j++) {
      const q = questions.nth(j);
      const input = q.getByRole("textbox");
      if (await input.count()) {
        const label = (await input.getAttribute("aria-label")) ?? "";
        await input.fill(READING.find(([re]) => re.test(label))?.[1] ?? "1");
        await input.press("Enter");
      } else {
        await q.getByRole("button").first().click();
      }
      await expect(q).toHaveAttribute("data-answered", "true");
    }
    if (i < 4) {
      await page.getByTestId("next-step").click();
      await expect(page.getByTestId("step-of")).toHaveText(`Step ${i + 1} of 4 · click any step to open it`);
    }
  }
  // The kit parts of the weld steps were counted as used on Next.
  await expect(page.getByTestId("kit-1").getByTestId("kit-status")).toHaveText("used");
  await expect(page.getByTestId("kit-3").getByTestId("kit-status")).toHaveText("spare");
  await page.getByTestId("close-ticket").click();
  await expect(page).toHaveURL(/\/maintenance\/technician\/pm(\?|$)/);
  await expect(page.getByTestId("closed-notice")).toContainText(/^PM-\d+ closed · next due \w{3} \d{1,2} \w{3}$/);
  await expect(page.getByTestId("closed-notice")).toContainText("PM-2052 closed");
  // The next weekly ticket is due in 7 days: in Coming up.
  const next = page.getByTestId("pm-coming").filter({ hasText: "Assembly line AL-2 (Rear floor)" });
  await expect(next.getByTestId("days")).toHaveText("7");
});

test("PdM ticket HU-2 pump vibration: trend chart, 5 steps, Next locked, pause keeps answers", async ({ page }) => {
  await signInAs(page, "maintenance_technician", "/signin");
  await page.waitForURL(/\/maintenance\/technician$/);
  await page.goto("/maintenance/technician/pdm");
  const alarm = page.getByTestId("pdm-col-alarm").getByTestId("pdm-open");
  await expect(alarm.getByTestId("ticket-no")).toHaveText(["PDM-311", "PDM-309"]);
  await expect(alarm.first().getByTestId("levels")).toHaveText("Warning 4.5 · alarm 7.1 mm/s");
  // Screen 01: 2 alarms, 5 warnings, 7 closed in the last 30 days (8 once the close test below has run).
  await expect(page.getByTestId("pdm-col-warning").getByTestId("ticket-no")).toHaveText(["PDM-307", "PDM-305", "PDM-304", "PDM-302", "PDM-300"]);
  await expect(page.getByTestId("pdm-col-closed").getByTestId("column-count")).toHaveText(/^[78]$/);
  await expect(page.locator('[data-testid=pdm-closed][data-ticket="pdm-demo-296"]')).toContainText("Kinked hose replaced · 7.6 L/min");
  await expect(page.getByTestId("page-sub")).toContainText("5 machines: HU-1, HU-2, HU-3, AL-1, AL-2");
  // The level bar: normal, warning, alarm left to right; flipped for cooling water flow (alarm when below).
  await expect(alarm.first().getByTestId("level-bar")).toHaveAttribute("data-low", "false");
  await expect(alarm.first().getByTestId("level-label")).toHaveText(["Normal", "Warning", "Alarm"]);
  await expect(alarm.first().getByTestId("level-number")).toHaveText(["4.5", "7.1"]);
  await expect(alarm.nth(1).getByTestId("level-bar")).toHaveAttribute("data-low", "true");
  await expect(alarm.nth(1).getByTestId("level-label")).toHaveText(["Alarm", "Warning", "Normal"]);
  await expect(alarm.first().getByTestId("sparkline")).toHaveCount(0);
  // The rings: every alarm closed within 24 h and warning within 7 days (one more once the close test has run).
  await expect(page.getByTestId("kpi-on-time").getByTestId("kpi-count")).toHaveText(/^(7 of 7|8 of 8)$/);
  await expect(page.getByTestId("kpi-on-time")).toHaveAttribute("data-tone", "green");
  await expect(page.getByTestId("kpi-compliance").getByTestId("kpi-count")).toHaveText(/^(6 of 7|7 of 8)$/);
  await expect(alarm.nth(1).getByTestId("machine")).toHaveText("Assembly line AL-1 (Body side) · ST-30 gun R31");
  await expect(alarm.nth(1).getByTestId("levels")).toHaveText("Warning below 6 · alarm below 4 L/min");
  await alarm.first().getByTestId("open-ticket-button").click();
  await expect(page).toHaveURL(/\/maintenance\/technician\/pdm\/pdm-demo-311$/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Hydraulic press HU-2 (Cold press 2) · Pump vibration high");
  await expect(page.getByTestId("ticket-eyebrow")).toContainText("alarm");
  await expect(page.getByTestId("ticket-sub")).toContainText("Sensor VIB-HU2-P1 on main pump bearing · now 7.4 mm/s · checksheet PDM-HU-VIB rev A");
  await expect(page.getByTestId("trend-levels")).toHaveText("amber = warning 4.5 · red = alarm 7.1 mm/s");
  await expect(page.getByTestId("trend-chart").getByTestId("sparkline")).toBeVisible();
  const tracker = page.getByTestId("tracker");
  await expect(tracker.locator("li > span:last-child")).toHaveText(["Confirm the reading", "Make safe", "Inspect & find cause", "Fix or plan the repair", "Verify & close"]);
  await expect(page.getByTestId("next-step")).toHaveText("Finish the checklist to continue");
  await expect(page.getByTestId("stations")).toHaveCount(0);
  // Step 3 has the checksheet's questions.
  await tracker.getByRole("button", { name: "Step 3: Inspect & find cause" }).click();
  await expect(page.getByTestId("step-card")).toContainText("Find why the pump is vibrating");
  await expect(page.getByTestId("step-checklist").locator("li")).toContainText(["Coupling insert", "Alignment", "Mounting bolts", "Strainer & oil", "Bearing noise"]);
  // An answer, then pause: the answer is kept.
  await page.getByTestId("question-3.1").getByRole("button", { name: "Worn" }).click();
  await expect(page.getByTestId("pdm-status")).toHaveText("In progress");
  await page.getByTestId("pause").click();
  await expect(page.getByTestId("paused")).toBeVisible();
  await page.reload();
  await expect(page.getByTestId("pdm-status")).toHaveText("Paused");
  await page.getByTestId("tracker").getByRole("button", { name: "Step 3: Inspect & find cause" }).click();
  await expect(page.getByTestId("question-3.1").getByRole("button", { name: "Worn" })).toHaveAttribute("aria-pressed", "true");
  await page.getByTestId("resume").click();
  await expect(page.getByTestId("pdm-status")).toHaveText("In progress");
});

test("a whole PdM ticket on a line: station row, step 5 back in range, cause, close goes back to the list", async ({ page }) => {
  // The second technician's own ticket (PDM-312, AL-2 ST-20 gun R22 cooling water, warning).
  await signInAs(page, "maintenance_technician2", "/signin");
  await page.waitForURL(/\/maintenance\/technician$/);
  await page.goto("/maintenance/technician/pdm/pdm-demo-312");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Assembly line AL-2 (Rear floor) · ST-20 gun R22 · Cooling water flow low");
  await expect(page.getByTestId("station-ST-20")).toHaveText("ST-20 · R22");
  await expect(page.getByTestId("station-ST-20")).toHaveAttribute("aria-current", "true");
  for (let i = 1; i <= 5; i++) {
    const card = page.getByTestId("step-card");
    const questions = card.locator("[data-testid^=question-]");
    const n = await questions.count();
    for (let j = 0; j < n; j++) {
      const q = questions.nth(j);
      const input = q.getByRole("textbox");
      if (await input.count()) {
        // Step 5's flow first stays low: the ticket cannot close until it is back above 6.5 L/min.
        await input.fill(i === 5 ? "5" : "7");
        await input.press("Enter");
      } else {
        await q.getByRole("button").first().click();
      }
      await expect(q).toHaveAttribute("data-answered", "true");
    }
    if (i < 5) {
      await page.getByTestId("next-step").click();
      await expect(page.getByTestId("step-of")).toHaveText(`Step ${i + 1} of 5 · click any step to open it`);
    }
  }
  await expect(page.getByTestId("close-ticket")).toHaveText("Flow after is not back in range yet");
  await expect(page.getByTestId("not-in-range")).toBeVisible();
  const flow = page.getByTestId("question-5.2").getByRole("textbox");
  await flow.fill("7.6");
  await flow.press("Enter");
  await expect(page.getByTestId("close-ticket")).toHaveText("Write the cause and what was done");
  await page.getByLabel("Cause found").fill("Kinked hose");
  await page.getByLabel("What was done").fill("Kinked hose replaced · 7.6 L/min");
  await page.getByLabel("What was done").press("Tab");
  await expect(page.getByTestId("close-ticket")).toHaveText("Close ticket ✓");
  await page.getByTestId("close-ticket").click();
  await expect(page).toHaveURL(/\/maintenance\/technician\/pdm(\?|$)/);
  await expect(page.getByTestId("closed-notice")).toHaveText("PDM-312 closed");
  const closed = page.locator('[data-testid=pdm-closed][data-ticket="pdm-demo-312"]');
  await expect(closed).toContainText("Kinked hose replaced · 7.6 L/min");
});

test("TPM with no open tickets: the empty state, and no TPM badge", async ({ page }) => {
  // The admin has no TPM tickets of their own, and their Show demo data switch is OFF: no demo closed tickets either.
  await signInAs(page, "admin", "/signin");
  await expect(page).toHaveURL(/\/quality\/technician$/);
  await page.goto("/maintenance/technician/tpm");
  await expect(page.getByTestId("no-open-tickets")).toContainText("No open TPM tickets.");
  await expect(page.getByTestId("open-count")).toHaveText("0 open");
  await expect(page.getByTestId("badge-tpm")).toHaveCount(0);
  await expect(page.getByTestId("no-closed-tickets")).toBeVisible();
  await expect(page.getByText("Demo data", { exact: true })).toHaveCount(0);
});

/** A 1 × 1 PNG, as a photo from the camera. */
const PHOTO = { name: "hose.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64") };

test("a whole TPM ticket: the PDF checks, SAFETY stops, a leak with photo and tag, a repair ticket, pause, close", async ({ page }) => {
  await signInAs(page, "maintenance_technician2", "/signin");
  await expect(page).toHaveURL(/\/maintenance\/technician$/);
  await page.goto("/maintenance/technician/tpm");
  await page.getByTestId("open-ticket-button").click();
  await expect(page).toHaveURL(/\/maintenance\/technician\/tpm\/tpm-demo-1185$/);
  await expect(page.getByRole("heading", { name: "Hydraulic press HU-2 (Cold press 2) · Daily TPM" })).toBeVisible();
  await expect(page.getByTestId("ticket-sub")).toHaveText("Press shop · 7 steps · 4 lock-out points · guide TPM-HU-2 rev B");
  await expect(page.getByTestId("tpm-status")).toHaveText("Not started");
  await expect(page.getByTestId("glasses")).toContainText("Glasses not connected");

  const q = (id: string) => page.getByTestId(`question-${id}`);
  const pick = (id: string, answer: string) => q(id).getByRole("button", { name: answer, exact: true }).click();
  const read = async (id: string, value: string) => {
    await q(id).getByRole("textbox").fill(value);
    await q(id).getByRole("textbox").press("Enter");
  };
  const next = page.getByTestId("next-step");
  const at = (n: number) => expect(page.getByTestId("step-of")).toHaveText(`Step ${n} of 7 · click any step to open it`);

  // Step 1: 5 checks from the PDF, 4 marked SAFETY. A SAFETY "No" stops the step.
  await at(1);
  await expect(page.getByTestId("step-card").locator("li[data-testid^=question-]")).toHaveCount(5);
  await expect(page.getByTestId("step-card").getByTestId("safety")).toHaveCount(4);
  await expect(next).toBeDisabled();
  await expect(next).toHaveText("Finish the checklist to continue");
  await pick("1.1", "No");
  await expect(q("1.1").getByTestId("safety-stop")).toBeVisible();
  await expect(page.getByTestId("tpm-status")).toHaveText("In progress");
  for (const id of ["1.1", "1.2", "1.3", "1.4", "1.5"]) await pick(id, "Yes");
  await expect(page.getByTestId("checklist-count")).toHaveText("5 of 5");
  await next.click();

  // Step 2: lock-out; the accumulator must read 0 bar.
  await at(2);
  for (const id of ["2.1", "2.2", "2.4", "2.5"]) await pick(id, "Yes");
  await read("2.3", "5");
  await expect(q("2.3").getByTestId("safety-stop")).toBeVisible();
  await expect(next).toBeDisabled();
  await read("2.3", "0");
  await expect(next).toHaveText("Next step →");
  await next.click();

  // Step 3: a leak asks for a photo and adds a tag.
  await at(3);
  await pick("3.1", "Done");
  await pick("3.2", "Done");
  await pick("3.3", "Leak found");
  await pick("3.4", "Yes");
  await pick("3.5", "No");
  const editor = page.getByTestId("tag-editor-3.3");
  await expect(editor).toContainText("A photo is needed for this finding.");
  await expect(next).toBeDisabled();
  await editor.getByLabel("What was found and where").fill("Oil weeping at hose H-7");
  await editor.getByLabel("What was found and where").blur();
  await editor.getByTestId("tag-photo-input").setInputFiles(PHOTO);
  await expect(editor.getByTestId("tag-photo")).toHaveCount(1);
  await expect(next).toBeEnabled();
  await next.click();
  await at(4);

  // Pause, leave, come back: the ticket continues where it stopped, with the answers kept.
  await page.getByRole("button", { name: "Pause" }).click();
  await expect(page.getByTestId("paused")).toContainText("Paused at step 4");
  await page.reload();
  await expect(page.getByTestId("paused")).toBeVisible();
  await at(4);
  await expect(page.getByTestId("tracker-step-3")).toHaveAttribute("data-done", "true");
  await page.getByTestId("paused").getByRole("button", { name: "Continue" }).click();
  await expect(page.getByTestId("tpm-status")).toHaveText("In progress");

  // Step 4: hydraulic checks; tank temperature limit 20–55 °C.
  await pick("4.1", "Between min and max");
  await pick("4.2", "Clear amber");
  await pick("4.3", "Green");
  await read("4.4", "31");
  await expect(q("4.4")).toContainText("limit 20–55 °C");
  await pick("4.5", "Yes");
  await next.click();

  await at(5);
  await pick("5.1", "Done");
  await pick("5.2", "OK");
  await pick("5.3", "Yes");
  await pick("5.4", "Done");
  await next.click();

  await at(6);
  await pick("6.1", "Yes");
  await pick("6.2", "Yes");
  await read("6.3", "180");
  for (const id of ["6.4", "6.5", "6.6"]) await pick(id, "Pass");
  await pick("6.7", "No");
  await next.click();

  // Step 7: the tag, a repair ticket for it, then close. No signature.
  await at(7);
  await expect(page.getByTestId("tag-1")).toContainText("Tag 1 · Red · Oil weeping at hose H-7");
  await expect(page.getByTestId("tag-1")).toContainText("Found in step 3 · 1 photo");
  for (const id of ["7.1", "7.2", "7.3", "7.4"]) await pick(id, "Yes");
  const close = page.getByTestId("close-ticket");
  await expect(close).toHaveText("Create a repair ticket for each red tag");
  await page.getByTestId("create-repair-1").click();
  await expect(page.getByTestId("repair-no-1")).toHaveText(/^BR-\d{4}$/);
  const br = (await page.getByTestId("repair-no-1").textContent())!;
  await expect(close).toHaveText("Close ticket ✓");
  await close.click();

  // Straight back to the TPM page: a message, the ticket first in Past tickets, and no TPM badge any more.
  await expect(page).toHaveURL(/\/maintenance\/technician\/tpm$/);
  await expect(page.getByTestId("closed-notice")).toHaveText("TPM-1185 closed");
  await expect(page.getByTestId("closed-ticket").first()).toHaveAttribute("data-ticket", "tpm-demo-1185");
  await expect(page.getByTestId("no-open-tickets")).toBeVisible();
  const nav = page.getByRole("navigation", { name: "Main" }).filter({ visible: true });
  await expect(nav.getByTestId("badge-tpm")).toHaveCount(0);
  await page.goto("/maintenance/technician/tpm/tpm-demo-1185");
  await expect(page.getByTestId("tpm-status")).toHaveText("Closed");
  await expect(page.getByTestId("ticket-closed")).toBeVisible();

  // The repair ticket is in their Breakdown queue.
  await page.goto("/maintenance/technician");
  const ticket = page.getByTestId("ticket").filter({ hasText: br });
  await expect(ticket.getByTestId("ticket-machine")).toHaveText("HU-2");
  await expect(ticket.getByTestId("ticket-fault")).toHaveText("TPM · TPM tag");
  await expect(ticket.getByTestId("repair-status")).toHaveText("Not started");
});

/** The signed-in person's box: on Maintenance Technician pages it is in the profile menu, opened first. */
async function userBox(page: Page) {
  const box = page.getByTestId("signed-in-user").filter({ visible: true });
  const button = page.getByTestId("profile-button").filter({ visible: true });
  await button.or(box).first().waitFor();
  if (!(await box.count())) await button.click();
  return box;
}

test("Show demo data: OFF hides the demo tickets, ON shows them with Reset demo; saved per person", async ({ page }) => {
  // Only this test signs in as the third technician; their switch starts OFF.
  await signInAs(page, "maintenance_technician3", "/signin");
  await expect(page).toHaveURL(/\/maintenance\/technician$/);
  await expect((await userBox(page)).getByTestId("demo-switch")).toHaveAttribute("aria-checked", "false");
  await expect((await userBox(page)).getByTestId("reset-demo")).toHaveCount(0);
  await page.goto("/maintenance/technician/tpm");
  await expect(page.getByTestId("no-closed-tickets")).toBeVisible();
  await expect(page.getByTestId("closed-count")).toHaveText("0 closed");
  // The rings count nothing: "0 of 0" on a grey ring.
  for (const k of ["kpi-completed", "kpi-on-time", "kpi-compliance"]) {
    await expect(page.getByTestId(k).getByTestId("kpi-count")).toHaveText("0 of 0");
    await expect(page.getByTestId(k)).toHaveAttribute("data-tone", "none");
  }
  await expect(page.getByText("Demo data", { exact: true })).toHaveCount(0);

  // ON: the demo tickets show, with the label, and Reset demo is there.
  await (await userBox(page)).getByTestId("demo-switch").click();
  await expect(page.getByTestId("closed-count")).toHaveText(/^6[01] closed/);
  await expect(page.getByText("Demo data", { exact: true })).toBeVisible();
  await expect((await userBox(page)).getByTestId("reset-demo")).toBeVisible();
  // Saved: still ON after a reload.
  await page.reload();
  await expect((await userBox(page)).getByTestId("demo-switch")).toHaveAttribute("aria-checked", "true");
  await expect(page.getByTestId("closed-ticket").first()).toBeVisible();
  // Reset demo asks first; Cancel changes nothing.
  let asked = "";
  page.once("dialog", (d) => {
    asked = d.message();
    void d.dismiss();
  });
  await (await userBox(page)).getByTestId("reset-demo").click();
  await expect.poll(() => asked).toBe("Reset all demo tickets to the start?");
  await expect(page.getByTestId("closed-count")).toHaveText(/^6[01] closed/);

  // OFF again: the empty states.
  await (await userBox(page)).getByTestId("demo-switch").click();
  await expect(page.getByTestId("no-closed-tickets")).toBeVisible();
  await expect((await userBox(page)).getByTestId("reset-demo")).toHaveCount(0);
});

test("the Show demo data switch is in every role's user box", async ({ page }) => {
  await signInAs(page, "quality_technician", "/signin");
  await expect(page).toHaveURL(/\/quality\/technician$/);
  await expect((await userBox(page)).getByTestId("demo-switch")).toHaveAttribute("aria-checked", "false");
});
