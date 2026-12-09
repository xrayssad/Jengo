import { expect, test } from "@playwright/test";
import { PLANS_ON, goBack, openPlansFromHome, pathOf, settle, signIn, start, storedSections, tapTab } from "./helpers";

/**
 * The only fallback destination is /home. Leaving a section must never land on /plans
 * unless the user is going back inside the Ramani flow they opened.
 */
test.describe("navigation falls back to Home", () => {
  test.skip(!PLANS_ON, "Ramani is off in this build");
  test.beforeEach(async ({ page }) => signIn(page));

  test("Home -> Ramani tile -> back returns Home", async ({ page }) => {
    await start(page, "/home");
    await openPlansFromHome(page);
    await goBack(page);
    expect(pathOf(page)).toBe("/home");
  });

  for (const target of ["/profile", "/messages", "/reels"] as const) {
    test(`Home -> Ramani -> bottom nav ${target} -> Home tab lands on /home`, async ({ page }) => {
      await start(page, "/home");
      await openPlansFromHome(page);
      await tapTab(page, target);
      await expect(page).toHaveURL(new RegExp(`${target}$`));
      await tapTab(page, "/home");
      await expect(page).toHaveURL(/\/home$/);
    });
  }

  test("Home -> Ramani -> Profile tab -> back goes Home, not /plans", async ({ page }) => {
    await start(page, "/home");
    await openPlansFromHome(page);
    await tapTab(page, "/profile");
    await goBack(page);
    expect(pathOf(page)).toBe("/home");
  });

  test("Home -> + -> Ramani opens the wizard; closing it returns to the opener with a clean URL", async ({ page }) => {
    await start(page, "/home");
    await page.locator("a.nav-add").click();
    await expect(page).toHaveURL(/\/weka-tangazo$/);
    await page.locator(".wizard-cat", { hasText: /House plans|Ramani/ }).click();
    await expect(page).toHaveURL(/\/plans\/new$/);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.getByRole("button", { name: /^(Back|Rudi)$/ }).first().click();
    await expect(page).toHaveURL(/\/weka-tangazo$/);
    expect(new URL(page.url()).search).toBe("");
    await page.getByRole("button", { name: /^(Back|Rudi)$/ }).first().click();
    await expect(page).toHaveURL(/\/home$/);
  });

  test("Home -> drawer -> Ramani -> drawer -> Messages -> back goes Home", async ({ page }) => {
    await start(page, "/home");
    await page.locator(".menu-btn").first().click();
    await page.locator("a.drawer-row[href='/plans']").click();
    await expect(page).toHaveURL(/\/plans$/);
    // /plans has no menu button; the drawer also opens with the edge swipe, which fires this event.
    await page.evaluate(() => window.dispatchEvent(new Event("jengo-drawer-open")));
    await page.locator("a.drawer-row[href='/messages']").first().click();
    await expect(page).toHaveURL(/\/messages$/);
    await goBack(page);
    expect(pathOf(page)).toBe("/home");
  });

  test("Search -> Ramani chip -> back returns to the search", async ({ page }) => {
    await start(page, "/search?q=ramani");
    await page.locator("a.filter-chip", { hasText: /House plans|Ramani/ }).click();
    await expect(page).toHaveURL(/\/plans\?q=ramani$/);
    await goBack(page);
    await expect(page).toHaveURL(/\/search\?q=ramani$/);
    await tapTab(page, "/home");
    await expect(page).toHaveURL(/\/home$/);
  });

  test("reload on /plans, then Home tab goes to /home", async ({ page }) => {
    await start(page, "/plans");
    await page.reload();
    await settle(page);
    await tapTab(page, "/profile");
    await tapTab(page, "/home");
    await expect(page).toHaveURL(/\/home$/);
  });

  test("open a plan, back returns to the list, back again returns Home", async ({ page }) => {
    await start(page, "/home");
    await openPlansFromHome(page);
    await page.locator("a[href^='/plans/']").filter({ has: page.locator("img") }).first().click();
    await expect(page).toHaveURL(/\/plans\/[0-9a-f-]{36}$/);
    await page.getByRole("button", { name: /^(Back|Rudi)$/ }).first().click();
    await expect(page).toHaveURL(/\/plans$/);
    await goBack(page);
    expect(pathOf(page)).toBe("/home");
  });

  test("installed-app start: a fresh launch opens /home even after visiting Ramani", async ({ page, context }) => {
    await start(page, "/home");
    await openPlansFromHome(page);
    const fresh = await context.newPage();
    await fresh.goto("/home");
    await settle(fresh);
    await expect(fresh).toHaveURL(/\/home$/);
    await tapTab(fresh, "/profile");
    await tapTab(fresh, "/home");
    await expect(fresh).toHaveURL(/\/home$/);
  });

  test("no 'last section' is stored anywhere", async ({ page }) => {
    await start(page, "/home");
    await openPlansFromHome(page);
    await tapTab(page, "/profile");
    expect(await storedSections(page)).toEqual([]);
  });
});

test.describe("login return", () => {
  test.skip(!PLANS_ON, "Ramani is off in this build");

  test("a guest is sent to login; the saved return is the wizard itself and Home stays Home", async ({ page }) => {
    await page.goto("/plans/new");
    await expect(page).toHaveURL(/\/login/);
    const saved = await page.evaluate(() => sessionStorage.getItem("jengo_return"));
    expect(saved).toBe("/plans/new");
    await page.evaluate(() => {
      localStorage.setItem("jengo_token", "demo-buyer");
      localStorage.setItem("jengo_user", JSON.stringify({ user_id: "demo-buyer", access_token: "demo-buyer", full_name: "Neema Mteja", username: "neema" }));
    });
    await page.goto(saved || "/home");
    await settle(page);
    await expect(page).toHaveURL(/\/plans\/new$/);
    await expect(page.locator(".wizard-page")).toBeVisible();
  });
});

test.describe("root tabs use replace semantics", () => {
  test.beforeEach(async ({ page }) => signIn(page));

  test("back from a root tab other than Home goes Home", async ({ page }) => {
    await start(page, "/home");
    await tapTab(page, "/profile");
    await tapTab(page, "/messages");
    await tapTab(page, "/reels");
    await goBack(page);
    expect(pathOf(page)).toBe("/home");
  });

  test("tapping the active tab keeps the page and scrolls to top", async ({ page }) => {
    await start(page, "/home");
    await page.evaluate(() => window.scrollTo(0, 900));
    await page.waitForTimeout(300);
    await page.locator("nav.bottom-nav").evaluate((n) => n.classList.remove("is-tucked"));
    await tapTab(page, "/home");
    await expect(page).toHaveURL(/\/home$/);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThan(20);
  });
});
