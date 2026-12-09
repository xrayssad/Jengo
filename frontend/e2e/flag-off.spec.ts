import { expect, test } from "@playwright/test";
import { PLANS_ON, signIn, start } from "./helpers";

/** Run with E2E_PLANS=off against a build made with NEXT_PUBLIC_PLANS_ENABLED=false. */
test.describe("Ramani switched off", () => {
  test.skip(PLANS_ON, "only for a build with Ramani off");
  test.beforeEach(async ({ page }) => signIn(page));

  for (const route of ["/plans", "/plans/new", "/plans/mine", "/plans/requests", "/designers", "/designers/me"]) {
    test(`${route} redirects Home`, async ({ page }) => {
      await page.goto(route);
      await expect(page).toHaveURL(/\/home$/);
    });
  }

  test("no Ramani card, tile or link anywhere", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    for (const route of ["/home", "/weka-tangazo", "/mypost", "/favorites", "/search?q=ramani", "/profile"]) {
      await start(page, route);
      await expect(page.locator(".ramani-link-card, a[href^='/plans'], a[href^='/designers']")).toHaveCount(0);
      await expect(page.locator(".wizard-cat", { hasText: /House plans|Ramani/ })).toHaveCount(0);
    }
    expect(errors).toEqual([]);
  });
});
