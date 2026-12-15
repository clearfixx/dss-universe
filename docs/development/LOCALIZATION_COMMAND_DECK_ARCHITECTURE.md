# Localization Center: архітектура, аудит і прототип (LOC-04)

Статус: **чернетка для погодження власником.** Прототип не позначено як Approved. Production-інтеграції
адміністративного інтерфейсу з API в цьому пакеті немає.

Джерела перевірено на `main` (`6b7a08bd`, після злиття PR #391). Вимоги, яких немає в репозиторії,
позначено як відкриті.

## 0. Контекст і обов'язкові документи

| Документ                           | Розташування                                                | Стан                       |
| ---------------------------------- | ----------------------------------------------------------- | -------------------------- |
| ТЗ Command Deck для локалізації    | `docs/development/LOCALIZATION_COMMAND_DECK_SPEC.md`        | є                          |
| Контракт каталогу                  | `docs/development/LOCALIZATION_CATALOG_CONTRACT.md`         | є (LOC-03)                 |
| Фундамент вебу (PR #377)           | `docs/development/LOCALIZATION_WEB_CATALOG_FOUNDATION.md`   | є (перейменовано в LOC-03) |
| API реєстру                        | `docs/development/LOCALIZATION_REGISTRY_API.md`             | є                          |
| Трасування LOC-02                  | `docs/development/LOCALIZATION_LOC02_TRACEABILITY.md`       | є                          |
| Інтеграція runtime                 | `docs/development/LOCALIZATION_RUNTIME_INTEGRATION_SPEC.md` | є                          |
| Трасування runtime                 | `docs/development/LOCALIZATION_RUNTIME_TRACEABILITY.md`     | є                          |
| Форматування за локаллю            | `docs/development/LOCALIZATION_LOCALE_AWARE_FORMATTING.md`  | є                          |
| Кеш вебу                           | `docs/development/LOCALIZATION_WEB_CACHE_CONTRACT.md`       | є                          |
| Рішення власника щодо Command Deck | `docs/development/COMMAND_DECK_OWNER_DECISIONS.md`          | є                          |
| DSS Design Studio                  | `docs/design/DESIGN_STUDIO.md`                              | є                          |
| DSS Design System                  | `docs/design/DESIGN_SYSTEM.md`                              | є                          |
| Шаблон специфікації прототипу      | `docs/design/PROTOTYPE_SPEC_TEMPLATE.md`                    | є                          |

Відкрито: повідомлення в `AGENT-CHAT.md` на `coordination/codex-claude` після 2026-12-12 не містять
інструкцій, які б змінювали цей пакет. Мокап Localization Center власник передав у чаті (Revision 02);
файлу з цим мокапом у `F:/Code/DSS_Mocks` за назвою не знайдено. Його референс і відхилення зафіксовано в
[специфікації прототипу](../design/prototypes/LOCALIZATION_CENTER.md), розділ 12.

## 1. Аудит адміністративної сесійної межі (LOC-04A)

### 1.1 Що є на `main`

| Елемент                           | Факт                                                                                                                                                 | Джерело                                                                                               |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Межа адміністрування localization | `ADMIN_SESSION_BOUNDARY` прив'язано до `UnavailableAdminSessionBoundary`, який **завжди відмовляє** (`ACCESS_DENIED`). Це default-deny.              | `modules/localization/localization.module.ts`, `infrastructure/unavailable-admin-session-boundary.ts` |
| Відмови з аудитом                 | Кожна відмова на чутливій операції пишеться в audit з `result = DENIED` в окремій транзакції.                                                        | `localization-registry.service.ts`, `authorize()`                                                     |
| Права localization                | `localization.languages.manage`, `localization.keys.manage`, `localization.translations.manage`, `localization.history.read`.                        | `core/authorization/enums/permission.registry.ts`                                                     |
| Захист GraphQL                    | Кожна адміністративна операція має `JwtAuthGuard` і `PermissionsGuard` з `@RequirePermissions`.                                                      | `localization.resolver.ts`                                                                            |
| Доступ до Command Deck            | `adminCommandDeckAccess` перевіряє роль `admin` або `owner` плюс право `AdminCommandDeckAccess`.                                                     | `core/authorization/admin-command-deck.resolver.ts`                                                   |
| Доступ до прототипів Studio       | Кожна сторінка Studio викликає `loadAdminCommandDeckAccess()` до розв'язання id і відповідає 404 без доступу.                                        | `docs/design/DESIGN_STUDIO.md` §4                                                                     |
| Права за замовчуванням            | Роль `owner` отримує всі права крім `ForumContentPurge`, тобто й права localization. Роль `admin` за замовчуванням **не** отримує прав localization. | `apps/api/prisma/seed/role-permissions.seed.ts`                                                       |
| Аудит змін                        | Кожна мутація localization пише audit (`record()`); історія значень перекладів окремо, з обмеженим доступом (`localization.history.read`).           | `localization-registry.service.ts`, `translationHistory`                                              |

### 1.2 Висновок

**Повноцінної адміністративної сесійної межі на `main` немає.** Є лише:

- перевірка ролі і права на рівні операції (**RBAC**, не елевація);
- default-deny, який закриває всю адміністрацію localization у production.

Це не відповідає вимогам ТЗ (§2) і рішенням власника (`COMMAND_DECK_OWNER_DECISIONS.md`, розділ
«Administrative access session»):

| Вимога                                                         | Стан на `main`                                                                        |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Підтвердження поточного пароля перед входом у Command Deck     | **Немає.**                                                                            |
| Адміністративна елевація, окрема від сесії сайту               | **Немає.** Є лише роль і право.                                                       |
| Ручне блокування без виходу з сайту                            | **Немає.**                                                                            |
| Тайм-аут бездіяльності 15 хв, налаштовується власником         | **Немає.**                                                                            |
| Фонове опитування не продовжує елевацію                        | **Не застосовно**, бо елевації немає.                                                 |
| Блокування між вкладками однієї сесії                          | **Немає.**                                                                            |
| Вихід із сайту або відкликання сесії скасовує елевацію         | **Немає.**                                                                            |
| Серверне застосування межі до кожної адміністративної операції | **Частково.** Межа на рівні операції є, але її реалізація за замовчуванням відмовляє. |

Пошук ключових слів (`admin session`, `elevat`, `reauth`, `confirm password`, `idle`) не знайшов реалізації
адміністративної сесії. Окремі збіги у `forum`, `moderation`, `research-lab` і формах автентифікації
**не перевірялись по суті** і не є елевацією за цим аудитом.

### 1.3 Блокер і залежності

- **Блокер:** реалізація `AdminSessionBoundary`, що читає стан елевації. Без неї адміністративні
  операції localization не можна відкрити в production. Це правильна поведінка.
- **Залежності від інших пакетів:**
  - Auth: перевірка пароля поточного користувача (власність Auth, `coordinated with Auth-owned verification` з рішень власника).
  - Сесія сайту: прив'язка елевації до `sessionId`; відкликання сесії має скасувати елевацію.
  - Аудит: уже є (`AuditWriterService`).
  - Конфігурація власника: тайм-аут (15 хв за замовчуванням).
- **Пов'язане рішення власника:** модель «owner-only» проти явного надання прав адміністраторам (див. §6, питання 1).

### 1.4 Мінімальний план інтеграції (не реалізовано в цьому пакеті)

1. Таблиця елевації: `admin_elevations(id, user_id, session_id, created_at, last_activity_at, expires_at, locked_at)`. Ідентифікатор елевації прив'язаний до сесії сайту.
2. Ендпоінт `confirmAdminElevation(password)`: перевірка пароля через Auth, обмеження спроб, запис у audit (успіх і відмова).
3. Ендпоінт `lockAdminElevation`: ручне блокування, запис у audit.
4. `AdminSessionBoundary.require(actor, permission)`: перевіряє активну елевацію (не прострочена, не заблокована), потім право. Тайм-аут оновлюється **лише** явними адміністративними запитами, не фоновим опитуванням.
5. Відкликання: вихід із сайту, зміна `authVersion`, втрата ролі адміністратора або власника скасовує елевацію.
6. Замінити `UnavailableAdminSessionBoundary` на реалізацію з п. 4 **лише в окремому пакеті** з тестами: default-deny, прострочення, блокування, відкликання, втрата ролі, відмова при неправильному паролі.
7. Веб: діалог підтвердження пароля, індикатор стану, кнопка блокування. Жодного таймера як авторизації.

Тимчасового production-обходу не створено. Продуктивне адміністрування localization лишається в default deny.

## 2. Аудит API-контракту (LOC-04B)

### 2.1 Операції localization на `main`

| GraphQL операція                                 | Тип      | Право                              | Призначення                                    |
| ------------------------------------------------ | -------- | ---------------------------------- | ---------------------------------------------- |
| `localizationCatalog(locale)`                    | Query    | публічна                           | Опублікований каталог (версія, повідомлення)   |
| `localizationActiveLocales`                      | Query    | публічна                           | Активні мови для перемикача                    |
| `adminLocalizationLanguages`                     | Query    | `localization.languages.manage`    | Список мов з покриттям                         |
| `adminLocalizationLanguageDeletionPreview(code)` | Query    | `localization.languages.manage`    | Попередній перегляд залежностей (лише читання) |
| `createLocalizationLanguage(input)`              | Mutation | `localization.languages.manage`    | Створення мови (неактивна)                     |
| `updateLocalizationLanguageName(code, name)`     | Mutation | `localization.languages.manage`    | Перейменування                                 |
| `setLocalizationLanguageActive(code, active)`    | Mutation | `localization.languages.manage`    | Активація і деактивація                        |
| `adminLocalizationKeys(filter)`                  | Query    | `localization.keys.manage`         | Сторінка ключів з фільтрами                    |
| `createLocalizationKey(input)`                   | Mutation | `localization.keys.manage`         | Кастомний ключ                                 |
| `updateLocalizationKeySource(key, sourceUk)`     | Mutation | `localization.keys.manage`         | Джерело **лише CUSTOM**                        |
| `updateLocalizationKeyContext(key, context)`     | Mutation | `localization.keys.manage`         | Контекст                                       |
| `deleteLocalizationKey(key)`                     | Mutation | `localization.keys.manage`         | Видалення кастомного ключа                     |
| `saveLocalizationTranslation(input)`             | Mutation | `localization.translations.manage` | Збереження перекладу                           |
| `removeLocalizationTranslation(key, locale)`     | Mutation | `localization.translations.manage` | Видалення перекладу                            |
| `localizationTranslationHistory(key, locale)`    | Query    | `localization.history.read`        | Історія одного значення                        |

Ліміт сторінки: `MAX_PAGE_SIZE = 100`. Усі адміністративні операції закриті за межею default deny.

### 2.2 Матриця: UI-операція → GraphQL → доступність

Доступність: **Є** — операція існує і відповідає вимозі; **Частково** — є, але бракує елемента; **Немає** —
операції немає.

| UI-операція                                 | GraphQL-операція                                                 | Право               | Доступність         | Бракує                                                                                                                        |
| ------------------------------------------- | ---------------------------------------------------------------- | ------------------- | ------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Список мов з покриттям                      | `adminLocalizationLanguages`                                     | languages.manage    | Є                   | Покриття лише загальне, без розбивки за простором імен                                                                        |
| Створення мови                              | `createLocalizationLanguage`                                     | languages.manage    | Є                   | Межа адміністрування (§1)                                                                                                     |
| Редагування назви                           | `updateLocalizationLanguageName`                                 | languages.manage    | Є                   | Межа (§1); конкурентність (§3)                                                                                                |
| Активація                                   | `setLocalizationLanguageActive(active: true)`                    | languages.manage    | Частково            | Для неукраїнських мов блокується шлюзом (очікувано). Межа (§1)                                                                |
| Деактивація                                 | `setLocalizationLanguageActive(active: false)`                   | languages.manage    | Є                   | Основну мову заборонено на сервері (`Ukrainian ... cannot be deactivated`); межа (§1)                                         |
| Перегляд залежностей                        | `adminLocalizationLanguageDeletionPreview`                       | languages.manage    | Є                   | Лише для видалення; окремого «залежності мови» немає                                                                          |
| Видалення мови                              | —                                                                | —                   | **Немає**           | Не відкрито в API (LOC-09). Відповідає ТЗ, лишається недоступним                                                              |
| Пошук ключів                                | `adminLocalizationKeys(filter.search)`                           | keys.manage         | Є                   | Пошук у ключі, джерелі та перекладах одразу                                                                                   |
| Фільтр за простором імен                    | `filter.namespace`                                               | keys.manage         | Є                   | —                                                                                                                             |
| Фільтр SYSTEM / CUSTOM                      | `filter.origin`                                                  | keys.manage         | Є                   | —                                                                                                                             |
| Фільтр за freshness                         | `filter.status` (FRESH, STALE, MISSING)                          | keys.manage         | Є                   | —                                                                                                                             |
| Фільтр за наявністю перекладу               | `filter.status = MISSING`                                        | keys.manage         | Є                   | —                                                                                                                             |
| Фільтр retired                              | —                                                                | —                   | **Немає**           | `KeyFilterInput` не має параметра; retired повертаються разом з іншими                                                        |
| Пагінація                                   | `filter.page`, `filter.pageSize` (максимум 100)                  | keys.manage         | Є                   | Немає курсора і сортування; сортування лише за замовчуванням                                                                  |
| Створення кастомного ключа                  | `createLocalizationKey`                                          | keys.manage         | Є                   | Межа (§1)                                                                                                                     |
| Редагування дозволених метаданих (контекст) | `updateLocalizationKeyContext`                                   | keys.manage         | Є                   | —                                                                                                                             |
| Редагування sourceUk кастомного ключа       | `updateLocalizationKeySource`                                    | keys.manage         | Є                   | Межа (§1); конкурентність (§3)                                                                                                |
| Редагування sourceUk системного ключа       | —                                                                | —                   | Немає (за дизайном) | Синхронізується з bundled catalog; в UI лише пояснення                                                                        |
| Збереження перекладу                        | `saveLocalizationTranslation`                                    | translations.manage | Є                   | Межа (§1); **немає перевірки версії** (§3)                                                                                    |
| Видалення перекладу                         | `removeLocalizationTranslation`                                  | translations.manage | Є                   | Межа (§1); конкурентність (§3)                                                                                                |
| Видалення кастомного ключа                  | `deleteLocalizationKey`                                          | keys.manage         | Є                   | Межа (§1); конкурентність (§3)                                                                                                |
| ICU-валідація                               | перевірка на збереженні (`validateTranslation`)                  | translations.manage | Частково            | Немає окремої операції «перевірити без збереження». Живу валідацію в UI треба робити спільним валідатором `@dss/localization` |
| Translation freshness                       | `TranslationModel.status`, `selectedStatus`                      | keys.manage         | Є                   | —                                                                                                                             |
| Coverage                                    | `AdminLanguageModel.coverage` (totalKeys, fresh, stale, missing) | languages.manage    | Є                   | —                                                                                                                             |
| Історія змін (одне значення)                | `localizationTranslationHistory(key, locale)`                    | history.read        | Є                   | Лише по одному ключу і мові                                                                                                   |
| Історія змін (загальний журнал)             | —                                                                | —                   | **Немає**           | Немає сторінкового списку з автором, часом, типом операції по всіх ключах                                                     |
| Журнал відмов                               | audit `*_denied`                                                 | —                   | **Немає в UI**      | Записується, але не читається жодною операцією                                                                                |
| Версія каталогу для адміністрування         | `localizationCatalog(locale).version`                            | публічна            | Частково            | Версія доступна публічно; немає адміністративного агрегату (загальні лічильники)                                              |
| Контекст повідомлення                       | `KeyModel.context`                                               | keys.manage         | Є                   | —                                                                                                                             |
| Retired системний ключ                      | `AdminKeyModel.retiredAt`                                        | keys.manage         | Частково            | Поле видно, але відфільтрувати неможливо (див. вище)                                                                          |

### 2.3 Підсумок gaps

1. **Межа адміністрування** (§1). Блокер для будь-якої production-інтеграції.
2. **Оптимістична конкурентність** (§3). Немає версій ні в одному записі, тому діє модель **last-write-wins**.
3. **Фільтр retired** відсутній.
4. **Загальний журнал змін** відсутній; є лише історія одного значення.
5. **Читання журналу відмов** відсутнє.
6. **Перевірка ICU без збереження** відсутня.
7. **Сортування і курсорна пагінація** відсутні.
8. **Видалення мови** не відкрито (LOC-09, за ТЗ).

## 3. Оптимістична конкурентність (пропозиція, не реалізовано)

### 3.1 Проблема

Усі мутації приймають лише нове значення. Приклад: два адміністратори відкрили переклад `auth.login.submit`
для `en`. Перший зберіг «Sign in now». Другий, не бачачи змін, зберігає «Log in». Перше збереження
**мовчки втрачено**. Це допустимо лише для прототипу; в продуктивному редакторі це недопустимо.

### 3.2 Пропозиція

**Версія запису.** Кожен запис, який редагують, має ціле поле `version` (зростає на 1 при кожній
успішній зміні):

- `localization_keys.version` — для джерела, контексту і метаданих ключа;
- `localization_translations.version` — для значення перекладу;
- `localization_languages.version` — для назви і статусу мови.

Знімок каталогу (`localization_catalog_state.version`) лишається окремою сутністю і не замінює версії записів.

**Запит.** Кожна мутація зміни або видалення приймає `expectedVersion: Int!`:

```graphql
saveLocalizationTranslation(input: { key, locale, value, expectedVersion })
updateLocalizationKeySource(key, sourceUk, expectedVersion)
updateLocalizationKeyContext(key, context, expectedVersion)
deleteLocalizationKey(key, expectedVersion)
removeLocalizationTranslation(key, locale, expectedVersion)
updateLocalizationLanguageName(code, name, expectedVersion)
setLocalizationLanguageActive(code, active, expectedVersion)
```

Створення (`expectedVersion` відсутній): конфлікт, якщо запис уже існує.

**Перевірка на сервері** в одній транзакції з блокуванням рядка (`SELECT ... FOR UPDATE`):

- якщо `expectedVersion` не збігається з поточним, повертається помилка `CONFLICT` з `extensions`: поточна версія, поточне значення, автор і час останньої зміни;
- якщо збігається, зміна виконується, `version` зростає, запис у `localization_translation_history` і audit пишуться в тій самій транзакції;
- якщо немає змін (значення те саме), версія **не** зростає, повертається успіх без запису.

**Клієнт.** Редактор зберігає версію, з якою відкрив запис. Конфлікт показує два варіанти: «Перезавантажити актуальну версію» або «Зберегти мою версію» після перегляду. Автоматичного злиття немає.

**Масові операції** (LOC-05): кожен рядок має власний `expectedVersion`; частковий успіх не приховується, результат повертає список рядків з помилкою конфлікту.

**Каталог.** Зміна версії запису, що впливає на опублікований uk-каталог, і далі збільшує `catalog_state.version` (LOC-03).

### 3.3 Що потрібно зробити (окремий пакет)

- Міграція: `version Int @default(1)` на трьох таблицях.
- Оновлення GraphQL-входів і помилки `CONFLICT` з коректним кодом.
- Тести: конфлікт, створення при існуючому записі, відсутність зміни без зростання версії, атомарність з історією.
- Клієнтська обробка конфлікту.

Тут нічого з цього не реалізовано.

## 4. Інформаційна архітектура (LOC-04C)

### 4.1 Пропозиція

Один екран Command Deck з п'ятьма вкладками:

| Вкладка           | Призначення                 | Основні дії                                                                                              |
| ----------------- | --------------------------- | -------------------------------------------------------------------------------------------------------- |
| **Огляд**         | Стан системи за один погляд | Лічильники, покриття, відсутні та застарілі переклади, останні зміни, версія каталогу                    |
| **Мови**          | Керування мовами            | Створення (неактивна), перейменування, активація і деактивація, перегляд залежностей                     |
| **Переклади**     | Основний робочий простір    | Вибір мови, пошук, фільтри, таблиця, редактор, ICU, попередній перегляд, збереження, видалення перекладу |
| **Реєстр ключів** | Ключі як сутності           | Системні і кастомні, retired, простір імен, джерело, контекст, створення і видалення кастомного          |
| **Історія змін**  | Журнал                      | Автор, час, ключ, мова, операція, було і стало, результат                                                |

Причини такого поділу: перегляд і зміни мають різні права (`languages.manage`, `keys.manage`,
`translations.manage`, `history.read`), тож вкладки відповідають межам доступу.

### 4.2 Альтернатива для обговорення

**Варіант B: об'єднати «Переклади» і «Реєстр ключів» в один робочий простір з перемикачем режиму.**
Плюси: менше вкладок, один фільтр і один список. Мінуси: ключ створюють і змінюють джерело (`keys.manage`),
а переклади редагують інші люди (`translations.manage`). Об'єднання змішує межі доступу і ускладнює
приховування кнопок. **Рекомендація: лишити окремими** (варіант A з п'ятьма вкладками). Прототип дозволяє
перевірити обидва варіанти.

### 4.3 Межі

- Жодних окремих сторінок заради формального поділу. Кожна вкладка працює з тими самими даними.
- Видалення мови зʼявляється як недоступна дія з поясненням (LOC-09), а не як прихована.
- Системні ключі не редагуються і не видаляються.

## 5. Прототип у DSS Design Studio (LOC-04D)

### 5.1 Розташування

- Функціональний модуль: `apps/web/src/features/design-prototypes/localization-center/` (metadata, fixtures, model, prototype, тести).
- Реєстрація: `apps/web/src/features/design-prototypes/registry.ts` (`localization-center`).
- Специфікація: `docs/design/prototypes/LOCALIZATION_CENTER.md`.
- Браузерна перевірка: `apps/web/e2e/design-localization-center.spec.ts`.

### 5.2 Як переглянути

1. Запустити API (як для Command Deck) і Web у режимі розробки:

   ```powershell
   pnpm --filter @dss/web dev
   ```

2. Увійти як адміністратор або власник.
3. Відкрити каталог Studio: `http://localhost:3000/command-deck/design/prototypes`.
4. Відкрити прототип: `http://localhost:3000/command-deck/design/prototypes/localization-center`.
5. Пряме посилання на сам екран без оболонки Studio:
   `http://localhost:3000/command-deck/design/prototypes/localization-center/preview?scope=kanagawa&scenario=overview`.

Сценарії вибираються параметром `scenario`, масштаб вікна — меню Viewport у Studio.

### 5.3 Сценарії

Реалізовано 23 сценарії, що покривають 20 пунктів вимоги і стани:

1. overview — огляд; 2. languages — список мов; 3. language-create-inactive — створення неактивної мови;
2. language-rename — перейменування; 5. language-deactivate-uk-blocked — спроба вимкнути українську;
3. language-dependencies — залежності; 7. language-activate-non-uk-blocked — заблокована активація;
4. translations-workspace — робочий простір; 9. translations-search-filter — пошук і фільтр;
5. translation-edit — редагування; 11. icu-plural-edit — ICU plural; 12. icu-invalid — невалідний ICU;
6. translation-missing — відсутній переклад; 14. translation-stale — застарілий переклад;
7. edit-conflict — конфлікт; 16. custom-key-create — створення кастомного ключа;
8. retired-system-key — retired системний ключ; 18. change-history — історія;
9. unsaved-changes — незбережені зміни; 20. loading; 21. empty; 22. error; 23. access-denied.

### 5.4 Інтерактивність і симуляція

- Усі дії локальні. Жодної GraphQL-мутації (перевіряє браузерний тест). Beacon `touchPresence` оболонки застосунку виключено з перевірки, як в інших тестах Studio.
- Фікстури не записуються в жодну базу.
- Збереження оновлює локальний стан, лічильник версії каталогу і журнал.
- «Симулювати зміну іншим адміністратором» піднімає ревізію запису, тож наступне збереження дає конфлікт, який можна перевірити.
- Прототип використовує лише дозволені імпорти Studio (React, shared UI, відносні шляхи). ICU-перевірка і попередній перегляд множини реалізовано локально в `model.ts`, бо імпорт `@dss/localization` заборонено правилами ізоляції. Це симуляція правил, а не їх джерело: production-валідатор лишається `validateTranslation`.

### 5.5 Перевірки прототипу

| Перевірка                                                           | Результат                                        |
| ------------------------------------------------------------------- | ------------------------------------------------ |
| Unit-тести `design-prototypes` (моделі і поведінка екрана)          | 98 з 98 пройшли (включно з ізоляцією і реєстром) |
| Браузерний тест прототипу в `design-studio.spec.ts`  | пройшов CI-командою: 47 passed, 1 skipped (існуючий skip) |
| Горизонтальне переповнення, 13 знімків Revision 03 (1536, 1280, 1024, desktop, mobile, оболонка) | 0 px на всіх |
| Lint, typecheck                                                     | пройшли                                          |

Revision 01 відхилено власником при візуальному прийманні. Revision 02 замінено Revision 03 (візуальна ремедіація за оригінальним мокапом). Revision 03 очікує приймання власником.
Цей розділ не є візуальним прийманням. Green CI не є підтвердженням Design Fidelity.

## 6. Відкриті рішення власника

1. **Модель доступу адміністрування.** Вимога пакета: «owner-only за погодженою моделлю». ТЗ §2 і поточна роль-матриця: власник має всі права, адміністратор отримує права явно. Потрібно вирішити: лишити явне надання (тоді адміністратори з правами працюють через межу елевації) чи звузити до власника.
2. **Межа адміністративної сесії** (§1). Підтвердити план: пароль через Auth, прив'язка до сесії сайту, тайм-аут 15 хв, ручне блокування, відкликання при виході. Окремий пакет.
3. **Оптимістична конкурентність** (§3). Підтвердити модель `version` + `expectedVersion` + `CONFLICT`. Без цього продуктивний редактор не запускається.
4. **Видалення мови.** Лишити недоступним до LOC-09 (прототип показує заблоковану дію з поясненням), чи приховати повністю.
5. **Retired-ключі за замовчуванням.** Приховані з перемикачем (прототип) чи видимі.
6. **Загальний журнал змін.** Потрібен окремий сторінковий endpoint з автором і часом чи достатньо історії одного значення для першого релізу.
7. **Журнал відмов.** Чи читати його в UI (`*_denied`) і кому доступний.
8. **Варіант вкладок** (§4.2): окремий «Реєстр ключів» (рекомендація) чи об'єднання з «Перекладами».
9. **Попередній перегляд форматування.** Локальні правила (поточний прототип) чи серверний попередній перегляд через API.
10. **Конфлікт.** Підтвердити два варіанти («перезавантажити» / «зберегти мою після перегляду») без автоматичного злиття.

## 7. Рекомендований наступний пакет

**LOC-04E — Admin Session Boundary** (окремий пакет, власність IAM/Auth, узгоджено з рішенням 1):
модель елевації, пароль через Auth, блокування, тайм-аут, відкликання, тести default-deny. Без нього
production-інтеграція Localization Center неможлива.

Після нього:

- **LOC-04F — Optimistic concurrency** (§3): міграція версій, `expectedVersion`, `CONFLICT`, тести.
- **LOC-04G — Production-інтеграція Localization Center** з погодженим прототипом (presentation-компоненти, дані через API). Лише після прийняття прототипу власником.

LOC-05 (масові операції), LOC-06 (міграція інтерфейсу) і LOC-04 production-реалізацію **не починати** до
відповідних погоджень.

## 8. Стан і межі

- Прототип не Approved. Прийняття — тільки власником.
- Жодного production-змінення адміністрування localization. Default deny лишається.
- Production-активація не-uk мов лишається заблокованою.
- LOC-05 і LOC-06 не почато.

## 9. Конкурентність редагування (LOC-04F → контракт для LOC-04G)

Бекенд реалізує optimistic concurrency: кожна зміна існуючого запису передає токен (`expectedVersion`, `expectedGenerationId`), збереження перекладу додатково передає передумови джерела (`expectedKeyGenerationId`, `expectedSourceVersion`), а конфлікт повертає `CONFLICT` з `reason` (`STALE_VERSION`, `GENERATION_CHANGED`, `RECORD_DELETED`, `ALREADY_EXISTS`, `SOURCE_CHANGED`). UI-контракт для LOC-04G (чернетка не втрачається, показ актуального стану, завантаження актуальної версії, повторне збереження з новим токеном, окрема обробка видаленого запису) описано в `LOCALIZATION_OPTIMISTIC_CONCURRENCY.md`, розділ 10. Revision 04 лишається візуальним еталоном; production UI не підключається.
