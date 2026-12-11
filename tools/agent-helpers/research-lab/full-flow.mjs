import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";
import path from "node:path";

const root = process.cwd();
const webRequire = createRequire(path.join(root, "apps/web/package.json"));
const apiRequire = createRequire(path.join(root, "apps/api/package.json"));
const { chromium } = webRequire("@playwright/test");
const { Client } = apiRequire("pg");
const api = "http://127.0.0.1:3111/api/graphql";
const site = "http://127.0.0.1:3100";
const suffix = randomUUID().slice(0, 8);
const database = new URL(process.env.DATABASE_URL ?? "postgresql://invalid/");
const expectedPort = process.env.DSS_RESEARCH_TEST_DB_PORT;
if (
  database.hostname !== "127.0.0.1" ||
  !expectedPort ||
  database.port !== expectedPort ||
  !/^\d{1,5}$/.test(expectedPort) ||
  database.username !== "dss_test" ||
  !database.pathname.startsWith("/dss_rl_ui_")
) {
  throw new Error(
    "Expected a dedicated disposable dss_rl_ui_* database on the configured loopback port.",
  );
}

function mediaIdIn(node) {
  if (node?.attrs?.mediaId) return node.attrs.mediaId;
  const children = Array.isArray(node?.content)
    ? node.content
    : node?.content
      ? [node.content]
      : [];
  for (const child of children) {
    const id = mediaIdIn(child);
    if (id) return id;
  }
  return null;
}

async function graph(query, variables = {}, token) {
  const response = await fetch(api, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ query, variables }),
  });
  const result = await response.json();
  if (!response.ok || result.errors?.length)
    throw new Error(
      JSON.stringify({ status: response.status, errors: result.errors }),
    );
  return result.data;
}

async function register(role) {
  const username = `rl${role}${suffix}`;
  const data = await graph(
    "mutation($input:RegisterInput!){register(input:$input){user{id} tokens{accessToken}}}",
    {
      input: {
        username,
        displayName: `RL ${role}`,
        email: `${username}@example.test`,
        password: `Phase11-${suffix}-strong!`,
      },
    },
  );
  return { id: data.register.user.id, token: data.register.tokens.accessToken };
}

