import { expect, type Page } from "@playwright/test";

export const PLANS_ON = process.env.E2E_PLANS !== "off";

/** Signs in a demo user of the local seed backend (never a real account). */
export async function signIn(page: Page, uid = "demo-buyer", name = "Neema Mteja") {
  await page.addInitScript(([u, n]) => {
    if (sessionStorage.getItem("e2e_signed_out") === "1") return;
    if (!localStorage.getItem("jengo_token")) {
      localStorage.setItem("jengo_token", u);
      localStorage.setItem("jengo_user", JSON.stringify({ user_id: u, access_token: u, full_name: n, username: u }));
    }
  }, [uid, name]);
}

/** Loads a page and gets past the intro and the install nudge. */
export async function start(page: Page, path: string) {
  await page.goto(path);
  await settle(page);
}

export async function settle(page: Page) {
  try {
    await page.getByRole("button", { name: /^(Skip|Ruka)$/ }).click({ timeout: 4000 });
  } catch {
    /* no intro */
  }
  await page.waitForTimeout(400);
  try {
    await page.getByRole("button", { name: /^(Not now|Si sasa)$/ }).click({ timeout: 600 });
  } catch {
    /* no nudge */
  }
}

export const tab = (page: Page, href: "/home" | "/reels" | "/messages" | "/profile") => page.locator(`nav.bottom-nav a[href="${href}"]`);

export async function tapTab(page: Page, href: "/home" | "/reels" | "/messages" | "/profile") {
  await tab(page, href).click();
  await page.waitForTimeout(700);
}

export async function goBack(page: Page) {
  await page.goBack();
  await page.waitForTimeout(800);
}

export async function openPlansFromHome(page: Page) {
  await page.locator(".cat-grid button", { hasText: /^(Plans|Ramani)$/ }).click();
  await expect(page).toHaveURL(/\/plans$/);
}

export function pathOf(page: Page) {
  const url = new URL(page.url());
  return url.pathname + url.search;
}

/** Nothing may remember "the last section" across navigations. */
export async function storedSections(page: Page) {
  return page.evaluate(() => {
    const out: string[] = [];
    for (const store of [localStorage, sessionStorage]) {
      for (let i = 0; i < store.length; i += 1) {
        const key = store.key(i) || "";
        const value = store.getItem(key) || "";
        if (/"\/plans|^\/plans/.test(value) && !/jengo_return/i.test(key)) out.push(key);
      }
    }
    return out;
  });
}
