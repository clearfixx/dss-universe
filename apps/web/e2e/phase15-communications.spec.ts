import { expect, test } from "@playwright/test";

test("private communications and inbox require sign-in", async ({ page }) => {
  for (const path of ["/notifications", "/messages", "/messages/new"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login\?returnTo=/);
  }
});

test("private communications redirect on a narrow viewport", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/messages");
  await expect(page).toHaveURL(/\/login\?returnTo=/);
  await expect(page.locator("body")).toHaveJSProperty("scrollWidth", 375);
});
