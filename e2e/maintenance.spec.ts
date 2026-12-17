// Maintenance: signing in at the one sign-in page, the roles kept apart from Quality, and the "Coming soon" pages.
import { expect, test, type Page } from "@playwright/test";
import { signInAs, testUser } from "./auth-helpers";

test.use({ storageState: { cookies: [], origins: [] } });

test("each Maintenance role signs in to its own home", async ({ page, context }) => {
  await signInAs(page, "maintenance_technician", "/signin");
  await expect(page).toHaveURL(/\/maintenance\/technician$/);
  await expect(page.getByTestId("signed-in-user")).toContainText(testUser("maintenance_technician").name);
  await context.clearCookies();

  await signInAs(page, "maintenance_supervisor", "/signin");
  await expect(page).toHaveURL(/\/maintenance\/supervisor$/);
  await context.clearCookies();

  await signInAs(page, "reliability_engineer", "/signin");
  await expect(page).toHaveURL(/\/maintenance\/reliability$/);
  await expect(page.getByTestId("reliability-placeholder")).toBeVisible();
});

const TYPE_TITLES = {
  breakdown: "Breakdown repair",
  tpm: "Total productive maintenance (TPM)",
  predictive: "Predictive maintenance",
  preventive: "Preventive maintenance",
} as const;

