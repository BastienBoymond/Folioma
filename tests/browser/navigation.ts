import { expect, type Page } from "@playwright/test";

export async function navigateDashboard(page: Page, name: string) {
  await expect(page.locator(".dashboard-shell")).toBeVisible();
  const menu = page.getByRole("button", { name: "Ouvrir le menu", exact: true });
  if (await menu.isVisible()) await menu.click();
  await page.getByRole("button", { name, exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Navigation", exact: true })).toHaveCount(0);
}
