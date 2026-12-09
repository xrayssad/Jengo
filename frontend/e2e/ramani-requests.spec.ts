import { expect, test, type Page } from "@playwright/test";
import { PLANS_ON, signIn, start } from "./helpers";

/**
 * Custom requests without a designer profile. Runs against the local seed backend only:
 * demo-seller has one published plan and no profile, demo-new has no plans, and
 * demo-buyer owns an open request with two private attachments.
 */
const API = process.env.E2E_API_URL || "http://127.0.0.1:8000";
const PROMPTS = /Jitangaze|Advertise as a designer|List yourself as a designer|Tengeneza wasifu|Create (a|your) designer profile/i;
const bearer = (uid: string) => ({ Authorization: `Bearer ${uid}` });

/** The intro can replay on a full load; wait for the requests screen itself. */
async function openRequests(page: Page, path: string) {
  await start(page, path);
  await expect(page.getByRole("heading", { name: /^(Plan requests|Maombi ya ramani)$/ })).toBeVisible({ timeout: 20_000 });
}

async function noProfilePrompts(page: Page) {
  await expect(page.locator("a[href='/designers/me']")).toHaveCount(0);
  expect(await page.locator("main").first().innerText()).not.toMatch(PROMPTS);
}

test.describe("Ramani custom requests without a designer profile", () => {
  test.skip(!PLANS_ON, "Ramani is off in this build");
  test.describe.configure({ mode: "serial" });

  test("a seller with a published plan sees the brief but not the attachments", async ({ page }) => {
    await signIn(page, "demo-seller", "Juma Muuzaji");
    await openRequests(page, "/plans/requests?tab=inbox");
    const card = page.locator("article.seller-card", { hasText: "Bungalow ya kisasa" });
    await expect(card).toBeVisible();
    await expect(card).toContainText("Dar es Salaam");
    await expect(card).toContainText(/Viambatisho 2|2 attachment/);
    await expect(card.getByText(/mchoro_wa_kiwanja|hati_ya_kiwanja/)).toHaveCount(0);
    await noProfilePrompts(page);

    // The server refuses the file link too, not only the screen.
    const mine = await (await page.request.get(`${API}/plan-requests/mine`, { headers: bearer("demo-buyer") })).json();
    const req = mine.items.find((r: { style_notes: string }) => r.style_notes.includes("Bungalow"));
    for (const file of req.attachments) {
      const res = await page.request.post(`${API}/plan-requests/${req.id}/attachments/${file.id}/link`, { headers: bearer("demo-seller") });
      expect(res.status()).toBe(404);
    }
    const brief = await (await page.request.get(`${API}/plan-requests/${req.id}`, { headers: bearer("demo-seller") })).json();
    expect(brief.attachments).toEqual([]);

    await card.getByRole("button", { name: /^(Send a quote|Tuma bei)$/ }).click();
    const sheet = page.locator(".plan-form");
    await sheet.locator("input").nth(0).fill("450000");
    await sheet.locator("input").nth(1).fill("10");
    await sheet.locator("textarea").fill("Naweza kuanza wiki hii, ramani kamili ndani ya siku 10.");
    await sheet.getByRole("button", { name: /^(Send a quote|Tuma bei)$/ }).click();
    await expect(card).toContainText(/450,000|450000/);
  });

  test("the buyer sees the quote with the seller's account name and no profile link", async ({ page }) => {
    await signIn(page, "demo-buyer", "Neema Mteja");
    await openRequests(page, "/plans/requests");
    const quote = page.locator(".plan-quote", { hasText: "Juma Muuzaji" });
    await expect(quote).toBeVisible();
    await expect(quote.locator("a[href^='/designers/']")).toHaveCount(0);
    // The requester still opens their own files.
    await expect(page.getByText("mchoro_wa_kiwanja.jpg").first()).toBeVisible();
  });

  test("a user without a published plan gets the friendly message", async ({ page }) => {
    await signIn(page, "demo-new", "Rehema Mpya");
    await openRequests(page, "/plans/requests?tab=inbox");
    await expect(page.getByText(/Weka ramani yako ili uone maombi na utume bei|Post your plan to see requests and send quotes/)).toBeVisible();
    await expect(page.locator(".wizard-banner a[href='/plans/new']")).toBeVisible();
    await expect(page.locator("article.seller-card")).toHaveCount(0);
    const res = await page.request.post(`${API}/plan-requests/x/quotes`, { headers: bearer("demo-new"), data: { price: 1, days: 1, message: "hello" } });
    expect(res.status()).toBe(403);
  });

  test("no screen invites anyone to create a designer profile", async ({ page }) => {
    await signIn(page, "demo-seller", "Juma Muuzaji");
    const own = await (await page.request.get(`${API}/plans/mine`, { headers: bearer("demo-seller") })).json();
    const planId = own.items[0].id;
    for (const route of ["/profile", "/plans", "/plans/mine", `/plans/${planId}`, "/plans/requests?tab=inbox", "/designers", "/weka-tangazo", "/plans/new"]) {
      await start(page, route);
      await expect(page.locator("main").first()).not.toHaveText(/^\s*$/, { timeout: 20_000 });
      await page.waitForTimeout(600);
      await noProfilePrompts(page);
    }
  });

  for (const width of [360, 390, 430]) {
    for (const scheme of ["light", "dark"] as const) {
      test(`requests screens fit at ${width}px ${scheme}`, async ({ page }, info) => {
        await page.setViewportSize({ width, height: 860 });
        await page.emulateMedia({ colorScheme: scheme });
        for (const [uid, name] of [["demo-seller", "seller"], ["demo-new", "new"]] as const) {
          await page.context().clearCookies();
          await page.addInitScript(([u]) => {
            localStorage.setItem("jengo_token", u);
            localStorage.setItem("jengo_user", JSON.stringify({ user_id: u, access_token: u, full_name: u, username: u }));
          }, [uid]);
          await openRequests(page, "/plans/requests?tab=inbox");
          await expect(page.locator(name === "seller" ? "article.seller-card" : ".wizard-banner").first()).toBeVisible();
          await page.waitForTimeout(500);
          const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
          expect(overflow, `${uid} ${width} ${scheme}`).toBeLessThanOrEqual(1);
          await page.screenshot({ path: info.outputPath(`requests-${name}-${width}-${scheme}.png`), fullPage: false });
        }
      });
    }
  }
});