test("the Maintenance Engineer lands on the Dashboard: Breakdown repair picked, the Quality Engineer's screens under each card and tab", async ({ page }) => {
  await signInAs(page, "maintenance_engineer", "/signin");
  await expect(page).toHaveURL(/localhost:\d+\/maintenance\/engineer$/);
  const shown = (id: string) => page.getByTestId(id).filter({ visible: true });
  // The Quality Engineer's Dashboard under the cards.
  await expect(shown("insight-dashboard").getByRole("heading", { name: "Dashboard", exact: true })).toBeVisible();
  await expect(shown("insight-dashboard").getByTestId("dashboard-sub")).toBeVisible();
  const cards = page.getByTestId("type-cards");
  await expect(cards.getByRole("link")).toHaveText([/Breakdown repair/, /Total productive maintenance \(TPM\)/, /Predictive maintenance/, /Preventive maintenance/]);
  await expect(page.getByTestId("type-card-breakdown")).toHaveAttribute("aria-current", "page");
  for (const slug of ["tpm", "predictive", "preventive", "breakdown"] as const) {
    await page.getByTestId(`type-card-${slug}`).filter({ visible: true }).click();
    await expect(page).toHaveURL(slug === "breakdown" ? /\/maintenance\/engineer$/ : new RegExp(`/maintenance/engineer\\?type=${slug}$`));
    await expect(shown(`type-card-${slug}`)).toHaveAttribute("aria-current", "page");
    await expect(shown("insight-dashboard").getByTestId("dashboard-sub")).toBeVisible();
    // The picked type itself under the cards: its name and six numbers.
    await expect(shown(`type-section-${slug}`).getByTestId("type-title")).toHaveText(TYPE_TITLES[slug]);
    await expect(shown(`tiles-${slug}`).getByTestId("tile")).toHaveCount(6);
  }
  // Its links stay on the Maintenance pages and keep the type.
  await page.getByTestId("type-card-tpm").filter({ visible: true }).click();
  await expect(page).toHaveURL(/\/maintenance\/engineer\?type=tpm$/);
  await expect(shown("update-sop-button")).toHaveAttribute("href", /^\/maintenance\/engineer\/update-sop\?type=tpm&station=/);
  // The side panel: no cost centers, the four pages for the picked type.
  const nav = page.getByRole("navigation", { name: "Main" }).filter({ visible: true });
  await expect(nav.getByTestId("insight-nav").getByRole("link")).toHaveText(["Dashboard", "Update SOP", "SOP history", "Measurements"]);
  await expect(nav.getByTestId("cost-centers")).toHaveCount(0);
  // No headings in the side panel: no type name over the four pages, no "Your pages".
  await expect(nav.locator("p", { hasText: /^(Total productive maintenance \(TPM\)|Breakdown repair|Your pages)$/ })).toHaveCount(0);
  await nav.getByRole("link", { name: "SOP history" }).click();
  await expect(page).toHaveURL(/\/maintenance\/engineer\/sop\?type=tpm$/);
  const tabs = page.getByRole("navigation", { name: "Pick a type" }).filter({ visible: true });
  await expect(tabs.getByRole("link")).toHaveText(["Breakdown", "TPM", "Predictive", "Preventive"]);
  await expect(tabs.getByRole("link", { name: "TPM", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(shown("crumb-type")).toHaveText("TPM");
  await expect(shown("insight-sop").getByRole("heading", { name: "SOP history", exact: true })).toBeVisible();
  await expect(shown("type-section-tpm").getByTestId("type-title")).toHaveText(TYPE_TITLES.tpm);
  await tabs.getByRole("link", { name: "Preventive", exact: true }).click();
  await expect(page).toHaveURL(/\/maintenance\/engineer\/sop\?type=preventive$/);
  await expect(shown("type-section-preventive").getByTestId("type-title")).toHaveText(TYPE_TITLES.preventive);
  for (const [label, path] of [["Update SOP", "update-sop"], ["Measurements", "measurements"]] as const) {
    await nav.getByRole("link", { name: label }).click();
    await expect(page).toHaveURL(new RegExp(`/maintenance/engineer/${path}\\?type=preventive$`));
    await expect(shown(`insight-${path}`).getByRole("heading", { name: label, exact: true })).toBeVisible();
  }
  // A filter on the Measurements screen stays on this page and keeps the type.
  await shown("measurement-filters").getByLabel("Shift").selectOption("B");
  await expect(page).toHaveURL(/\/maintenance\/engineer\/measurements\?type=preventive&.*shift=B/);
  await expect(tabs.getByRole("link", { name: "Preventive", exact: true })).toHaveAttribute("aria-current", "page");
  // The old per-type pages open the Dashboard on that type.
  await page.goto("/maintenance/engineer/tpm");
  await expect(page).toHaveURL(/\/maintenance\/engineer\?type=tpm$/);
  await expect(page.getByTestId("signed-in-user").filter({ visible: true })).toContainText("Maintenance Engineer");
});

test("the Maintenance Engineer stays out of the other roles' pages and the Quality Engineer's", async ({ page, context }) => {
  await signInAs(page, "maintenance_engineer", "/signin");
  await expect(page).toHaveURL(/localhost:\d+\/maintenance\/engineer$/);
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

test("every Maintenance role has Dashboard, Update SOP, SOP history and Measurements for the picked type", async ({ page, context }) => {
  for (const [who, base] of [["maintenance_technician", "/maintenance/technician"], ["maintenance_supervisor", "/maintenance/supervisor"], ["reliability_engineer", "/maintenance/reliability"]] as const) {
    await signInAs(page, who, "/signin");
    await expect(page).toHaveURL(new RegExp(`${base}$`));
    const nav = page.getByRole("navigation", { name: "Main" }).filter({ visible: true });
    await expect(nav.getByTestId("insight-nav").getByRole("link")).toHaveText(["Dashboard", "Update SOP", "SOP history", "Measurements"]);
    await nav.getByTestId("insight-nav").getByRole("link", { name: "Dashboard" }).click();
    await expect(page).toHaveURL(new RegExp(`${base}/dashboard$`));
    await expect(page.getByTestId("type-card-breakdown")).toHaveAttribute("aria-current", "page");
    await expect(page.getByTestId("insight-dashboard").filter({ visible: true }).getByTestId("dashboard-sub")).toBeVisible();
    await page.getByTestId("type-card-tpm").click();
    await expect(page).toHaveURL(new RegExp(`${base}/dashboard\\?type=tpm$`));
    await expect(page.getByTestId("insight-dashboard").filter({ visible: true }).getByTestId("dashboard-sub")).toBeVisible();
    await nav.getByRole("link", { name: "Measurements" }).click();
    await expect(page).toHaveURL(new RegExp(`${base}/measurements\\?type=tpm$`));
    await expect(page.getByTestId("insight-measurements").filter({ visible: true }).getByTestId("measurement-filters")).toBeVisible();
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

test("signed out, Maintenance pages go to the one sign-in and come back after it", async ({ page }) => {
  await page.goto("/maintenance/supervisor");
  await expect(page).toHaveURL(/\/signin\?next=%2Fmaintenance%2Fsupervisor$/);
  await signInAs(page, "maintenance_supervisor", "/signin");
  await expect(page).toHaveURL(/localhost:\d+\/maintenance\/supervisor$/);
});

test("the technician's work pages switch types with tabs in the header; Preventive maintenance opens Coming soon", async ({ page }) => {
  await signInAs(page, "maintenance_technician", "/signin");
  await expect(page).toHaveURL(/\/maintenance\/technician$/);
  const nav = page.getByRole("navigation", { name: "Main" }).filter({ visible: true });
  // No cost centers in the side panel: the types are the tabs in the header. One Repairs item, no Past repairs.
  await expect(nav.getByTestId("cost-centers")).toHaveCount(0);
  await expect(nav.getByRole("link", { name: "Spare parts & MRO inventory" })).toHaveCount(0);
  await expect(nav.getByRole("link", { name: "Repairs", exact: true })).toHaveCount(1);
  await expect(nav.getByRole("link", { name: "Past repairs" })).toHaveCount(0);
  // The Repairs page has no type tabs; the TPM and Coming soon pages do.
  const tabs = page.getByRole("navigation", { name: "Pick a type" }).filter({ visible: true });
  await expect(page.getByTestId("type-header")).toHaveCount(0);
  await page.goto("/maintenance/technician/tpm");
  await expect(tabs.getByRole("link")).toHaveText([/^Breakdown/, /^TPM/, /^Predictive/, /^Preventive/]);
  await expect(tabs.getByRole("link", { name: "TPM" })).toHaveAttribute("aria-current", "page");
  await tabs.getByRole("link", { name: "Breakdown" }).click();
  await expect(page).toHaveURL(/\/maintenance\/technician$/);
  await expect(page.getByTestId("type-header").filter({ visible: true })).toHaveCount(0);
  await page.goto("/maintenance/technician/soon/spare-parts");
  await expect(page.getByTestId("coming-soon").filter({ visible: true })).toContainText("Spare parts & MRO inventory is coming soon");
  await page.goto("/maintenance/technician/tpm");
  await tabs.getByRole("link", { name: "Preventive" }).click();
  await expect(page.getByTestId("coming-soon").filter({ visible: true })).toContainText("Preventive maintenance is coming soon");
  await expect(tabs.getByRole("link", { name: "Preventive" })).toHaveAttribute("aria-current", "page");
  await tabs.getByRole("link", { name: "Breakdown" }).click();
  await expect(page).toHaveURL(/\/maintenance\/technician$/);
  await page.goto("/maintenance/technician/soon/not-a-page");
  await expect(page.getByText(/could not be found|not found/i).first()).toBeVisible();
});

test("TPM: closed tickets on the left, the technician's open tickets on the right, badges on the type tabs", async ({ page }) => {
  await signInAs(page, "maintenance_technician", "/signin");
  await expect(page).toHaveURL(/\/maintenance\/technician$/);
  await page.goto("/maintenance/technician/tpm");
  const nav = page.getByRole("navigation", { name: "Pick a type" }).filter({ visible: true });
  await expect(nav.getByTestId("badge-tpm")).toHaveText("4");
  await expect(nav.getByTestId("badge-predictive")).toHaveCount(0);
  await expect(nav.getByTestId("badge-preventive")).toHaveCount(0);
  await expect(nav.getByRole("link", { name: "TPM" })).toHaveAttribute("aria-current", "page");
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
  const nav = page.getByRole("navigation", { name: "Pick a type" }).filter({ visible: true });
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

const userBox = (page: Page) => page.getByTestId("signed-in-user").filter({ visible: true });

test("Show demo data: OFF hides the demo tickets, ON shows them with Reset demo; saved per person", async ({ page }) => {
  // Only this test signs in as the third technician; their switch starts OFF.
  await signInAs(page, "maintenance_technician3", "/signin");
  await expect(page).toHaveURL(/\/maintenance\/technician$/);
  await expect(userBox(page).getByTestId("demo-switch")).toHaveAttribute("aria-checked", "false");
  await expect(userBox(page).getByTestId("reset-demo")).toHaveCount(0);
  await page.goto("/maintenance/technician/tpm");
  await expect(page.getByTestId("no-closed-tickets")).toBeVisible();
  await expect(page.getByTestId("closed-count")).toHaveText("0 closed");
  await expect(page.getByText("Demo data", { exact: true })).toHaveCount(0);

  // ON: the demo tickets show, with the label, and Reset demo is there.
  await userBox(page).getByTestId("demo-switch").click();
  await expect(page.getByTestId("closed-count")).toHaveText(/^6[01] closed/);
  await expect(page.getByText("Demo data", { exact: true })).toBeVisible();
  await expect(userBox(page).getByTestId("reset-demo")).toBeVisible();
  // Saved: still ON after a reload.
  await page.reload();
  await expect(userBox(page).getByTestId("demo-switch")).toHaveAttribute("aria-checked", "true");
  await expect(page.getByTestId("closed-ticket").first()).toBeVisible();
  // Reset demo asks first; Cancel changes nothing.
  let asked = "";
  page.once("dialog", (d) => {
    asked = d.message();
    void d.dismiss();
  });
  await userBox(page).getByTestId("reset-demo").click();
  await expect.poll(() => asked).toBe("Reset all demo tickets to the start?");
  await expect(page.getByTestId("closed-count")).toHaveText(/^6[01] closed/);

  // OFF again: the empty states.
  await userBox(page).getByTestId("demo-switch").click();
  await expect(page.getByTestId("no-closed-tickets")).toBeVisible();
  await expect(userBox(page).getByTestId("reset-demo")).toHaveCount(0);
});

test("the Show demo data switch is in every role's user box", async ({ page }) => {
  await signInAs(page, "quality_technician", "/signin");
  await expect(page).toHaveURL(/\/quality\/technician$/);
  await expect(userBox(page).getByTestId("demo-switch")).toHaveAttribute("aria-checked", "false");
});
