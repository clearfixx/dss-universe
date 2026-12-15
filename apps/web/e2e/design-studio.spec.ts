import { expect, test, type Locator, type Page } from "@playwright/test";

import { ADMIN_SUBJECT, e2eAccessToken, NO_ACCESS_SUBJECT, startStudioApiStub, type StudioApiStub } from "./helpers/studio-api-stub";

const COLD_ROUTE_MS = 30_000;
/** React marks an element when it is hydrated; clicking earlier would be lost on a server-rendered, not yet interactive page. */
const hydrated = (locator: Locator) =>
  expect.poll(() => locator.evaluate((element) => Object.keys(element).some((key) => key.startsWith("__reactProps"))), { timeout: COLD_ROUTE_MS }).toBe(true);
/** Lets React run the effects of a hydrated tree; a request an effect starts is reported before this resolves. */
const effectsFlushed = (page: Page) => page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
const PREVIEW = "/command-deck/design/prototypes/workspace-smoke/preview";
test.describe.configure({ mode: "serial" }); // one worker owns the API stub
let api: StudioApiStub;

test.beforeAll(async () => { api = await startStudioApiStub(); });
test.afterAll(async () => { await api.close(); });


test("Design Studio: catalog, viewer, scope, viewport, overlay, scenarios and reset in a real browser", async ({ page, baseURL }) => {
  // Several routes compile on demand here; each wait allows COLD_ROUTE_MS, so the default 30 s total is too small.
  test.setTimeout(120_000);
  await page.context().addCookies([{ name: "dss_access_token", value: e2eAccessToken(ADMIN_SUBJECT), url: baseURL! }]);
  const previewPresence: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && new URL(request.url()).pathname === "/presence" && request.frame().url().includes("/preview")) previewPresence.push(request.url());
  });

  await page.goto("/command-deck/design/prototypes");
  await expect(page.getByRole("heading", { name: "Screen prototypes" })).toBeVisible();
  await page.getByLabel("Search prototypes by name").fill("smoke");
  const openLink = page.getByRole("link", { name: "Open Workspace Smoke Prototype" });
  await hydrated(openLink);
  await openLink.click();
  await expect(page).toHaveURL(/\/command-deck\/design\/prototypes\/workspace-smoke$/, { timeout: COLD_ROUTE_MS });

  const frameElement = page.locator('iframe[title="Workspace Smoke Prototype preview"]');
  const frame = page.frameLocator('iframe[title="Workspace Smoke Prototype preview"]');
  await expect(frame.getByRole("heading", { name: "Workspace smoke" })).toBeVisible({ timeout: COLD_ROUTE_MS });
  const scopeOf = () => frame.locator("[data-prototype-id]").evaluate((element) => ({ attr: element.parentElement?.getAttribute("data-dss-design") ?? null, primary: getComputedStyle(element).getPropertyValue("--primary").trim() }));
  await hydrated(page.getByLabel("Design scope"));
  await hydrated(frame.getByRole("button", { name: "Open dialog" }));
  const legacy = await scopeOf();
  expect(legacy.attr).toBeNull();

  // Scope: the real Kanagawa contract is applied inside the preview document only.
  await page.getByLabel("Design scope").selectOption("kanagawa");
  await expect(frame.locator('[data-dss-design="kanagawa"]')).toHaveCount(1, { timeout: COLD_ROUTE_MS });
  await hydrated(frame.getByRole("button", { name: "Open dialog" }));
  const kanagawa = await scopeOf();
  expect(kanagawa.attr).toBe("kanagawa");
  expect(kanagawa.primary).not.toBe(legacy.primary);
  await expect(page.locator("html")).not.toHaveAttribute("data-dss-design", /.+/);

  // Viewport: the frame has the real width and the prototype reacts to it.
  await page.getByLabel("Viewport").selectOption("mobile");
  await hydrated(frame.getByRole("button", { name: "Open dialog" }));
  await expect.poll(async () => (await frameElement.boundingBox())?.width).toBe(390);
  await expect.poll(() => frameElement.evaluate((element) => (element as HTMLIFrameElement).contentWindow!.innerWidth)).toBe(390);
  await expect.poll(() => frame.locator(".grid").first().evaluate((element) => getComputedStyle(element).gridTemplateColumns.split(" ").length)).toBe(1);

  // Dialog: portal inside the preview document, Escape closes it, focus returns.
  const trigger = frame.getByRole("button", { name: "Open dialog" });
  await trigger.click();
  await expect(frame.getByRole("dialog")).toBeVisible();
  await expect(page.locator('[role="dialog"]')).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(frame.getByRole("dialog")).toHaveCount(0);
  await expect(trigger).toBeFocused();

  // Scenarios and Reset.
  await page.getByLabel("Scenario").selectOption("empty");
  await expect(frame.getByText("No items yet")).toBeVisible();
  await page.getByLabel("Scenario").selectOption("error");
  await expect(frame.getByText("Items could not be loaded")).toBeVisible();
  await page.getByRole("button", { name: /Reset/ }).click();
  await expect(page.getByLabel("Scenario")).toHaveValue("default");
  await expect(frame.getByTestId("smoke-item")).toHaveCount(6);

  // Standalone preview opens with the chosen scope and scenario and has no Studio chrome.
  const standalone = page.getByRole("link", { name: /Open standalone preview/ });
  await expect(standalone).toHaveAttribute("href", `${PREVIEW}?scope=kanagawa&scenario=default`);
  await page.goto(`${PREVIEW}?scope=kanagawa&scenario=empty`);
  await expect(page.getByText("No items yet")).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Command Deck" })).toHaveCount(0);
  // The presence beacon would fire from an effect on mount, so wait for the mounted document, not for a quiet network.
  await hydrated(page.getByRole("button", { name: "Open dialog" }));
  await effectsFlushed(page);

  // The preview sends no presence (framed or standalone), and nothing the Studio does mutates data. The only
  // mutation the API sees is the Command Deck pages' own presence beacon, never one from the preview.
  expect(previewPresence).toEqual([]);
  expect(api.mutations.filter((query) => !query.includes("touchPresence"))).toEqual([]);
});

