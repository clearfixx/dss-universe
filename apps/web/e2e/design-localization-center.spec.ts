import { expect, test, type Locator } from "@playwright/test";

import {
  ADMIN_SUBJECT,
  e2eAccessToken,
  startStudioApiStub,
  type StudioApiStub,
} from "./helpers/studio-api-stub";

const COLD_ROUTE_MS = 30_000;
const hydrated = (locator: Locator) =>
  expect
    .poll(
      () =>
        locator.evaluate((element) =>
          Object.keys(element).some((key) => key.startsWith("__reactProps")),
        ),
      { timeout: COLD_ROUTE_MS },
    )
    .toBe(true);
const PREVIEW = "/command-deck/design/prototypes/localization-center/preview";

test.describe.configure({ mode: "serial" }); // one worker owns the API stub
let api: StudioApiStub;

test.beforeAll(async () => {
  api = await startStudioApiStub();
});
test.afterAll(async () => {
  await api.close();
});

test("Localization Center prototype: tabs, editor, dialog and no production mutations", async ({
  page,
  baseURL,
}) => {
  test.setTimeout(120_000);
  await page
    .context()
    .addCookies([
      {
        name: "dss_access_token",
        value: e2eAccessToken(ADMIN_SUBJECT),
        url: baseURL!,
      },
    ]);
  const presence: string[] = [];
  page.on("request", (request) => {
    if (
      request.method() === "POST" &&
      new URL(request.url()).pathname === "/presence"
    )
      presence.push(request.url());
  });
  const mutationsBefore = api.mutations.length;

  await page.goto(`${PREVIEW}?scope=kanagawa&scenario=overview`);
  await expect(
    page.getByRole("heading", { level: 1, name: "Центр локалізації" }),
  ).toBeVisible({ timeout: COLD_ROUTE_MS });

  // Tabs switch without a reload.
  const languagesTab = page.getByRole("tab", { name: "Мови" });
  await hydrated(languagesTab);
  await languagesTab.click();
  await expect(
    page.getByRole("cell", { name: "en", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Вимкнути" }).first(),
  ).toBeVisible();

  // Blocked action explains the reason instead of silently doing nothing.
  await page.getByRole("button", { name: "Вимкнути" }).first().click();
  await expect(page.getByRole("status")).toContainText(
    "Українську мову не можна вимкнути",
  );

  // Dialog opens, Escape closes it.
  await page.getByRole("button", { name: "Нова мова" }).click();
  await expect(page.getByRole("dialog", { name: "Нова мова" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Нова мова" })).toHaveCount(0);

  // Translation editor: invalid ICU keeps save disabled, valid edit enables it.
  await page.goto(`${PREVIEW}?scope=kanagawa&scenario=translations-workspace`);
  const workspaceTab = page.getByRole("tab", { name: "Переклади" });
  await hydrated(workspaceTab);
  await workspaceTab.click();
  await page.getByRole("button", { name: "auth.login.submit" }).click();
  const draft = page.getByLabel("Редагований переклад");
  await draft.fill("{count, plural, one {# article} other {# articles}");
  await expect(page.getByRole("button", { name: "Зберегти" })).toBeDisabled();
  await draft.fill("Sign in now");
  await expect(page.getByRole("button", { name: "Зберегти" })).toBeEnabled();

  // Nothing in the prototype reaches the API: no mutations, no presence beacon.
  expect(api.mutations.length).toBe(mutationsBefore);
  expect(presence).toEqual([]);
});
