import { expect, test } from "@playwright/test";

test("Research Lab exposes an accessible public catalog and search on desktop", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/research");
  await expect(
    page.getByRole("heading", { name: "Бібліотека досліджень" }),
  ).toBeVisible();
  await expect(
    page.getByRole("search", { name: "Пошук Research Lab" }),
  ).toBeVisible();
  await page
    .getByRole("textbox", { name: "Пошук у Research Lab" })
    .fill("дослідження");
  await page.getByRole("button", { name: "Пошук" }).click();
  await expect(page).toHaveURL(/\/research\?q=/);
  await expect(
    page.getByRole("heading", { name: /Результати для/ }),
  ).toBeVisible();
});

test("Research Lab stays usable on a narrow viewport", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/research");
  await expect(
    page.getByRole("heading", { name: "Бібліотека досліджень" }),
  ).toBeVisible();
  await expect(
    page.getByRole("textbox", { name: "Пошук у Research Lab" }),
  ).toBeVisible();
  await expect(page.locator("body")).toHaveJSProperty("scrollWidth", 375);
});

test("private Research Lab workflows redirect guests to sign in", async ({
  page,
}) => {
  for (const path of [
    "/research/new",
    "/research/drafts",
    "/research/review",
  ]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login\?returnTo=/);
    expect(new URL(page.url()).searchParams.get("returnTo")).toBe(path);
  }
});
