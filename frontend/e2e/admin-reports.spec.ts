import { expect, test, type Page } from "@playwright/test";
import { start } from "./helpers";

/** Every backend call is answered here, so this spec needs only the frontend. */
async function mock(page: Page, admin = true) {
  const sent: Record<string, string>[] = [];
  let open = true;
  const me = { user_id: "a", access_token: "a", username: "msimamizi", full_name: "Msimamizi", is_admin: admin, role: admin ? "admin" : "user" };
  await page.addInitScript((user) => {
    localStorage.setItem("jengo_token", "a");
    localStorage.setItem("jengo_user", JSON.stringify(user));
  }, me);
  const items = [
    {
      target_type: "listing", target_id: "l1", people: 3, reasons: { scam: 2, fake_photos: 1 }, latest_at: new Date().toISOString(),
      target: { title: "Chumba Mbezi", status: "rejected", owner: { id: "o", username: "mwenye", full_name: "Mwenye", status: "active", is_admin: false } },
      reports: [{ id: "r1", reason_code: "scam", note: "Aliomba pesa kwanza", reporter: "neema" }],
    },
    { target_type: "profile", target_id: "hayupo", people: 1, reasons: { impersonation: 1 }, target: null, reports: [] },
  ];
  await page.route(/127\.0\.0\.1:8000|onrender\.com/, async (route) => {
    const url = new URL(route.request().url());
    const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    let json: unknown = { items: [] };
    if (url.pathname === "/auth/me") json = me;
    if (url.pathname === "/admin/reports") json = { items: url.searchParams.get("status") === "open" && open ? items : [] };
    if (url.pathname === "/admin/reports/resolve") {
      sent.push(route.request().postDataJSON());
      open = false;
      json = { ok: true, closed: 3 };
    }
    return route.fulfill({ json, headers });
  });
  return sent;
}

test("an admin reviews and closes a report with a note", async ({ page }) => {
  const sent = await mock(page);
  await start(page, "/admin/reports");
  const card = page.locator("article", { hasText: "Chumba Mbezi" });
  await expect(card).toContainText("@mwenye");
  await expect(card).toContainText("Aliomba pesa kwanza");
  const restore = card.getByRole("button", { name: /Restore listing|Rudisha tangazo/ });
  await expect(restore).toBeDisabled();
  await expect(page.locator("article", { hasText: "hayupo" }).getByRole("button")).toHaveCount(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  if (process.env.E2E_SHOT) await page.screenshot({ path: process.env.E2E_SHOT });
  await card.getByRole("textbox").fill("Nimepiga simu, ni halali");
  await restore.click();
  await expect(page.getByRole("status").filter({ hasText: /Decision saved|Uamuzi umehifadhiwa/ })).toBeVisible();
  await expect(page.locator("article")).toHaveCount(0);
  expect(sent).toEqual([{ target_type: "listing", target_id: "l1", action: "restore", note: "Nimepiga simu, ni halali" }]);
});

test("new work raises the badge and a notice, without a reload", async ({ page }) => {
  await mock(page);
  let reports = 1;
  await page.route(/\/admin\/(inbox|stats)/, (route) => route.fulfill({
    headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" },
    json: route.request().url().includes("stats") ? { users: 1, listings: 1, bookings: 0, commission: 0 } : { counts: { verification: 0, reports, plans: null }, topic: "t" },
  }));
  await start(page, "/admin");
  const link = page.getByRole("link", { name: /^Reports/ });
  await expect(link).toContainText("1");
  await expect(page.getByRole("link", { name: /^Verification/ })).toHaveText("Verification");
  reports = 2;
  await page.evaluate(() => window.dispatchEvent(new Event("jengo-admin")));
  await expect(link).toContainText("2");
  await expect(page.locator(".undo-toast")).toContainText(/New report|Ripoti mpya/);
  if (process.env.E2E_SHOT) await page.screenshot({ path: process.env.E2E_SHOT });
  await page.locator(".undo-toast a").click();
  await expect(page).toHaveURL(/\/admin\/reports$/);
});

test("someone who is not an admin is sent away", async ({ page }) => {
  await mock(page, false);
  await page.goto("/admin/reports");
  await expect(page).toHaveURL(/\/home$/, { timeout: 20_000 });
});
