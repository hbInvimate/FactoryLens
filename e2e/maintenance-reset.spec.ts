// The Show demo data switch with Reset TPM demo and Reset demo. These change the switch of the demo technician and
// delete and re-add the demo tickets every other maintenance test reads, so they run after the rest (the
// "maint-reset" project in playwright.config.ts), one at a time.
import { expect, test, type Page } from "@playwright/test";
import { signInAs } from "./auth-helpers";

test.use({ storageState: { cookies: [], origins: [] } });
test.describe.configure({ mode: "serial" });

/** The signed-in person's box: on Maintenance Technician pages it is in the profile menu, opened first. */
async function userBox(page: Page) {
  const box = page.getByTestId("signed-in-user").filter({ visible: true });
  const button = page.getByTestId("profile-button").filter({ visible: true });
  await button.or(box).first().waitFor();
  if (!(await box.count())) await button.click();
  return box;
}
const nav = (page: Page) => page.getByRole("navigation", { name: "Main" }).filter({ visible: true });
const ticket1184 = (page: Page) => page.locator('[data-testid=open-ticket][data-ticket="tpm-demo-1184"]');

test("Show demo data OFF hides every demo ticket, ON shows them, and Reset TPM demo reopens TPM-1184", async ({ page, context }) => {
  await signInAs(page, "maintenance_technician", "/signin");
  await expect(page).toHaveURL(/\/maintenance\/technician$/);
  // Start TPM-1184 with one answer.
  const res = await context.request.post("/api/maintenance/tpm/tpm-demo-1184", { data: { type: "answer", step: 1, question: 1, value: "Yes", number: null } });
  expect(res.ok()).toBe(true);
  expect((await res.json()).status).toBe("in_progress");

  // OFF: no demo tickets, label, Reset TPM demo or badges, on the TPM page and the Breakdown repair home.
  await page.goto("/maintenance/technician/tpm");
  await expect((await userBox(page)).getByTestId("demo-switch")).toHaveAttribute("aria-checked", "true");
  await (await userBox(page)).getByTestId("demo-switch").click();
  await expect((await userBox(page)).getByTestId("demo-switch")).toHaveAttribute("aria-checked", "false");
  await expect(page.getByTestId("no-open-tickets")).toBeVisible();
  await expect(page.getByTestId("no-closed-tickets")).toBeVisible();
  await expect(page.getByText("Demo data", { exact: true })).toHaveCount(0);
  await expect(page.getByTestId("reset-tpm-demo")).toHaveCount(0);
  await expect(nav(page).getByTestId("badge-tpm")).toHaveCount(0);
  await expect(nav(page).getByTestId("badge-breakdown")).toHaveCount(0);
  await nav(page).getByRole("link", { name: "Breakdown repair" }).click();
  await expect(page).toHaveURL(/\/maintenance\/technician$/);
  await expect(page.getByTestId("no-tickets")).toBeVisible();
  await expect((await userBox(page)).getByTestId("demo-switch")).toHaveAttribute("aria-checked", "false");

  // ON: the demo tickets, the label and Reset TPM demo are back.
  await (await userBox(page)).getByTestId("demo-switch").click();
  await expect(page.getByTestId("ticket").first()).toBeVisible();
  await expect(nav(page).getByTestId("badge-tpm")).toHaveText("4");
  await nav(page).getByRole("link", { name: "Total productive maintenance (TPM)" }).click();
  await expect(page).toHaveURL(/\/maintenance\/technician\/tpm$/);
  await expect(page.getByText("Demo data", { exact: true })).toBeVisible();
  await expect(ticket1184(page)).toHaveAttribute("data-status", "in_progress");

  // Reset TPM demo: asks, then TPM-1184 is open again from the start.
  let asked = "";
  page.once("dialog", (d) => {
    asked = d.message();
    void d.accept();
  });
  await page.getByTestId("reset-tpm-demo").click();
  await expect.poll(() => asked).toBe("Reset TPM demo tickets?");
  await expect(ticket1184(page)).toHaveAttribute("data-status", "not_started");
  await expect(page.getByTestId("open-ticket").getByTestId("ticket-no")).toHaveText(["TPM-1184", "TPM-1183", "TPM-1182", "TPM-1181"]);
  await expect(page.getByTestId("closed-count")).toHaveText("60 closed · scroll for more");
  const view = await (await context.request.get("/api/maintenance/tpm/tpm-demo-1184")).json();
  expect(view.status).toBe("not_started");
  expect(Object.keys(view.answers)).toHaveLength(0);
});

