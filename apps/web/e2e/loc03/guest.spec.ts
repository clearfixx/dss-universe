import { expect, test } from "@playwright/test";

import {
  chooseLocale,
  collectHydrationErrors,
  expectLocale,
  FIXTURE,
  readFixture,
} from "./helpers";

test.describe("guest scenarios", () => {
  test("default interface is Ukrainian and Ukrainian messages render with uk rules", async ({
    page,
  }) => {
    await page.goto(FIXTURE);
    const state = await readFixture(page);
    expect(state.lang).toBe("uk");
    expect(state.serverLocale).toBe("uk");
    expect(state.serverCount).toBe("Новин: 3 матеріали");
    expect(state.serverRole).toBe("Роль: Адміністратор");
    expect(state.serverTotal).toMatch(/^Всього 1\s234$/);
  });

  test("choosing English keeps the route, sets lang, formats English and uses the HttpOnly cookie", async ({
    page,
    context,
  }) => {
    await page.goto(FIXTURE);
    await chooseLocale(page, "choose-en");
    await expectLocale(page, "en");
    const state = await readFixture(page);
    expect(new URL(page.url()).pathname).toBe(FIXTURE);
    expect(state.lang).toBe("en");
    expect(state.serverLocale).toBe("en");
    // Ukrainian fallback under English page still uses Ukrainian plural rules.
    expect(state.serverCount).toBe("Новин: 3 матеріали");
    expect(state.serverRole).toBe("Role: Administrator");
    expect(state.serverTotal).toBe("Total 1,234");
    const cookie = (await context.cookies()).find(
      (item) => item.name === "dss_locale",
    );
    expect(cookie?.value).toBe("en");
    expect(cookie?.httpOnly).toBe(true);
  });

  test("the English choice survives reload", async ({ page }) => {
    await page.goto(FIXTURE);
    await chooseLocale(page, "choose-en");
    await expectLocale(page, "en");
    await page.reload();
    await expectLocale(page, "en");
  });

  test("a client ICU argument change re-formats the message", async ({
    page,
  }) => {
    await page.goto(FIXTURE);
    await chooseLocale(page, "choose-en");
    await expectLocale(page, "en");
    await page.getByTestId("count-input").fill("11");
    await expect(page.getByTestId("client-count")).toHaveText(
      "Новин: 11 матеріалів",
    );
    await page.getByTestId("count-input").fill("21");
    await expect(page.getByTestId("client-count")).toHaveText(
      "Новин: 21 матеріал",
    );
  });

  test("an inactive language is rejected and the cookie stays unchanged", async ({
    page,
    context,
  }) => {
    await page.goto(FIXTURE);
    await chooseLocale(page, "choose-en");
    await expectLocale(page, "en");
    await chooseLocale(page, "choose-de");
    await expect(page.getByTestId("locale-result")).toHaveText(
      "error:not-active",
    );
    expect((await readFixture(page)).lang).toBe("en");
    expect(
      (await context.cookies()).find((item) => item.name === "dss_locale")
        ?.value,
    ).toBe("en");
  });

  test("SSR and hydration produce no hydration errors", async ({ page }) => {
    const errors = collectHydrationErrors(page);
    await page.goto(FIXTURE);
    await chooseLocale(page, "choose-en");
    await expectLocale(page, "en");
    await page.reload();
    await expect(page.getByTestId("client-count")).toBeVisible();
    expect(errors).toEqual([]);
  });
});
