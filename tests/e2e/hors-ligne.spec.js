// Après une première visite, l'app doit marcher sans réseau (mode avion).
import { test, expect } from "@playwright/test";

test("l'app se recharge et se joue hors ligne", async ({ page, context }) => {
  await page.goto("/");
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForTimeout(500);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator("[data-go]")).toHaveCount(3);
  await page.click('[data-go="compo"]');
  await page.click("#cStart");
  await expect(page.locator("#cTeam")).not.toBeEmpty();
});
