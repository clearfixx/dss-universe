import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

export const FIXTURE = "/i18n-fixture";

/** Reads the fixture's visible state in one call. */
export async function readFixture(page: Page) {
  return page.evaluate(() => {
    const text = (id: string) =>
      document.querySelector(`[data-testid="${id}"]`)?.textContent ?? null;
    return {
      lang: document.documentElement.lang,
      serverLocale: text("server-locale"),
      serverCount: text("server-count"),
      serverRole: text("server-role"),
      serverTotal: text("server-total"),
      clientCount: text("client-count"),
      result: text("locale-result"),
    };
  });
}

/** Collects console errors that mention hydration, for the SSR/hydration check. */
export function collectHydrationErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error" && /hydrat/i.test(message.text()))
      errors.push(message.text());
  });
  page.on("pageerror", (error) => {
    if (/hydrat/i.test(error.message)) errors.push(error.message);
  });
  return errors;
}

/** Waits until the server action has applied the locale (html lang reflects the cookie). */
export async function expectLocale(page: Page, locale: string): Promise<void> {
  await expect(page.locator("html")).toHaveAttribute("lang", locale);
}

/** Submits the locale choice and waits for the redirect and re-render to finish. */
export async function chooseLocale(page: Page, testId: string): Promise<void> {
  await page.getByTestId(testId).click();
  await page.waitForLoadState("networkidle");
}