test("Reset demo in the user box puts every demo ticket back to the start", async ({ page, context }) => {
  await signInAs(page, "maintenance_technician", "/signin");
  await expect(page).toHaveURL(/\/maintenance\/technician$/);
  const res = await context.request.post("/api/maintenance/tpm/tpm-demo-1184", { data: { type: "answer", step: 1, question: 1, value: "Yes", number: null } });
  expect(res.ok()).toBe(true);
  await page.goto("/maintenance/technician/tpm");
  await expect(ticket1184(page)).toHaveAttribute("data-status", "in_progress");
  page.once("dialog", (d) => void d.accept());
  await (await userBox(page)).getByTestId("reset-demo").click();
  await expect(ticket1184(page)).toHaveAttribute("data-status", "not_started");
  await expect(page.getByTestId("closed-count")).toHaveText("60 closed · scroll for more");
  await expect(nav(page).getByTestId("badge-tpm")).toHaveText("4");
  await expect(nav(page).getByTestId("badge-breakdown")).toHaveText("3");
  await page.goto("/maintenance/technician");
  await expect(page.getByTestId("ticket").getByTestId("ticket-no")).toHaveText(["WO-DEMO-002", "WO-DEMO-004", "WO-DEMO-003"]);
});

test("the demo switch and the lists agree after navigating with the side panel", async ({ page }) => {
  // The third technician: switch starts OFF, and only the demo switch tests use it.
  await signInAs(page, "maintenance_technician3", "/signin");
  await expect(page).toHaveURL(/\/maintenance\/technician$/);
  const side = nav(page);
  // Let the side panel prefetch the TPM page while OFF.
  await side.getByRole("link", { name: "Total productive maintenance (TPM)" }).hover();
  await page.waitForTimeout(1500);
  await (await userBox(page)).getByTestId("demo-switch").click();
  await expect((await userBox(page)).getByTestId("demo-switch")).toHaveAttribute("aria-checked", "true");
  await page.waitForTimeout(1500);
  await side.getByRole("link", { name: "Total productive maintenance (TPM)" }).click();
  await expect(page).toHaveURL(/\/maintenance\/technician\/tpm$/);
  await expect(page.getByTestId("closed-count").filter({ visible: true })).toHaveText(/^6[01] closed/);
  await expect((await userBox(page)).getByTestId("demo-switch")).toHaveAttribute("aria-checked", "true");
  // OFF on the TPM page, then back to Breakdown repair and TPM again: OFF everywhere.
  await (await userBox(page)).getByTestId("demo-switch").click();
  await expect(page.getByTestId("no-closed-tickets").filter({ visible: true })).toBeVisible();
  await side.getByRole("link", { name: "Breakdown repair" }).click();
  await expect(page).toHaveURL(/\/maintenance\/technician$/);
  await expect((await userBox(page)).getByTestId("demo-switch")).toHaveAttribute("aria-checked", "false");
  await side.getByRole("link", { name: "Total productive maintenance (TPM)" }).click();
  await expect(page).toHaveURL(/\/maintenance\/technician\/tpm$/);
  await expect((await userBox(page)).getByTestId("demo-switch")).toHaveAttribute("aria-checked", "false");
  await expect(page.getByTestId("no-closed-tickets").filter({ visible: true })).toBeVisible();
  await expect(page.getByText("Demo data", { exact: true }).filter({ visible: true })).toHaveCount(0);
});