test("Design Studio: menu, tooltip and select overlays live in the preview and handle keyboard and Escape", async ({ page, baseURL }) => {
  await page.context().addCookies([{ name: "dss_access_token", value: e2eAccessToken(ADMIN_SUBJECT), url: baseURL! }]);
  await page.goto("/command-deck/design/prototypes/workspace-smoke?scope=v1&viewport=full");
  const frame = page.frameLocator('iframe[title="Workspace Smoke Prototype preview"]');
  const actions = frame.getByRole("button", { name: "Actions" });
  const tooltipTrigger = frame.getByRole("button", { name: "Tooltip" });
  // React marks elements one by one while it hydrates, so the Actions button can be ready while the Tooltip trigger
  // (the last interactive element) is not: a focus event before that is lost. Wait for the last one, which implies the rest.
  await hydrated(tooltipTrigger);
  await hydrated(actions);

  // DropdownMenu: keyboard open, arrow navigation, Escape, focus returns; the menu is in the preview document.
  await actions.focus();
  await page.keyboard.press("Enter");
  await expect(frame.getByRole("menu")).toBeVisible({ timeout: COLD_ROUTE_MS });
  await expect(page.locator('[role="menu"]')).toHaveCount(0);
  await expect(frame.getByRole("menu")).toHaveAttribute("data-dss-design", "v1");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await expect(frame.getByRole("menuitem", { name: "Archive" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(frame.getByRole("menu")).toHaveCount(0);
  await expect(actions).toBeFocused();

  // Tooltip: opens on keyboard focus (Escape closes it and keeps focus), and on hover without moving focus.
  // The tooltip closes on any scroll of an ancestor. If Tab itself had to scroll the trigger into view, that late scroll
  // event could close the tooltip it had just opened, so scroll first and let the event pass.
  await tooltipTrigger.evaluate((element) => new Promise<void>((done) => {
    element.scrollIntoView({ block: "center" });
    requestAnimationFrame(() => requestAnimationFrame(() => done()));
  }));
  await frame.getByRole("button", { name: "Open popover" }).focus();
  await page.keyboard.press("Tab");
  await expect(tooltipTrigger).toBeFocused();
  await expect(frame.getByRole("tooltip").first()).toBeVisible();
  await expect(page.locator('[role="tooltip"]')).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(frame.getByRole("tooltip")).toHaveCount(0);
  await expect(tooltipTrigger).toBeFocused();
  await frame.getByRole("button", { name: "Open popover" }).hover();
  await tooltipTrigger.hover();
  await expect(frame.getByRole("tooltip").first()).toBeVisible();
  await frame.getByRole("heading", { name: "Workspace smoke" }).hover();
  await expect(frame.getByRole("tooltip")).toHaveCount(0);

  // Select: Escape closes the list and returns focus to its trigger.
  const select = frame.getByRole("combobox", { name: "Sort items" });
  await select.click();
  await expect(frame.getByRole("listbox")).toBeVisible();
  await expect(page.locator('[role="listbox"]')).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(frame.getByRole("listbox")).toHaveCount(0);
  await expect(select).toBeFocused();
});

test("Design Studio: direct preview URLs are refused without Command Deck access", async ({ page, baseURL }) => {
  // No session: redirected to sign-in, no prototype content.
  await page.goto(PREVIEW);
  await expect(page).toHaveURL(/\/login\?returnTo=/, { timeout: COLD_ROUTE_MS });
  await expect(page.getByText("Workspace smoke")).toHaveCount(0);

  // Signed in without Command Deck access: not found, even for a real prototype id.
  await page.context().addCookies([{ name: "dss_access_token", value: e2eAccessToken(NO_ACCESS_SUBJECT), url: baseURL! }]);
  const response = await page.goto(PREVIEW);
  expect(response?.status()).toBe(404);
  await expect(page.getByText("Workspace smoke")).toHaveCount(0);
});

test("Design Studio: Community Hub overview prototype scopes, viewports, scenarios and local interactivity", async ({ page, baseURL }) => {
  await page.context().addCookies([{ name: "dss_access_token", value: e2eAccessToken(ADMIN_SUBJECT), url: baseURL! }]);
  const consoleErrors: string[] = [];
  page.on("console", (message) => {
    // The shell avatar fallback 404 is a known dev-server artefact (see DESIGN_STUDIO.md), not this prototype.
    if (message.type() === "error" && !message.text().includes("Failed to load resource")) consoleErrors.push(message.text());
  });
  const mutationsBefore = api.mutations.length;

  await page.goto("/command-deck/design/prototypes/community-hub-hero");
  const frame = page.frameLocator('iframe[title="Community Hub — Hero & Welcome preview"]');
  await expect(frame.getByRole("heading", { name: "Вітаємо, DSS Admin!" })).toBeVisible({ timeout: COLD_ROUTE_MS });
  await hydrated(page.getByLabel("Design scope"));
  // The footer link is the last interactive element, so its hydration implies the whole overview is interactive.
  await hydrated(frame.getByRole("button", { name: "Підтримка", exact: true }));

  await page.getByLabel("Design scope").selectOption("kanagawa");
  await expect.poll(() => frame.locator("[data-prototype-id]").evaluate((element) => element.parentElement?.getAttribute("data-dss-design"))).toBe("kanagawa");

  const overflow = () => frame.locator("body").evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  const scenario = (id: string) => page.getByLabel("Scenario").selectOption(id);
  const viewport = (id: string) => page.getByLabel("Viewport").selectOption(id);
  for (const id of ["mobile", "tablet", "laptop", "desktop", "full"]) {
    await viewport(id);
    await expect(frame.getByRole("heading", { name: "Вітаємо, DSS Admin!" })).toBeVisible();
    expect(await overflow(), `horizontal overflow at ${id}`).toBeLessThanOrEqual(0);
  }

  // Module switch from the "More" dropdown keeps the active module visible, and the module has its own sidebar.
  await viewport("desktop");
  await frame.getByRole("button", { name: "Більше", exact: true }).click();
  await frame.getByRole("menuitem", { name: "Newsroom" }).click();
  await expect(frame.getByRole("button", { name: "Більше · Newsroom" })).toHaveAttribute("aria-current", "page");
  await expect(frame.getByTestId("hub-module-preview")).toBeVisible();
  await frame.getByRole("button", { name: "Повернутися до Community Hub" }).click();
  await expect(frame.getByTestId("hub-hero")).toBeVisible();

  // Primary action: demonstration composer; the new topic only exists locally.
  const create = frame.getByRole("button", { name: "Створити тему", exact: true });
  await create.click();
  await expect(frame.getByRole("dialog", { name: "Створити нову тему" })).toBeVisible();
  await expect(page.locator('[role="dialog"]')).toHaveCount(0);
  const submit = frame.getByRole("button", { name: /Створити \(демо\)/ });
  await expect(submit).toBeDisabled();
  await frame.getByLabel("Заголовок").fill("Пробна тема");
  await frame.getByLabel("Зміст").fill("Текст");
  await submit.click();
  await expect(frame.getByTestId("hub-notice")).toContainText("лише до демонстрації");
  await expect(frame.getByText("Пробна тема").first()).toBeVisible();

  // Who online and Community Pulse share one snapshot; the list dialog returns focus on Escape.
  const seeAll = frame.getByRole("button", { name: /Дивитись усіх →/ });
  await seeAll.click();
  await expect(frame.getByRole("dialog", { name: "Хто онлайн" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(frame.getByRole("dialog")).toHaveCount(0);
  await expect(seeAll).toBeFocused();
  const pulse = frame.getByRole("button", { name: "Дивитись усіх", exact: true });
  await expect(pulse).toHaveAttribute("aria-expanded", "false");
  await pulse.click();
  await expect(frame.getByRole("button", { name: "Згорнути" })).toHaveAttribute("aria-expanded", "true");

  // Announcement can be dismissed and leaves no container.
  await frame.getByRole("button", { name: "Закрити оголошення" }).click();
  await expect(frame.getByTestId("hub-announcement")).toHaveCount(0);

  // Mobile: navigation lives in a sheet; Escape closes it and focus returns to the trigger.
  await viewport("mobile");
  const menu = frame.getByRole("button", { name: "Відкрити навігацію модуля" });
  await menu.click();
  await expect(frame.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(frame.getByRole("dialog")).toHaveCount(0);
  await expect(menu).toBeFocused();
  await viewport("desktop");

  // Scenarios and permissions.
  await scenario("member");
  await expect(frame.getByRole("heading", { name: "Вітаємо, Олена!" })).toBeVisible();
  await expect(frame.getByText("Черга модерації")).toHaveCount(0);
  await expect(frame.getByText("Мої підписки").first()).toBeVisible();
  await scenario("guest");
  await expect(frame.getByRole("heading", { name: "Вітаємо у спільноті!" })).toBeVisible();
  await expect(frame.getByRole("button", { name: "Створити тему", exact: true })).toHaveCount(0);
  await expect(frame.getByRole("button", { name: "Увійти", exact: true }).first()).toBeVisible();
  await expect(frame.getByText("Черга модерації")).toHaveCount(0);
  await expect(frame.getByText("Мої підписки")).toHaveCount(0);
  await scenario("no-announcement");
  await expect(frame.getByTestId("hub-hero")).toBeVisible();
  await expect(frame.getByTestId("hub-announcement")).toHaveCount(0);
  await scenario("empty-queue");
  await expect(frame.getByText("Усі черги порожні.")).toBeVisible();
  await scenario("online-empty");
  await expect(frame.getByText("0 онлайн")).toBeVisible();
  await expect(frame.getByText("Немає учасників").first()).toBeVisible();
  await scenario("members-only");
  await expect(frame.getByRole("img", { name: /гості 0 \(0,0%\)/ })).toBeVisible();
  await scenario("guests-only");
  await expect(frame.getByRole("img", { name: /користувачі 0 \(0,0%\)/ })).toBeVisible();
  await scenario("no-birthdays");
  await expect(frame.getByText("Сьогодні немає")).toBeVisible();
  await scenario("long-content");
  await expect(frame.getByText("Дуже довга назва обговорення").first()).toBeVisible();
  for (const id of ["mobile", "desktop", "full"]) {
    await viewport(id);
    expect(await overflow(), `long content overflow at ${id}`).toBeLessThanOrEqual(0);
  }

  // Reset returns to the default scenario; the prototype never mutates data.
  await page.getByRole("button", { name: /Reset/ }).click();
  await expect(page.getByLabel("Scenario")).toHaveValue("default");
  expect(consoleErrors).toEqual([]);
  expect(api.mutations.slice(mutationsBefore).filter((query) => !query.includes("touchPresence"))).toEqual([]);
});

test("Design Studio: Community Hub overview has no horizontal overflow at the breakpoint edges", async ({ page, baseURL }) => {
  await page.context().addCookies([{ name: "dss_access_token", value: e2eAccessToken(ADMIN_SUBJECT), url: baseURL! }]);
  for (const width of [1920, 1440, 1439, 1280, 1024, 1023, 768, 767, 390, 360, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/command-deck/design/prototypes/community-hub-hero/preview?scope=kanagawa&scenario=long-content");
    await expect(page.getByTestId("hub-hero")).toBeVisible({ timeout: COLD_ROUTE_MS });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `overflow at ${width}`).toBeLessThanOrEqual(0);
  }
});

test("Design Studio: Community Hub shell keeps Sidebar fixed under Navbar while main scrolls independently", async ({ page, baseURL }) => {
  await page.context().addCookies([{ name: "dss_access_token", value: e2eAccessToken(ADMIN_SUBJECT), url: baseURL! }]);
  for (const [width, aside] of [[1920, "hub-sidebar"], [1440, "hub-sidebar"], [1280, "hub-rail"], [1024, "hub-rail"], [768, null], [390, null], [360, null], [320, null]] as const) {
    // A short viewport forces both the long navigation tree and the main content to overflow.
    await page.setViewportSize({ width, height: 520 });
    await page.goto("/command-deck/design/prototypes/community-hub-hero/preview?scope=kanagawa");
    await expect(page.getByTestId("hub-hero")).toBeVisible({ timeout: COLD_ROUTE_MS });
    const main = page.getByTestId("hub-main");
    const headerBottom = await page.locator("header").first().evaluate((element) => element.getBoundingClientRect().bottom);
    // No page-level vertical scrollbar: the shell is exactly one viewport tall.
    expect(await page.evaluate(() => document.documentElement.scrollHeight - document.documentElement.clientHeight), `page scroll at ${width}`).toBeLessThanOrEqual(0);
    expect(await main.evaluate((element) => element.scrollHeight > element.clientHeight), `main overflows at ${width}`).toBe(true);
    await main.evaluate((element) => { element.scrollTop = 400; });
    expect(await main.evaluate((element) => element.scrollTop), `main scrolled at ${width}`).toBeGreaterThan(0);
    expect(await page.locator("header").first().evaluate((element) => element.getBoundingClientRect().bottom)).toBe(headerBottom);
    if (aside) {
      const side = page.getByTestId(aside);
      const box = await side.boundingBox();
      // Starts directly under the Navbar, fills the rest of the viewport, and stays put while main scrolls.
      expect(box!.y, `sidebar top at ${width}`).toBeCloseTo(headerBottom, 0);
      expect(box!.y + box!.height, `sidebar bottom at ${width}`).toBeCloseTo(520, 0);
      if (aside === "hub-sidebar") {
        // The long tree scrolls inside the Sidebar without moving the page or main.
        expect(await side.evaluate((element) => element.scrollHeight > element.clientHeight)).toBe(true);
        const mainTop = await main.evaluate((element) => element.scrollTop);
        await side.evaluate((element) => { element.scrollTop = element.scrollHeight; });
        expect(await side.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);
        expect(await main.evaluate((element) => element.scrollTop)).toBe(mainTop);
        expect((await side.boundingBox())!.y).toBeCloseTo(headerBottom, 0);
      }
    } else {
      await expect(page.getByTestId("hub-sidebar")).toBeHidden();
      await expect(page.getByTestId("hub-rail")).toBeHidden();
    }
  }
});

test("Design Studio: Community Hub list rows share one geometry, including the first", async ({ page, baseURL }) => {
  await page.context().addCookies([{ name: "dss_access_token", value: e2eAccessToken(ADMIN_SUBJECT), url: baseURL! }]);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/command-deck/design/prototypes/community-hub-hero/preview?scope=kanagawa");
  await expect(page.getByTestId("hub-hero")).toBeVisible({ timeout: COLD_ROUTE_MS });
  const lists = page.getByTestId("hub-item-list");
  for (let index = 0; index < await lists.count(); index += 1) {
    const rows = await lists.nth(index).getByTestId("hub-item").evaluateAll((elements) => elements.map((element) => {
      const style = getComputedStyle(element);
      return { top: style.paddingTop, bottom: style.paddingBottom, left: style.paddingLeft };
    }));
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) expect(row, `list ${index}`).toEqual(rows[0]);
  }
});

const LAB = "/command-deck/design/prototypes/color-lab/preview?scope=kanagawa";

test("Design Studio: Color Lab edits, compares, inspects and persists palettes in isolation", async ({ page, baseURL }) => {
  test.setTimeout(120_000);
  await page.context().addCookies([{ name: "dss_access_token", value: e2eAccessToken(ADMIN_SUBJECT), url: baseURL! }]);
  const consoleErrors: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error" && !message.text().includes("Failed to load resource")) consoleErrors.push(message.text());
  });
  const mutationsBefore = api.mutations.length;
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(LAB);
  await expect(page.getByRole("heading", { name: "DSS Color Lab" })).toBeVisible({ timeout: COLD_ROUTE_MS });
  // The last button of the Live Preview is the last interactive element of the lab, so its hydration implies the whole lab is interactive.
  await hydrated(page.getByTestId("lab-playground").getByRole("button").last());

  // Four independent starting palettes; A is the initial one.
  await expect(page.getByLabel("Palette", { exact: true }).locator("option")).toHaveText(["A — Kanagawa before v1.0", "B — HTML Original", "C — Kanagawa Refined", "D — Kanagawa Violet Elevation v1.0"]);
  const pane = page.locator('[data-lab-pane="left"]');
  const paneBg = () => pane.evaluate((element) => getComputedStyle(element).backgroundColor);
  const fontOf = () => pane.evaluate((element) => getComputedStyle(element).fontFamily);
  expect(await paneBg()).toBe("rgb(27, 26, 34)");
  const font = await fontOf();
  await page.getByLabel("Palette", { exact: true }).selectOption("html-original");
  await expect.poll(paneBg).toBe("rgb(23, 23, 31)");
  expect(await fontOf(), "typography is identical in every palette").toBe(font);
  await page.getByLabel("Palette", { exact: true }).selectOption("kanagawa-refined");
  await expect.poll(paneBg).toBe("rgb(23, 23, 31)");

  // Instant edit with a change indicator, resolved derived colour and per-token reset.
  const background = page.getByLabel("Page background value", { exact: true });
  await background.fill("#101010");
  await background.blur();
  await expect.poll(paneBg).toBe("rgb(16, 16, 16)");
  await expect(page.getByTestId("changed-background")).toBeVisible();
  await expect(page.getByTestId("resolved-dss-link")).toHaveText(/#[0-9a-f]{6}/);
  await page.getByRole("button", { name: "Reset Page background" }).click();
  await expect.poll(paneBg).toBe("rgb(23, 23, 31)");
  await expect(page.getByTestId("changed-background")).toBeHidden();

  // Invalid hex is refused (value restored).
  await background.fill("not-a-colour");
  await background.blur();
  await expect(background).toHaveValue("#17171f");

  // Inspector reports a failing combination and does not change the colour.
  const problems = page.getByTestId("lab-problem-count");
  // Real finding: the 1.56:1 control border on a card is below 3:1 in every starting palette.
  await expect(problems).toContainText("1 combination below");
  await expect(page.getByTestId("pair-n3")).toHaveAttribute("data-problem", "true");
  await page.getByLabel("Foreground value", { exact: true }).fill("#1f1e26");
  await page.getByLabel("Foreground value", { exact: true }).blur();
  await expect(problems).toContainText(/\b([2-9]|\d{2,}) combinations below/);
  await expect(page.getByTestId("pair-t1")).toHaveAttribute("data-problem", "true");
  await expect(page.getByLabel("Foreground value", { exact: true })).toHaveValue("#1f1e26");
  await page.getByRole("button", { name: "Reset palette" }).click();
  await expect(problems).toContainText("1 combination below");

  // Presets: invalid import is rejected, valid import creates a preset, changed-only export, persistence across reloads.
  await page.getByLabel("Import / export text").fill('{"tokens":{"background":"red"}}');
  await page.getByRole("button", { name: "Import JSON" }).click();
  await expect(page.getByTestId("lab-message")).toContainText("Invalid value");
  await page.getByLabel("Import / export text").fill('{"name":"Lab import","tokens":{"background":"#202020","bogus":"#fff"}}');
  await page.getByRole("button", { name: "Import JSON" }).click();
  await expect(page.getByTestId("lab-message")).toContainText("Unknown token");
  await expect(page.getByLabel("Palette", { exact: true }).locator("option")).toHaveCount(5);
  await page.getByRole("button", { name: "Changed only (JSON)" }).click();
  await expect(page.getByLabel("Import / export text")).toHaveValue(/"tokens": \{\s*\}/);
  await page.getByLabel("Page background value", { exact: true }).fill("#222222");
  await page.getByLabel("Page background value", { exact: true }).blur();
  await page.getByRole("button", { name: "Changed only (CSS)" }).click();
  await expect(page.getByLabel("Import / export text")).toHaveValue(/--background: #222222;/);
  await page.getByRole("button", { name: "Update preset" }).click();
  await page.reload();
  await hydrated(page.getByTestId("lab-playground").getByRole("button").last());
  await expect(page.getByLabel("Palette", { exact: true })).toHaveText(/Lab import/);
  await expect.poll(paneBg).toBe("rgb(34, 34, 34)");
  await page.getByRole("button", { name: "Delete preset" }).click();
  await expect(page.getByLabel("Palette", { exact: true }).locator("option")).toHaveCount(4);

  // Isolation: nothing leaks to the document root or to other storage; no API writes.
  expect(await page.evaluate(() => document.documentElement.style.getPropertyValue("--background"))).toBe("");
  expect(await page.evaluate(() => Object.keys(window.localStorage).filter((key) => !key.startsWith("dss-color-lab")).length)).toBe(0);
  expect(consoleErrors).toEqual([]);
  expect(api.mutations.slice(mutationsBefore).filter((query) => !query.includes("touchPresence"))).toEqual([]);
});

test("Design Studio: Color Lab compares two palettes with identical content and independent edits", async ({ page, baseURL }) => {
  test.setTimeout(120_000);
  await page.context().addCookies([{ name: "dss_access_token", value: e2eAccessToken(ADMIN_SUBJECT), url: baseURL! }]);
  await page.setViewportSize({ width: 1920, height: 1000 });
  await page.goto(`${LAB}&scenario=compare`);
  await expect(page.getByTestId("pane-title-left")).toBeVisible({ timeout: COLD_ROUTE_MS });
  await hydrated(page.getByTestId("lab-playground").last().getByRole("button").last());
  const left = page.locator('[data-lab-pane="left"]');
  const right = page.locator('[data-lab-pane="right"]');
  const bg = (pane: Locator) => pane.evaluate((element) => getComputedStyle(element).backgroundColor);
  expect(await bg(left)).toBe("rgb(27, 26, 34)");
  expect(await bg(right)).toBe("rgb(23, 23, 31)");
  // Same components and texts in both panes.
  expect(await right.getByTestId("lab-block").count()).toBe(await left.getByTestId("lab-block").count());
  expect(await right.innerText()).toContain("Primary");
  await expect(page.getByTestId("lab-diff")).toContainText("Differences");
  await expect(page.getByTestId("diff-background")).toBeVisible();

  // Editing A does not change B; copying a token moves it across.
  await page.getByLabel("Page background value", { exact: true }).fill("#303030");
  await page.getByLabel("Page background value", { exact: true }).blur();
  await expect.poll(() => bg(left)).toBe("rgb(48, 48, 48)");
  expect(await bg(right)).toBe("rgb(23, 23, 31)");
  await page.getByRole("button", { name: "Copy Page background left to right" }).click();
  await expect.poll(() => bg(right)).toBe("rgb(48, 48, 48)");
  await expect(page.getByTestId("diff-background")).toBeHidden();
});

test("Design Studio: Color Lab shows every forced interactive state and stays within the viewport", async ({ page, baseURL }) => {
  test.setTimeout(180_000);
  await page.context().addCookies([{ name: "dss_access_token", value: e2eAccessToken(ADMIN_SUBJECT), url: baseURL! }]);
  await page.goto(`${LAB}&scenario=states`);
  await expect(page.getByTestId("lab-state").first()).toBeVisible({ timeout: COLD_ROUTE_MS });
  await expect(page.getByTestId("lab-state")).toHaveCount(9);
  for (const width of [1440, 1280, 1024, 1023, 768, 390, 360, 320]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(width === 1440 ? `${LAB}&scenario=states` : LAB);
    await expect(page.getByTestId("color-lab")).toBeVisible({ timeout: COLD_ROUTE_MS });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `overflow at ${width}`).toBeLessThanOrEqual(0);
    if (width < 1024) {
      await expect(page.getByRole("tab", { name: "Token Editor" })).toBeVisible();
      await page.getByRole("tab", { name: "Inspector" }).click();
      await expect(page.getByTestId("lab-inspector")).toBeVisible();
    } else {
      await expect(page.getByRole("complementary", { name: "Token Editor" })).toBeVisible();
    }
  }
});

test("Design Studio: Color Lab keeps Full preview in sync with browser fullscreen", async ({ page, baseURL }) => {
  test.setTimeout(120_000);
  await page.context().addCookies([{ name: "dss_access_token", value: e2eAccessToken(ADMIN_SUBJECT), url: baseURL! }]);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(LAB);
  await expect(page.getByRole("heading", { name: "DSS Color Lab" })).toBeVisible({ timeout: COLD_ROUTE_MS });
  await hydrated(page.getByTestId("lab-playground").getByRole("button").last());
  const editor = page.getByRole("complementary", { name: "Token Editor" });
  const toggle = page.getByRole("button", { name: /Full preview|Exit preview mode/ });

  // The browser leaves fullscreen on its own (Escape): the mode must end with it.
  await toggle.click();
  await expect(editor).toBeHidden();
  const entered = await page.evaluate(() => new Promise<boolean>((resolve) => setTimeout(() => resolve(document.fullscreenElement !== null), 500)));
  if (entered) {
    await page.evaluate(() => document.exitFullscreen());
    await expect(editor).toBeVisible();
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
  } else {
    await toggle.click();
    await expect(editor).toBeVisible();
  }

  // The browser refuses fullscreen: the preview mode still works and says why.
  await page.evaluate(() => { document.documentElement.requestFullscreen = () => Promise.reject(new Error("denied")); });
  await toggle.click();
  await expect(editor).toBeHidden();
  await expect(page.getByTestId("lab-fullscreen-note")).toContainText("refused");
  await toggle.click();
  await expect(editor).toBeVisible();
  await expect(page.getByTestId("lab-fullscreen-note")).toBeHidden();
});

const FRAME = 'iframe[data-testid="lab-hub-frame"]';
const colourOf = (locator: Locator) => locator.evaluate((element) => {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1;
  const context = canvas.getContext("2d", { colorSpace: "srgb" })!;
  context.fillStyle = getComputedStyle(element).backgroundColor;
  context.fillRect(0, 0, 1, 1);
  const [r, g, b] = context.getImageData(0, 0, 1, 1).data;
  return `rgb(${r}, ${g}, ${b})`;
});

test("Design Studio: Color Lab Full preview shows the real Community Hub with preset D at its declared colours", async ({ page, baseURL }) => {
  test.setTimeout(180_000);
  await page.context().addCookies([{ name: "dss_access_token", value: e2eAccessToken(ADMIN_SUBJECT), url: baseURL! }]);
  await page.setViewportSize({ width: 1920, height: 1000 });
  await page.goto(LAB);
  await expect(page.getByRole("heading", { name: "DSS Color Lab" })).toBeVisible({ timeout: COLD_ROUTE_MS });
  await page.getByLabel("Palette", { exact: true }).selectOption("kanagawa-violet-elevation");
  await page.getByRole("button", { name: "Full preview" }).click();
  await expect(page.getByRole("complementary", { name: "Token Editor" })).toBeHidden();
  await expect(page.getByRole("complementary", { name: "Inspector" })).toBeHidden();
  const hub = page.frameLocator(FRAME);
  await expect(hub.getByTestId("hub-sidebar")).toBeVisible({ timeout: COLD_ROUTE_MS });
  await expect(hub.getByTestId("hub-category").first()).toBeVisible();

  // Declared (approved hsl converted to hex) equals the computed background of the real surface: no derived colour-mix.
  await expect.poll(() => colourOf(hub.locator("[data-scenario]").first())).toBe("rgb(31, 31, 40)"); // page, hsl(240 12.68% 13.92%)
  expect(await colourOf(hub.getByTestId("hub-sidebar"))).toBe("rgb(22, 22, 29)"); // sidebar, hsl(240 13.73% 10%)
  expect(await colourOf(hub.locator("header").first())).toBe("rgb(38, 37, 47)"); // navbar, hsl(246 12% 16.5%)
  expect(await colourOf(hub.getByTestId("hub-category").first())).toBe("rgb(45, 44, 54)"); // card, hsl(246 10.2% 19.22%)

  // The scroll areas are dark: no white scrollbars.
  const scrollbars = await hub.getByTestId("hub-main").evaluate((element) => ({ scheme: getComputedStyle(element).colorScheme, colour: getComputedStyle(element).scrollbarColor }));
  expect(scrollbars.scheme).toBe("dark");
  expect(scrollbars.colour).not.toMatch(/^auto/);
});

test("Design Studio: Color Lab edits Navbar and Sidebar independently", async ({ page, baseURL }) => {
  test.setTimeout(180_000);
  await page.context().addCookies([{ name: "dss_access_token", value: e2eAccessToken(ADMIN_SUBJECT), url: baseURL! }]);
  await page.setViewportSize({ width: 1920, height: 1000 });
  await page.goto(LAB);
  await expect(page.getByRole("heading", { name: "DSS Color Lab" })).toBeVisible({ timeout: COLD_ROUTE_MS });
  await page.getByLabel("Palette", { exact: true }).selectOption("kanagawa-violet-elevation");
  await expect(page.getByLabel("Page background value", { exact: true })).toHaveValue("#1f1f28");
  await page.getByLabel("Navbar value", { exact: true }).fill("#303050");
  await page.getByLabel("Navbar value", { exact: true }).blur();
  const fullPreview = page.getByRole("button", { name: "Full preview" });
  await hydrated(fullPreview);
  await fullPreview.click();
  const hub = page.frameLocator(FRAME);
  await expect(hub.getByTestId("hub-sidebar")).toBeVisible({ timeout: COLD_ROUTE_MS });
  await expect.poll(() => colourOf(hub.locator("header").first())).toBe("rgb(48, 48, 80)");
  expect(await colourOf(hub.getByTestId("hub-sidebar")), "Sidebar is untouched by a Navbar edit").toBe("rgb(22, 22, 29)");
  const exitPreview = page.getByRole("button", { name: "Exit preview mode" });
  await hydrated(exitPreview);
  await exitPreview.click();
  // Wait for the mode to actually end before editing again; a click on a button that is still in preview is lost.
  await expect(page.getByRole("button", { name: "Full preview" })).toHaveAttribute("aria-pressed", "false", { timeout: COLD_ROUTE_MS });
  await page.getByLabel("Sidebar value", { exact: true }).fill("#050510");
  await page.getByLabel("Sidebar value", { exact: true }).blur();
  await hydrated(fullPreview);
  await fullPreview.click();
  await expect.poll(() => colourOf(page.frameLocator(FRAME).getByTestId("hub-sidebar"))).toBe("rgb(5, 5, 16)");
  expect(await colourOf(page.frameLocator(FRAME).locator("header").first()), "Navbar is untouched by a Sidebar edit").toBe("rgb(48, 48, 80)");
});

test("Design Studio: Color Lab Compare renders both panes under identical conditions without overflow", async ({ page, baseURL }) => {
  test.setTimeout(240_000);
  await page.context().addCookies([{ name: "dss_access_token", value: e2eAccessToken(ADMIN_SUBJECT), url: baseURL! }]);
  for (const width of [1920, 1440, 1280, 1024, 768, 375]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto(`${LAB}&scenario=compare`);
    await expect(page.getByTestId("lab-preview")).toBeVisible({ timeout: COLD_ROUTE_MS });
    if (width < 1024) await page.getByRole("tab", { name: "Live Preview" }).click();
    await expect(page.locator(FRAME)).toHaveCount(2);
    const frames = await page.locator(FRAME).evaluateAll((nodes) => nodes.map((node) => Math.round(node.getBoundingClientRect().width)));
    expect(frames[0], `pane widths at ${width}`).toBe(frames[1]);
    for (const slot of ["left", "right"]) {
      const pane = page.locator(`[data-lab-pane="${slot}"]`);
      // The pane never overflows horizontally and no control collapses to a sliver that wraps its label by a few characters.
      const metrics = await pane.evaluate((element) => {
        const slivers = [...element.querySelectorAll("button, label, h3, p")].filter((node) => {
          const box = node.getBoundingClientRect();
          return box.width > 0 && (node.textContent ?? "").trim().length > 8 && box.width < 40;
        }).length;
        return { overflow: element.scrollWidth - element.clientWidth, slivers };
      });
      expect(metrics.overflow, `${slot} pane overflow at ${width}`).toBeLessThanOrEqual(0);
      expect(metrics.slivers, `${slot} pane collapsed controls at ${width}`).toBe(0);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `page overflow at ${width}`).toBeLessThanOrEqual(0);
  }
  // The chrome scroll areas follow the dark palette (no white scrollbars).
  const chrome = await page.getByTestId("color-lab").evaluate((element) => ({ scheme: getComputedStyle(element).colorScheme, colour: getComputedStyle(element).scrollbarColor }));
  expect(chrome.scheme).toBe("dark");
  expect(chrome.colour).not.toMatch(/^auto/);
});

// The UI Kit shares this file because both need the one API stub port.
const style = (locator: Locator, property: string) => locator.evaluate((element, name) => getComputedStyle(element).getPropertyValue(name), property);

test("UI Kit catalog: secondary look, field wiring, context menu keyboard and portal scope", async ({ page, baseURL }) => {
  test.setTimeout(120_000);
  await page.context().addCookies([{ name: "dss_access_token", value: e2eAccessToken(ADMIN_SUBJECT), url: baseURL! }]);
  await page.goto("/command-deck/design/ui-kit");
  const stage = page.getByTestId("catalog-stage");
  await expect(stage).toBeVisible({ timeout: 60_000 });

  const secondary = stage.getByRole("button", { name: "Stop saving" });
  await expect.poll(() => style(secondary, "background-color")).toBe("rgba(0, 0, 0, 0)");
  expect(await style(secondary, "color")).toBe("rgb(200, 192, 147)");
  expect(await style(secondary, "border-top-color")).toBe("rgb(81, 77, 96)");

  const save = stage.getByRole("button", { name: "Save draft" });
  await expect(async () => {
    await save.click();
    await expect(save).toBeDisabled({ timeout: 1_000 });
  }).toPass({ timeout: 60_000 });
  await save.evaluate((button) => button.addEventListener("click", () => { button.dataset.activated = "yes"; }));
  await save.click({ force: true });
  await save.focus();
  await expect(save).not.toBeFocused();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Space");
  expect(await save.getAttribute("data-activated")).toBeNull();
  await secondary.click();

  const name = stage.getByRole("textbox", { name: "Station name" });
  await name.fill("ab");
  await expect(name).toHaveAttribute("aria-invalid", "true");
  await expect(name).toHaveAccessibleDescription("3 characters or more. The name is too short.");
  await name.focus();
  expect(await style(name, "outline-style")).toBe("solid");

  const all = stage.getByRole("checkbox", { name: "All channels" });
  await expect(all).toBeChecked({ indeterminate: true });
  expect(await style(all, "background-color")).toBe("rgb(149, 127, 184)");
  // Indeterminate survives real clicks: mixed -> checked -> unchecked -> mixed.
  await all.click();
  await expect(all).toBeChecked({ indeterminate: false });
  await all.click();
  await expect(all).not.toBeChecked();
  await stage.getByRole("checkbox", { name: "Mail" }).click();
  await expect(all).toBeChecked({ indeterminate: true });

  // The new components are rendered and respond, not merely imported.
  await stage.getByRole("radio", { name: "Weekly" }).check();
  await expect(stage.getByRole("radio", { name: "Daily" })).not.toBeChecked();
  await expect(stage.getByRole("button", { name: "Edit demo" })).toBeVisible();
  await expect(stage.getByRole("navigation", { name: "Catalog example path" }).getByRole("link", { name: "Command Deck" })).toBeVisible();
  await expect(stage.getByRole("cell", { name: "No services yet." })).toBeVisible();
  await expect(stage.getByRole("status").filter({ hasText: "Loading example data" })).toBeVisible();
  await expect(stage.getByText("Storage is almost full")).toBeVisible();
  await stage.getByRole("button", { name: "Dismiss warning sample" }).click();
  await expect(stage.getByText("warning toast sample")).toHaveCount(0);
  const pages = page.locator("#navigation [data-slot=pagination]");
  await expect(pages.getByRole("button", { name: /2/ }).first()).toBeVisible();

  // WCAG 2.2 AA: each paragraph against what is really painted behind it, nested surfaces included.
  const contrast = (where: string) => stage.evaluate((root, label) => {
    const context = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
    const pixel = (layers: string[]) => {
      context.clearRect(0, 0, 1, 1);
      for (const layer of layers) { context.fillStyle = layer; context.fillRect(0, 0, 1, 1); }
      const channels = [...context.getImageData(0, 0, 1, 1).data].slice(0, 3).map((value) => value / 255);
      return channels.map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)).reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0);
    };
    return [...root.querySelectorAll("p")].map((node) => {
      const backgrounds: string[] = [];
      for (let element: Element | null = node; element; element = element.parentElement) backgrounds.unshift(getComputedStyle(element).backgroundColor);
      const behind = pixel(backgrounds);
      const text = pixel([...backgrounds, getComputedStyle(node).color]);
      return { text: `${label}: ${node.textContent}`, ratio: (Math.max(text, behind) + 0.05) / (Math.min(text, behind) + 0.05) };
    });
  }, where);

  // A popover surface nested in the card stage, and one portalled outside every scope.
  await stage.evaluate((root) => {
    const inner = document.createElement("div");
    inner.id = "nested-popover";
    inner.className = "bg-popover";
    inner.innerHTML = "<p class='text-xs text-metadata'>Nested metadata</p>";
    root.append(inner);
  });
  const portalled = await page.evaluate(() => {
    const host = document.createElement("div");
    host.dataset.dssDesign = "kanagawa";
    host.className = "bg-popover";
    host.innerHTML = "<p class='text-metadata'>Portal</p>";
    document.body.append(host);
    const result = [getComputedStyle(host.firstElementChild!).color, getComputedStyle(host).backgroundColor];
    host.remove();
    return result;
  });
  expect(portalled).toEqual(["rgb(174, 168, 191)", "rgb(52, 51, 63)"]);

  for (const surface of ["Page", "Popover", "Card"]) {
    await page.getByRole("combobox", { name: "Demo surface" }).click();
    await page.getByRole("option", { name: surface }).click();
    const measured = await contrast(surface);
    expect(measured.length).toBeGreaterThan(5);
    expect(measured.filter(({ ratio }) => ratio < 4.5)).toEqual([]);
  }
  await stage.locator("#nested-popover").evaluate((node) => node.remove());

  // A v1 scope nested in Kanagawa takes its own surface tokens, not the parent palette.
  const nested = await stage.evaluate((root) => {
    const scope = document.createElement("div");
    scope.dataset.dssDesign = "v1";
    root.append(scope);
    const read = (element: Element, name: string) => getComputedStyle(element).getPropertyValue(name).trim();
    const result = ["--dss-surface-sidebar", "--dss-surface-navbar", "--dss-text-metadata", "--dss-button-secondary-fg"].map((name) => read(scope, name) !== read(root, name));
    scope.remove();
    return result;
  });
  expect(nested).toEqual([true, true, true, true]);

  await stage.getByRole("button", { name: "Sheet left" }).click();
  await expect(page.getByRole("dialog", { name: "Sheet from the left" })).toHaveAttribute("data-dss-design", "kanagawa");
  await page.keyboard.press("Escape");
  await expect(stage.getByRole("button", { name: "Sheet left" })).toBeFocused();

  // Phone width: nothing in the catalogue may be wider than the screen.
  await page.setViewportSize({ width: 375, height: 812 });
  const wide = () => page.locator("#catalog").evaluate((root) => [...root.querySelectorAll("*")].filter((node) => node.getBoundingClientRect().right > window.innerWidth + 1).map((node) => node.tagName + " " + node.getAttribute("class")?.slice(0, 80)).slice(0, 5));
  await expect.poll(wide).toEqual([]);
  await stage.screenshot({ path: test.info().outputPath("catalog-375.png") });
  await page.setViewportSize({ width: 1280, height: 720 });

  const trigger = stage.getByRole("button", { name: "Right-click or press Shift+F10" });
  await trigger.focus();
  await page.keyboard.press("Shift+F10");
  await expect(page.getByRole("menu")).toBeVisible();
  // Opened from the keyboard, the first item takes focus by itself.
  await expect(page.getByRole("menuitem", { name: "Rename" })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("menuitem", { name: "Remove" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(stage.getByRole("status").filter({ hasText: "Removed (local demo)" })).toBeVisible();
  await expect(trigger).toBeFocused();
  await trigger.click({ button: "right" });
  const menu = page.getByRole("menu");
  await expect(menu).toHaveAttribute("data-dss-design", "kanagawa");
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("menuitem", { name: "Rename" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(trigger).toBeFocused();
});

test("Design Studio: Localization Center prototype runs locally with tabs, editor and dialog and sends no GraphQL mutations", async ({ page, baseURL }) => {
  test.setTimeout(120_000);
  await page.context().addCookies([{ name: "dss_access_token", value: e2eAccessToken(ADMIN_SUBJECT), url: baseURL! }]);
  const mutationsBefore = api.mutations.length;

  await page.goto("/command-deck/design/prototypes/localization-center/preview?scope=kanagawa&scenario=overview");
  await expect(page.getByRole("heading", { level: 1, name: "Локалізація" })).toBeVisible({ timeout: COLD_ROUTE_MS });

  const languagesTab = page.getByRole("tab", { name: "Мови" });
  await hydrated(languagesTab);
  await languagesTab.click();
  await expect(page.getByRole("cell", { name: "en", exact: true })).toBeVisible();

  // The primary language cannot be deactivated; the prototype explains why.
  await page.getByRole("button", { name: "Вимкнути" }).first().click();
  await expect(page.getByRole("status")).toContainText("Українську мову не можна вимкнути");

  await page.getByRole("button", { name: "Нова мова" }).click();
  await expect(page.getByRole("dialog", { name: "Нова мова" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Нова мова" })).toHaveCount(0);

  // Invalid ICU keeps save disabled; a valid edit enables it.
  await page.goto("/command-deck/design/prototypes/localization-center/preview?scope=kanagawa&scenario=translations-workspace");
  const workspaceTab = page.getByRole("tab", { name: "Переклади" });
  await hydrated(workspaceTab);
  await workspaceTab.click();
  await page.getByRole("button", { name: "auth.login.submit" }).click();
  const draft = page.getByLabel("Редагований переклад");
  await draft.fill("{count, plural, one {# article} other {# articles}");
  await expect(page.getByRole("button", { name: "Зберегти" })).toBeDisabled();
  await draft.fill("Sign in now");
  await expect(page.getByRole("button", { name: "Зберегти" })).toBeEnabled();

  // The prototype is a local simulation. The shell's touchPresence beacon is app-wide and is excluded, as in the other Studio tests.
  expect(
    api.mutations
      .slice(mutationsBefore)
      .filter((query) => !query.includes("touchPresence")),
  ).toEqual([]);
});
