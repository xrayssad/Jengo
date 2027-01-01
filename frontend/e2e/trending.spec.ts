import { expect, test, type Page } from "@playwright/test";
import { start } from "./helpers";

/** Every backend call is answered here, so this spec needs only the frontend. */
const home = (id: string, title: string, city: string, viewers_7d?: number) => ({
  id, title, city, viewers_7d, category: "rooms-houses", status: "active", price: 250000, period: "mwezi", images: ["/icon-512.png"],
  location: city, owner_id: "o", owner_name: "Mwenye", views_count: 9, likes_count: 0, created_at: "2026-12-30T10:00:00Z", attributes: {},
});
const all = [home("t1", "Chumba Mbezi", "Dar es Salaam"), home("t2", "Nyumba Njiro", "Arusha"), home("t3", "Chumba Sinza", "Dar es Salaam")];

async function mock(page: Page, trending: unknown[] | null) {
  const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
  await page.route(/127\.0\.0\.1:8000|onrender\.com/, (route) => {
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    const path = new URL(route.request().url()).pathname;
    if (path === "/listings/trending") return trending ? route.fulfill({ headers, json: { items: trending } }) : route.fulfill({ status: 404, headers, json: { detail: "x" } });
    return route.fulfill({ headers, json: all.find((item) => path === `/listings/${item.id}`) || { items: path === "/listings" ? all : [] } });
  });
}

const rail = (page: Page) => page.getByRole("region", { name: /^(Trending|Yanayovuma)/ });

test("Home shows what people open this week, opens it, and comes back", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  await mock(page, [home("t2", "Nyumba Njiro", "Arusha", 12), home("t1", "Chumba Mbezi", "Dar es Salaam", 5)]);
  await start(page, "/home");
  await expect(rail(page).locator("article")).toHaveCount(2);
  await expect(rail(page).locator("article").first()).toContainText(/12/);
  await rail(page).scrollIntoViewIfNeeded();
  if (process.env.E2E_SHOT) await page.screenshot({ path: `${process.env.E2E_SHOT}-trending.png` });
  await rail(page).locator("article a.immerse-hit").first().click();
  await expect(page).toHaveURL(/\/tangazo\/t2\?from=trend$/);
  await page.goBack();
  await expect(rail(page).locator("article")).toHaveCount(2);

  await page.evaluate(() => window.dispatchEvent(new CustomEvent("jengo-region", { detail: "Arusha" })));
  await expect(rail(page).locator("article")).toHaveCount(1);
  await expect(rail(page)).toContainText("Arusha");
  expect(errors).toEqual([]);
});

test("one busy listing is not a trend, and a failure shows nothing", async ({ page }) => {
  await mock(page, [home("t2", "Nyumba Njiro", "Arusha", 12)]);
  await start(page, "/home");
  await expect(page.locator('[data-listing-id="t1"]').first()).toBeVisible();
  await expect(rail(page)).toHaveCount(0);
  await mock(page, null);
  await start(page, "/home");
  await expect(page.locator('[data-listing-id="t1"]').first()).toBeVisible();
  await expect(rail(page)).toHaveCount(0);
});
