import { expect, test } from "@playwright/test";

import { chooseLocale, expectLocale, FIXTURE, readFixture } from "./helpers";
import { runSeed } from "./db-seed";

// The Web caches a catalog for 60 s (LOCALIZATION_CACHE_TTL_MS). Waits exceed it.
const TTL_WAIT_MS = 70_000;

test.describe("live catalog changes without rebuild", () => {
  test.setTimeout(240_000);

  test.afterEach(() => {
    runSeed("seed");
    runSeed("en-active", "true");
  });

  test("a published English value changed in the API is visible after the cache TTL", async ({
    page,
  }) => {
    await page.goto(FIXTURE);
    await chooseLocale(page, "choose-en");
    await expectLocale(page, "en");
    runSeed(
      "set-en-role",
      "Role: {role, select, admin {Chief administrator} other {Member}}",
    );
    await page.waitForTimeout(TTL_WAIT_MS);
    await page.reload();
    await expect(page.getByTestId("server-role")).toHaveText(
      "Role: Chief administrator",
    );
  });

  test("deactivating English falls back to Ukrainian; the authoritative choice is refused at once", async ({
    page,
  }) => {
    await page.goto(FIXTURE);
    await chooseLocale(page, "choose-en");
    await expectLocale(page, "en");
    runSeed("en-active", "false");
    await page.getByTestId("choose-en").click();
    await expect(page.getByTestId("locale-result")).toHaveText(
      "error:not-active",
    );
    await page.waitForTimeout(TTL_WAIT_MS);
    await page.reload();
    expect((await readFixture(page)).lang).toBe("uk");
  });
});
