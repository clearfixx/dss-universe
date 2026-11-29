// One-off edit: grants authors the gate permission in the seed and translates
// the hidden-content dialog. Run from the repository root.
import { readFileSync, writeFileSync, rmSync } from "node:fs";

function edit(path, pairs) {
  let text = readFileSync(path, "utf8").replace(/\r\n/g, "\n");
  for (const [from, to] of pairs) {
    if (!text.includes(from)) throw new Error(`${path}: missing ${from}`);
    text = text.split(from).join(to);
  }
  writeFileSync(path, text);
}

rmSync("apps/api/prisma/migrations/placeholder", { force: true });

edit("apps/api/prisma/seed/role-permissions.seed.ts", [
  [
    `  user: [Permission.UsersRead],
  contributor: [Permission.UsersRead],
`,
    `  // Authors hide parts of posts where a section allows it.
  user: [Permission.UsersRead, Permission.ContentGatesConfigure],
  contributor: [Permission.UsersRead, Permission.ContentGatesConfigure],
`,
  ],
  [
    `  moderator: [
    Permission.UsersRead,
`,
    `  moderator: [
    Permission.ContentGatesConfigure,
    Permission.UsersRead,
`,
  ],
  [
    `  admin: [
    Permission.UsersRead,
`,
    `  admin: [
    Permission.ContentGatesConfigure,
    Permission.UsersRead,
`,
  ],
]);

edit("apps/web/src/features/editor/editor-content-gate-dialog.tsx", [
  ['label: "Account age (days)"', 'label: "Вік акаунта (днів)"'],
  ['label: "Comments"', 'label: "Коментарі"'],
  ['label: "Forum topics"', 'label: "Теми на форумі"'],
  ['label: "Publications"', 'label: "Публікації"'],
  ['label: "Reputation"', 'label: "Репутація"'],
  ['label: "User group"', 'label: "Група користувачів"'],
  [
    `      setError(
        reason instanceof Error
          ? reason.message
          : "Content Gate creation failed.",
      );`,
    `      // Server messages are English (and masked in production builds).
      setError(
        reason instanceof Error &&
          reason.message.includes("Insufficient permissions")
          ? "У вас немає права створювати приховані блоки."
          : "Не вдалося створити прихований блок. Перевірте умови й спробуйте ще раз.",
      );`,
  ],
  ['aria-label="Configure hidden content"', 'aria-label="Налаштування прихованого вмісту"'],
  ["<strong>Content Gate</strong>", "<strong>Прихований вміст</strong>"],
  ['aria-label="Close dialog"', 'aria-label="Закрити вікно"'],
  [
    `          Show the protected block when {operator === "ALL" ? "all" : "any"}{" "}
          requirements pass.`,
    `          {operator === "ALL"
            ? "Блок побачить той, хто виконує всі умови."
            : "Блок побачить той, хто виконує хоча б одну умову."}`,
  ],
  ['{value === "ALL" ? "All requirements" : "Any requirement"}', '{value === "ALL" ? "Усі умови" : "Будь-яка умова"}'],
  ["aria-label={`Requirement ${index + 1}`}", "aria-label={`Умова ${index + 1}`}"],
  ['aria-label="Required group"', 'aria-label="Потрібна група"'],
  ['aria-label="Required value"', 'aria-label="Потрібне значення"'],
  ['aria-label="Remove requirement"', 'aria-label="Прибрати умову"'],
  ['<Plus aria-hidden="true" size={16} /> Add requirement', '<Plus aria-hidden="true" size={16} /> Додати умову'],
  [
    `          Premium always bypasses ordinary gates with a visible notice.
          Moderation restrictions will override it.`,
    `          Premium відкриває такі блоки без виконання числових умов і бачить про
          це позначку. Обмеження модерації мають пріоритет.`,
  ],
  ["            Cancel\n", "            Скасувати\n"],
  ['{saving ? "Creating…" : "Create gate"}', '{saving ? "Створення…" : "Приховати"}'],
]);

edit("apps/web/src/features/editor/editor-content-gate-dialog.spec.tsx", [
  ['"Required value"', '"Потрібне значення"'],
  ['"Add requirement"', '"Додати умову"'],
  ['"Create gate"', '"Приховати"'],
]);

edit("apps/web/src/features/editor/dss-editor.tsx", [
  ['contentGate: { label: "Hidden content"', 'contentGate: { label: "Прихований вміст"'],
]);
