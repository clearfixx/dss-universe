# Prototype specification — Центр локалізації (Localization Center)

Prototype ID: localization-center
Module: command-deck
Version: 0.1.0
Status: draft
Approved revision: (порожньо; лише власник може погодити і записати ревізію)

Архітектура, аудит межі і API-матриця: [LOCALIZATION_COMMAND_DECK_ARCHITECTURE.md](../../development/LOCALIZATION_COMMAND_DECK_ARCHITECTURE.md).

## 1. Purpose

Адміністративний екран керування мовами інтерфейсу, перекладами, реєстром ключів і історією змін.
Прототип показує поведінку і стани. Він не підключений до API, нічого не записує і не є production-кодом.

## 2. Screen structure

Один екран Command Deck з вкладками: **Огляд**, **Мови**, **Переклади**, **Реєстр ключів**, **Історія змін**.
Заголовок містить версію каталогу і позначку «Симуляція · без змін у системі».

## 3. Layout

- Ширина контенту обмежена `max-w-6xl`; сітка лічильників два стовпці на mobile, чотири на desktop.
- Таблиці у контейнері `overflow-x-auto` з `relative`, щоб візуально прихований заголовок не розширював сторінку.
- Редактор перекладу — картка під таблицею в робочому просторі. На desktop може стати бічною панеллю (варіант для обговорення).

## 4. Shared components

Table, Tabs, Button, Badge, Card, Input, Textarea, Select, Field, Dialog, Alert, EmptyState, ErrorState, LoadingState, Skeleton.
Нових примітивів не створено. Жодних змін токенів, радіусів чи shared recipes.

## 5. Semantic tokens

Лише наявні ролі: `bg-muted`, `text-muted-foreground`, `bg-primary`, `border-border`, варіанти Badge `success`, `warning`, `destructive`, `info`, `secondary`. Нових глобальних токенів немає.

## 6. Responsive behavior

Mobile 390, Tablet 768, Laptop 1280, Desktop 1440, Full width. Перевірено горизонтальне переповнення на 390 і 1440 для 12 ключових екранів: 0 px. Табличні дані прокручуються всередині контейнера.

## 7. Interaction behavior

- Вкладки перемикаються без перезавантаження; зміна вкладки з незбереженим редактором питає підтвердження.
- Мови: створення (неактивна, валідація коду BCP-47), перейменування, залежності, вимкнення. Кожна дія пояснює результат через повідомлення.
- Переклади: пошук, фільтри (мова, простір, походження, статус), пагінація; редактор з живою валідацією ICU і попереднім переглядом; збереження вимкнене, поки чернетка невалідна або незмінна.
- Конфлікт: якщо ревізія змінилась, збереження не перезаписує чуже значення. Дві дії: перезавантажити або зберегти мою версію.
- Реєстр: створення кастомного ключа, редагування джерела лише CUSTOM, видалення кастомного з діалогом підтвердження.
- Симуляції: «Симулювати зміну іншим адміністратором», видалення перекладу, збереження (оновлює локальний лічильник версії каталогу).

## 8. Scenarios

Сценарії визначені в `SCENARIO_SETUPS` (`model.ts`) і в `metadata.ts`. Список з 23 пунктів:
overview, languages, language-create-inactive, language-rename, language-deactivate-uk-blocked,
language-dependencies, language-activate-non-uk-blocked, translations-workspace, translations-search-filter,
translation-edit, icu-plural-edit, icu-invalid, translation-missing, translation-stale, edit-conflict,
custom-key-create, retired-system-key, change-history, unsaved-changes, loading, empty, error, access-denied.

## 9. Accessibility

- Вкладки — Radix Tabs з навігацією стрілками.
- Ключ у таблиці — кнопка, а не лише рядок, тож фокус і Enter працюють.
- Поля мають `label`, помилки прив'язані через `aria-describedby`, `aria-invalid` ставиться при помилці.
- Повідомлення про стан — `role="status"` або `role="alert"`.
- Діалоги Radix: фокус повертається, Escape закриває. Коли діалог відкритий, решта сторінки отримує `aria-hidden`, тому заголовок у тестах перевіряється селектором.
- Не перевірено: повний прохід клавіатурою, контрастність Kanagawa на всіх станах, озвучення екранними читачами.

## 10. Functional invariants

- Українська — основна мова; вимкнути її не можна (дія показує причину).
- Нова мова створюється неактивною.
- Активація неукраїнської мови заблокована production-шлюзом; прототип показує причину.
- Видалення мови недоступне (LOC-09); дія присутня з поясненням.
- SYSTEM-ключі не перейменовуються і не видаляються; їх джерело синхронізується з bundled catalog.
- Кастомний ключ створюється з форматом `простір.назва` без дефісів.
- Збереження вимагає валідний ICU і наявність усіх змінних джерела.
- Retired-ключі приховані за замовчуванням.
- Жодних GraphQL-мутацій з прототипу (перевіряє браузерний тест). Beacon `touchPresence` оболонки виключено, як в інших тестах Studio.

## 11. Protected areas

Прототип не змінює: `packages/design-system` (токени, recipes), production-модулі Command Deck, API, схему БД, права доступу, production-каталог, `request.ts` і runtime вебу.

## 12. Production handoff

Після погодження власником можна винести в production-компоненти: таблиця мов, таблиця ключів, редактор, діалоги, журнал. Дані, конфлікт за версією, межа адміністрування і запити лишаються в production-контейнері. Фікстури і симуляційні обробники в production не переходять.

## 13. Acceptance criteria

- Усі 23 сценарії відкриваються без помилок.
- Інтерактивність: вкладки, фільтри, пагінація, діалоги, форми, валідація, конфлікт, незбережені зміни.
- Жодного горизонтального переповнення на 390 і 1440 для ключових екранів.
- Unit-тести і браузерний smoke пройшли.
- Прототип не позначено як Approved до візуального прийняття власником.

## 14. Verification results

| Перевірка                                                  | Результат         |
| ---------------------------------------------------------- | ----------------- |
| Unit: `design-prototypes` (включно з ізоляцією і реєстром) | пройшли           |
| Browser smoke: `e2e/design-localization-center.spec.ts`    | пройшов           |
| Existing Design Studio browser spec                        | пройшов           |
| Overflow 390 / 1440, 12 екранів                            | 0 px              |
| Lint і typecheck web                                       | пройшли           |
| Візуальне прийняття власником                              | **не виконано**   |
| Firefox, Safari, touch, Windows High Contrast              | **не перевірено** |
