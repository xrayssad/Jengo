import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { PLANS_ON, signIn, start } from "./helpers";

/** Posting a plan needs no designer profile. Runs against the local seed backend only. */
test.describe("Ramani posting without a designer profile", () => {
  test.skip(!PLANS_ON, "Ramani is off in this build");
  test.beforeEach(async ({ page }) => signIn(page, "demo-buyer", "Neema Mteja"));

  const field = (page: Page, label: string | RegExp) => page.locator(".wizard-field", { has: page.locator(".wizard-label", { hasText: label }) }).first();
  const next = async (page: Page) => {
    await page.getByRole("button", { name: /^(Next|Endelea)$/ }).click();
    await page.waitForTimeout(900);
  };

  test("+ -> Ramani opens the optional seller step; locked levels explain themselves", async ({ page }) => {
    await start(page, "/weka-tangazo");
    await page.locator(".wizard-cat", { hasText: /House plans|Ramani/ }).click();
    await expect(page).toHaveURL(/\/plans\/new$/);
    await expect(page.getByText(/Who are you\? \(optional\)|Wewe ni nani\? \(hiari\)/).first()).toBeVisible();
    const levels = page.locator(".plan-readiness .wizard-cat");
    await expect(levels.nth(0)).toBeEnabled();
    await expect(levels.nth(1)).toBeDisabled();
    await expect(levels.nth(1)).toContainText(/registration number|namba ya usajili/i);
    await expect(levels.nth(2)).toContainText(/verified by an admin|uliohakikiwa na admin/i);
    await expect(page.getByRole("button", { name: /^(Next|Endelea)$/ })).toBeEnabled();
    await expect(field(page, /Name shown on the plan|Jina litakaloonekana/).locator("input")).toHaveValue("Neema Mteja");
  });

  test("a user without a profile posts and publishes a concept plan", async ({ page }) => {
    await start(page, "/plans/new");
    await page.getByRole("button", { name: /^(Skip this step|Ruka hatua hii)$/ }).click();
    await field(page, "Plan title").locator("input").fill("Nyumba ya familia vyumba 2");
    await field(page, "Description").locator("textarea").fill("Nyumba ndogo ya familia, vyumba viwili, sebule na jiko.");
    await field(page, "Style").locator(".filter-chip").first().click();
    for (const [label, value] of [["Floors", "1"], ["Bedrooms", "2"], ["Bathrooms", "1"], ["Built-up area", "70"]]) {
      await field(page, label).locator("input").fill(value);
    }
    const fp = field(page, "Footprint").locator("input");
    await fp.nth(0).fill("10");
    await fp.nth(1).fill("7");
    await next(page);
    await field(page, "Cover render").locator("input[type=file]").setInputFiles(path.join(__dirname, "cover.png"));
    await page.waitForTimeout(2500);
    await next(page);
    await field(page, "What is included").locator(".filter-chip").first().click();
    await field(page, "Package name").locator("input").fill("Seti ya msingi");
    await field(page, "Price (TSh)").locator("input").fill("90000");
    await field(page, /^Licence$/).locator(".filter-chip").first().click();
    await next(page);
    for (const box of await page.locator(".wizard-pane input[type=checkbox]").all()) await box.check();
    await next(page);
    await page.getByRole("button", { name: /^(Publish|Chapisha)$/ }).click();
    await expect(page.getByText(/Plan published|Ramani imechapishwa/)).toBeVisible();
    await expect(page.getByRole("link", { name: /Advertise as a designer|Jitangaze kama mbunifu/ })).toHaveCount(0);
    await expect(page.locator("a[href='/designers/me']")).toHaveCount(0);
    await page.getByRole("button", { name: /^(View plan|Angalia ramani)$/ }).click();
    await expect(page).toHaveURL(/\/plans\/[0-9a-f-]{36}$/);
    await expect(page.locator(".seller-card")).toContainText("Neema Mteja");
    await expect(page.locator("a.seller-card")).toHaveCount(0);
    await start(page, "/plans/mine");
    await expect(page.getByText("Nyumba ya familia vyumba 2").first()).toBeVisible();
  });
});