async function main() {
  const author = await register("author");
  const guardian = await register("guardian");
  const moderator = await register("moderator");
  const db = new Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  try {
    const groupId = randomUUID();
    await db.query(
      'INSERT INTO access_groups (id, key, "displayName", "createdById", "updatedAt") VALUES ($1,$2,$3,$4,NOW())',
      [groupId, `rl-guardian-${suffix}`, "Research Guardian Test", guardian.id],
    );
    await db.query(
      'INSERT INTO access_group_capabilities ("groupId", key) VALUES ($1,$2)',
      [groupId, "KNOWLEDGE_FORGE_GUARDIAN"],
    );
    await db.query(
      'INSERT INTO access_group_memberships (id, "groupId", "subjectId", "grantedById") VALUES ($1,$2,$3,$4)',
      [randomUUID(), groupId, guardian.id, guardian.id],
    );
    const permission = await db.query(
      'INSERT INTO permissions (id, key, label, "updatedAt") VALUES ($1,$2,$3,NOW()) ON CONFLICT (key) DO UPDATE SET label=EXCLUDED.label RETURNING id',
      [randomUUID(), "research-lab.moderate", "Research Lab moderation"],
    );
    await db.query(
      'INSERT INTO user_permissions ("userId", "permissionId") VALUES ($1,$2)',
      [moderator.id, permission.rows[0].id],
    );
  } finally {
    await db.end();
  }

  const browser = await chromium.launch();
  try {
    const authorContext = await browser.newContext();
    await authorContext.addCookies([
      { name: "dss_access_token", value: author.token, url: site },
    ]);
    const authorPage = await authorContext.newPage();
    await authorPage.goto(`${site}/research/new`);
    await authorPage.getByRole("heading", { name: "Нова стаття" }).waitFor();
    await authorPage
      .getByRole("textbox", { name: "Заголовок" })
      .fill(`Тест Phase 11 ${suffix}`);
    await authorPage
      .getByRole("textbox", { name: "Адреса (slug)" })
      .fill(`phase-11-${suffix}`);
    await authorPage
      .getByRole("textbox", { name: "Короткий опис" })
      .fill("Наскрізний браузерний тест Research Lab.");
    await authorPage.getByRole("button", { name: "Зберегти чернетку" }).click();
    await authorPage.waitForURL(/\/research\/drafts\/[^/]+$/, {
      timeout: 30000,
    });
    console.log("PASS author creates draft through browser");
    await authorPage.getByRole("button", { name: "Прикріпити файл" }).click();
    await authorPage.locator('input[type="file"][multiple]').setInputFiles({
      name: `research-${suffix}.txt`,
      mimeType: "text/plain",
      buffer: Buffer.from(`Research Lab ${suffix}\n`),
    });
    await authorPage
      .getByText(`research-${suffix}.txt`)
      .first()
      .waitFor({ timeout: 90000 });
    await authorPage.getByRole("button", { name: "Зберегти чернетку" }).click();
    await authorPage.getByText(/Збережено версію/).waitFor({ timeout: 30000 });
    console.log("PASS author uploads Media into draft through browser");
    await authorPage
      .getByRole("textbox", { name: "Підсумок змін" })
      .fill("Перша публікація");
    await authorPage
      .getByRole("button", { name: "Надіслати на перевірку" })
      .click();
    await authorPage.waitForURL(/\/research\/drafts$/, { timeout: 30000 });
    console.log("PASS author submits revision through browser");

    const guardianContext = await browser.newContext();
    await guardianContext.addCookies([
      { name: "dss_access_token", value: guardian.token, url: site },
    ]);
    const guardianPage = await guardianContext.newPage();
    await guardianPage.goto(`${site}/research/review`);
    await guardianPage
      .getByRole("link", { name: /ревізія №1/i })
      .first()
      .click();
    await guardianPage
      .getByRole("heading", { name: `Тест Phase 11 ${suffix}` })
      .waitFor();
    await guardianPage.getByRole("button", { name: "Опублікувати" }).click();
    await guardianPage.waitForURL(/\/research\/review$/, { timeout: 30000 });
    console.log("PASS Guardian publishes revision through browser");

    const guestPage = await browser.newPage();
    await guestPage.goto(`${site}/research/uk/phase-11-${suffix}`);
    await guestPage
      .getByRole("heading", { name: `Тест Phase 11 ${suffix}` })
      .waitFor();
    console.log("PASS guest reads publication through browser");
    const published = (
      await graph(
        "query($language:String!,$slug:String!){researchPageByRoute(language:$language,slug:$slug){id documentJson}}",
        { language: "uk", slug: `phase-11-${suffix}` },
      )
    ).researchPageByRoute;
    const mediaId = mediaIdIn(JSON.parse(published.documentJson));
    if (!mediaId) throw new Error("Published document lost Media reference");
    const filePath = `${site}/research/files/${published.id}/${mediaId}`;
    const fileResponse = await guestPage.request.get(filePath);
    if (
      fileResponse.status() !== 200 ||
      !(await fileResponse.text()).includes(`Research Lab ${suffix}`)
    )
      throw new Error(
        `Published Media delivery failed: ${fileResponse.status()}`,
      );
    console.log("PASS published Media bytes delivered through browser proxy");

    await authorPage.goto(`${site}/research/uk/phase-11-${suffix}`);
    await authorPage
      .getByRole("textbox", { name: "Ваш коментар" })
      .fill(`Коментар ${suffix}`);
    await authorPage.getByRole("button", { name: "Коментувати" }).click();
    await authorPage.getByText(`Коментар ${suffix}`).waitFor();
    console.log("PASS author comments through browser");
    await authorPage.getByRole("button", { name: /^\+ / }).click();
    await authorPage.getByLabel("Загальна оцінка").getByText("1").waitFor();
    console.log("PASS author rates through browser");

    await guardianPage.goto(`${site}/research/uk/phase-11-${suffix}`);
    await guardianPage
      .getByRole("button", { name: "Запропонувати правку" })
      .click();
    await guardianPage.waitForURL(/\/research\/drafts\/[^/]+$/, {
      timeout: 30000,
    });
    await guardianPage
      .getByRole("textbox", { name: "Заголовок" })
      .fill(`Тест Phase 11 оновлено ${suffix}`);
    await guardianPage
      .getByRole("button", { name: "Зберегти чернетку" })
      .click();
    await guardianPage.getByText(/Збережено версію/).waitFor();
    await guardianPage
      .getByRole("textbox", { name: "Підсумок змін" })
      .fill("Правка Guardian");
    await guardianPage
      .getByRole("button", { name: "Опублікувати власну правку" })
      .click();
    await guardianPage.waitForURL(/\/research\/drafts$/, { timeout: 30000 });
    await guestPage.reload();
    await guestPage
      .getByRole("heading", { name: `Тест Phase 11 оновлено ${suffix}` })
      .waitFor();
    console.log("PASS Guardian self-publishes through browser");

    await guardianPage.goto(`${site}/research/uk/phase-11-${suffix}/history`);
    await guardianPage
      .getByRole("heading", { name: "Історія правок" })
      .waitFor();
    await guardianPage
      .getByRole("textbox", { name: "Причина відкату" })
      .first()
      .fill("Перевірка відкату");
    guardianPage.once("dialog", (dialog) => dialog.accept());
    await guardianPage
      .getByRole("button", { name: "Повернути цю ревізію" })
      .first()
      .click();
    await guardianPage
      .getByText("Створено новий запис історії відкату.")
      .waitFor();
    await guestPage.reload();
    await guestPage
      .getByRole("heading", { name: `Тест Phase 11 ${suffix}`, exact: true })
      .waitFor();
    console.log("PASS Guardian rolls back through browser");

    await guardianPage.goto(`${site}/research/uk/phase-11-${suffix}`);
    if (await guardianPage.getByRole("combobox", { name: "Аудиторія" }).count())
      throw new Error("Guardian must not receive moderation controls");
    const moderatorContext = await browser.newContext();
    await moderatorContext.addCookies([
      { name: "dss_access_token", value: moderator.token, url: site },
    ]);
    const moderatorPage = await moderatorContext.newPage();
    await moderatorPage.goto(`${site}/research/uk/phase-11-${suffix}`);
    await moderatorPage
      .getByRole("combobox", { name: "Аудиторія" })
      .selectOption("MEMBERS");
    await moderatorPage
      .getByRole("button", { name: "Зберегти доступ" })
      .click();
    await moderatorPage.getByText("Доступ оновлено.").waitFor();
    const protectedResponse = await guestPage.reload();
    console.log(
      "Guest protected status:",
      protectedResponse?.status(),
      "headings:",
      await guestPage.getByRole("heading").allTextContents(),
    );
    if (protectedResponse?.status() !== 404)
      throw new Error("Protected page remained accessible to guest");
    if ((await guestPage.request.get(filePath)).status() !== 404)
      throw new Error("Protected Media remained accessible to guest");
    if ((await authorPage.request.get(filePath)).status() !== 200)
      throw new Error("Protected Media is unavailable to member");
    await authorPage.reload();
    await authorPage
      .getByRole("heading", { name: `Тест Phase 11 ${suffix}`, exact: true })
      .waitFor();
    console.log(
      "PASS protected page hides from guest and remains visible to member",
    );

    await moderatorPage
      .getByRole("combobox", { name: "Аудиторія" })
      .selectOption("PUBLIC");
    await moderatorPage
      .getByRole("button", { name: "Зберегти доступ" })
      .click();
    await moderatorPage.getByText("Доступ оновлено.").waitFor();
    await guestPage.goto(`${site}/research?q=Phase%2011%20${suffix}`);
    await guestPage
      .getByRole("link", { name: `Тест Phase 11 ${suffix}` })
      .first()
      .waitFor();
    console.log("PASS publication appears in public search");
    await guestPage.close();
    await authorContext.close();
    await guardianContext.close();
    await moderatorContext.close();
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
