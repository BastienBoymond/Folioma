import { test, expect, type Page } from "@playwright/test";

test.use({ hasTouch: true });

const screens = [
  { width: 320, height: 640 }, { width: 390, height: 844 }, { width: 430, height: 932 },
  { width: 768, height: 1024 }, { width: 1024, height: 768 }, { width: 1440, height: 1000 },
  { width: 844, height: 390 },
];
const REGISTER = "https://app.folioma.com/register";
const LOGIN = "https://app.folioma.com/login";
const PREMIUM = "https://app.folioma.com/pricing";
const copy = {
  fr: { cta: "Commencer gratuitement", menu: "Ouvrir le menu", login: "Se connecter", history: "Historique", english: "English" },
  en: { cta: "Get started free", menu: "Open menu", login: "Log in", history: "History", english: "English" },
};

async function overflowing(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    document.querySelectorAll("body *").forEach((el) => {
      if (el.closest(".ticker__viewport, .hero__chips, .hist-demo__legend")) return;
      const rect = el.getBoundingClientRect();
      if (rect.width > 40 && (rect.right > window.innerWidth + 1 || rect.left < -1)) out.push(`${el.tagName.toLowerCase()}.${[...el.classList].join(".")}`);
    });
    return [...new Set(out)].slice(0, 10);
  });
}

async function open(page: Page, path: string) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("https://app.folioma.com/**", (route) => route.fulfill({ contentType: "text/html", body: "<title>app</title><h1>app</h1>" }));
  await page.goto(path);
  await page.waitForTimeout(1200);
  return errors;
}

for (const locale of ["fr", "en"] as const) for (const screen of screens) {
  test(`home /${locale} at ${screen.width}x${screen.height}`, async ({ page, browserName }) => {
    const t = copy[locale];
    await page.setViewportSize(screen);
    const errors = await open(page, `/${locale}`);
    expect(await overflowing(page)).toEqual([]);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const hero = page.locator(".hero").getByRole("link", { name: t.cta });
    await expect(hero).toBeVisible();
    await expect(hero).toHaveAttribute("href", REGISTER);
    expect((await hero.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    const links = await page.locator('a[href^="https://app.folioma.com"]').evaluateAll((all) =>
      all.map((a) => ({ href: a.getAttribute("href"), cta: (a as HTMLElement).dataset.cta, target: a.getAttribute("target") })));
    expect(links.length).toBeGreaterThan(3);
    for (const link of links) {
      expect(link.target).toBeNull();
      expect(link.cta).toBeTruthy();
      expect(link.href).toBe(link.cta === "login" ? LOGIN : link.cta === "pricing_premium" ? PREMIUM : REGISTER);
    }
    expect(await page.locator(".hero .treemap-cell").count()).toBeGreaterThanOrEqual(8);
    if (screen.width < 1024) {
      const menu = page.getByRole("button", { name: t.menu, exact: true });
      await expect(menu).toHaveAttribute("aria-expanded", "false");
      await menu.tap();
      await expect(menu).toHaveAttribute("aria-expanded", "true");
      const drawer = page.getByRole("dialog", { name: "Navigation" });
      await expect(drawer.getByRole("link", { name: t.login })).toHaveAttribute("href", LOGIN);
      await expect(drawer.getByRole("link", { name: t.cta })).toHaveAttribute("href", REGISTER);
      await page.keyboard.press("Escape");
      await expect(drawer).toHaveCount(0);
      await expect(menu).toHaveAttribute("aria-expanded", "false");
      expect(await page.evaluate(() => document.body.style.overflow)).toBe("");
    }
    const sticky = page.locator(".sticky-cta");
    await expect(sticky).toBeHidden();
    if (screen.width < 768 && screen.height > 500) {
      await page.locator("#features").evaluate((el) => el.scrollIntoView({ behavior: "instant", block: "start" }));
      await expect(sticky).toBeVisible();
      const stickyCta = sticky.getByRole("link", { name: t.cta });
      await expect(stickyCta).toHaveAttribute("href", REGISTER);
      expect((await stickyCta.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await page.locator("footer").evaluate((el) => el.scrollIntoView({ behavior: "instant", block: "end" }));
      await expect(sticky).toBeHidden();
    }
    await page.locator("#demo").evaluate((el) => el.scrollIntoView({ behavior: "instant", block: "start" }));
    await expect(page.getByRole("tab", { name: t.history })).toBeVisible();
    expect(await page.locator("#demo .treemap-cell").count()).toBeGreaterThanOrEqual(8);
    await page.locator("#demo .treemap-cell").nth(1).tap();
    await expect(page.locator(".treemap__detail")).toBeVisible();
    await page.getByRole("tab", { name: t.history }).tap();
    await expect(page.getByRole("tab", { name: t.history })).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("tabpanel")).toContainText("1M");
    const question = page.locator("#faq summary").first();
    await question.scrollIntoViewIfNeeded();
    await expect(page.locator("#faq details[open]")).toHaveCount(0);
    await question.tap();
    await expect(page.locator("#faq details[open]")).toHaveCount(1);
    expect(await overflowing(page)).toEqual([]);
    if ([390, 1440].includes(screen.width))
      await page.screenshot({ path: `.context/vitrine-${browserName}-${screen.width}-${locale}.png`, fullPage: true, animations: "disabled" });
    expect(errors).toEqual([]);
  });
}

test("reduced motion shows every section immediately", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await open(page, "/fr");
  for (const id of ["features", "demo", "pricing", "faq"]) {
    await page.locator(`#${id}`).evaluate((el) => el.scrollIntoView({ behavior: "instant", block: "start" }));
    await page.waitForTimeout(300);
  }
  const hidden = await page.locator("[data-reveal]").evaluateAll((els) => els.filter((el) => getComputedStyle(el).opacity === "0").length);
  expect(hidden).toBe(0);
  await expect(page.locator(".hero .treemap-cell").first()).toBeVisible();
});

test("secondary pages keep a register CTA, no overflow and a language twin", async ({ page }) => {
  for (const [path, twin] of [["/fr/fonctionnalites", "/en/features"], ["/fr/faq", "/en/faq"], ["/fr/guide", "/en/guide"], ["/fr/confidentialite", "/en/privacy"]]) {
    for (const width of [320, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await open(page, path);
      expect(await overflowing(page)).toEqual([]);
      if (!path.includes("confidentialite")) await expect(page.locator('a[data-cta="page_cta"]').first()).toHaveAttribute("href", REGISTER);
    }
    await page.getByRole("link", { name: "English", exact: true }).first().click();
    await expect(page).toHaveURL(new RegExp(`${twin}$`));
  }
});

test("section links from another page land on the home anchor", async ({ page }) => {
  await open(page, "/fr/faq");
  await page.locator("header").getByRole("link", { name: "Démo", exact: true }).click();
  await expect(page).toHaveURL(/\/fr#demo$/);
  await expect(page.locator("#demo")).toBeInViewport();
});

test("keyboard reaches the navbar CTA within a few tabs", async ({ page, browserName }) => {
  test.skip(browserName === "webkit", "Safari only tabs through links with the Option modifier.");
  await open(page, "/fr");
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press("Tab");
    if (await page.locator(".navbar__cta").evaluate((el) => el === document.activeElement)) return;
  }
  throw new Error("navbar CTA not reachable within 12 tabs");
});
