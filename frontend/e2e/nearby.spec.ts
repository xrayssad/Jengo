import { expect, test, type Page } from "@playwright/test";
import { start } from "./helpers";

/** Every backend call is answered here, so this spec needs only the frontend. */
const stay = (id: string, title: string, lat: number | null, lng: number | null) => ({
  id, title, lat, lng, category: "apartment_airbnb", status: "active", price: 80000, period: "usiku", images: [], city: "Zanzibar",
  location: "Zanzibar", owner_id: "o", owner_name: "Mwenyeji", views_count: 1, likes_count: 0, created_at: "2026-12-30T10:00:00Z", attributes: {},
});

async function mock(page: Page, items: ReturnType<typeof stay>[]) {
  await page.route(/127\.0\.0\.1:8000|onrender\.com/, (route) => {
    const path = new URL(route.request().url()).pathname;
    const one = items.find((item) => path === `/listings/${item.id}`);
    return route.fulfill({
      status: route.request().method() === "OPTIONS" ? 204 : 200,
      headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" },
      json: one || (path === "/listings" ? { items } : { items: [] }),
    });
  });
}

const town = stay("s1", "Chumba Stone Town", -6.1631, 39.1902);
const beach = stay("s2", "Nyumba Nungwi", -5.7272, 39.2992);
const unpinned = stay("s3", "Bila pini", null, null);
const card = (page: Page, id: string) => page.locator(`[data-listing-id="${id}"]`);

test("a guest filters stays by distance to the airport", async ({ page }) => {
  await mock(page, [town, beach, unpinned]);
  await start(page, "/airbnb");
  await expect(card(page, "s2")).toBeVisible();
  const chip = page.getByRole("button", { name: /^Airport (within|ndani)/ });
  await chip.click();
  await expect(card(page, "s1")).toBeVisible();
  await expect(card(page, "s2")).toHaveCount(0);
  await expect(card(page, "s3")).toHaveCount(0);
  if (process.env.E2E_SHOT) await page.screenshot({ path: `${process.env.E2E_SHOT}-feed.png` });
  await chip.click();
  await expect(card(page, "s3")).toBeVisible();
});

test("distance filters stay hidden while no listing has a pin", async ({ page }) => {
  await mock(page, [unpinned]);
  await start(page, "/airbnb");
  await expect(card(page, "s3")).toBeVisible();
  await expect(page.getByRole("button", { name: /10 km|5 km/ })).toHaveCount(0);
});

test("a stay lists nearby services without giving away the exact pin", async ({ page }) => {
  await mock(page, [town, unpinned]);
  await start(page, "/tangazo/s1");
  const nearby = page.locator(".nearby");
  await nearby.scrollIntoViewIfNeeded();
  await expect(nearby.locator("li")).toHaveCount(4);
  await expect(nearby).toContainText("Stone Town");
  await expect(nearby).toContainText("ZNZ");
  const links = await nearby.locator("a").evaluateAll((all) => all.map((a) => (a as HTMLAnchorElement).href));
  for (const link of links) expect(link).not.toContain("-6.1631");
  if (process.env.E2E_SHOT) await page.screenshot({ path: `${process.env.E2E_SHOT}-detail.png` });
  await page.goto("/tangazo/s3");
  await expect(page.getByRole("heading", { name: "Bila pini" })).toBeVisible();
  await expect(nearby).toHaveCount(0);
});

test("the posting form asks a host for a pin, then shows what guests will see", async ({ page }) => {
  await mock(page, []);
  for (const pinned of [false, true]) {
    await page.addInitScript((pin) => {
      localStorage.clear();
      localStorage.setItem("jengo_token", "a");
      localStorage.setItem("jengo_user", JSON.stringify({ user_id: "a", access_token: "a", username: "mwenyeji", full_name: "Mwenyeji" }));
      const place = { location: "Stone Town", city: "Zanzibar", lat: pin ? -6.1631 : null, lng: pin ? 39.1902 : null, location_source: "search", confirmed: true };
      localStorage.setItem("jengo_listing_draft", JSON.stringify({ step: 4, category: "apartment_airbnb", title: "Chumba", price: "80000", place }));
    }, pinned);
    await start(page, "/weka-tangazo");
    await page.getByRole("button", { name: /^(Continue|Endelea|Keep|Resume).*/ }).first().click();
    const tip = page.getByText(/Add a map pin and guests|Weka pini ya ramani ili wageni/);
    if (pinned) {
      await expect(page.locator(".nearby li")).toHaveCount(4);
      await expect(tip).toHaveCount(0);
      await page.locator(".nearby").scrollIntoViewIfNeeded();
      if (process.env.E2E_SHOT) await page.screenshot({ path: `${process.env.E2E_SHOT}-form.png` });
    } else {
      await expect(tip).toBeVisible();
      await expect(page.locator(".nearby")).toHaveCount(0);
    }
  }
});

test("an owner adds a pin to a published stay; visitors get an area link", async ({ page }) => {
  await mock(page, [unpinned, town]);
  await start(page, "/tangazo/s1");
  const maps = page.getByRole("link", { name: /^(Open in Maps|Fungua ramani)$/ });
  await expect(maps).toHaveAttribute("href", /map_action=map/);
  expect(await maps.getAttribute("href")).not.toContain("6.1631");
  await expect(page.locator('a[href^="/mypost/pin"]')).toHaveCount(0);

  let sent: unknown = null;
  await page.route(/\/listings\/s3\/pin$/, (route) => {
    const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    sent = route.request().postDataJSON();
    return route.fulfill({ headers, json: { ...unpinned, lat: -6.17, lng: 39.2 } });
  });
  await page.route(/\/api\/geo\/reverse/, (route) => route.fulfill({ json: { label: "Mkunazini, Zanzibar", names: [], city: "Zanzibar" } }));
  await page.route(/\/places?\b.*q=/, (route) => route.fulfill({
    headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" },
    json: { items: [{ label: "Mkunazini, Zanzibar", city: "Zanzibar", lat: -6.17, lng: 39.2, place_id: "" }] },
  }));
  await page.evaluate(() => {
    localStorage.setItem("jengo_token", "o");
    localStorage.setItem("jengo_user", JSON.stringify({ user_id: "o", access_token: "o", username: "mwenyeji", full_name: "Mwenyeji" }));
  });
  await start(page, "/tangazo/s3");
  await page.locator('a[href="/mypost/pin?id=s3"]').click();
  const save = page.getByRole("button", { name: /^(Save pin|Hifadhi pini)$/ });
  await expect(save).toBeDisabled();
  await page.locator("input.input-chocolate").fill("Mkunazini");
  await page.getByRole("button", { name: /^(Search|Tafuta)$/ }).click();
  await page.getByRole("button", { name: "Mkunazini, Zanzibar" }).click();
  await page.getByRole("button", { name: /^(Confirm location|Thibitisha.*)$/ }).click();
  await expect(page.locator(".nearby li")).toHaveCount(4);
  if (process.env.E2E_SHOT) await page.screenshot({ path: `${process.env.E2E_SHOT}-pin.png`, fullPage: true });
  await save.click();
  await expect(page).toHaveURL(/\/tangazo\/s3$/);
  expect(sent).toEqual({ lat: -6.17, lng: 39.2, show_exact: false });
});
