# LOC-04 Traceability: Localization Center (architecture and prototype)

Пакет: LOC-04 Architecture & Prototype. Основний документ: [LOCALIZATION_COMMAND_DECK_ARCHITECTURE.md](LOCALIZATION_COMMAND_DECK_ARCHITECTURE.md).
Специфікація прототипу з ревізіями: [LOCALIZATION_CENTER.md](../design/prototypes/LOCALIZATION_CENTER.md).

| Вимога                                                    | Статус                                  | Доказ                                                                                                  |
| --------------------------------------------------------- | --------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| PR #391 злито в main                                      | Done                                    | `6b7a08bd` (squash)                                                                                    |
| LOC-04A: аудит адміністративної межі                      | Done (аудит)                            | §1 архітектури                                                                                         |
| Межа адміністрування: повноцінної сесії немає             | **Блокер, відкрито**                    | `UnavailableAdminSessionBoundary` (default deny)                                                       |
| Межа: план інтеграції описано, не реалізовано             | Done (план)                             | §1.4 архітектури                                                                                       |
| LOC-04B: матриця UI → GraphQL → доступність               | Done                                    | §2.2 архітектури                                                                                       |
| LOC-04B: gaps API зафіксовано                             | Done                                    | §2.3 архітектури                                                                                       |
| LOC-04B: пропозиція optimistic concurrency                | Done (пропозиція)                       | §3 архітектури                                                                                         |
| Optimistic concurrency реалізовано                        | Done (LOC-04F)                          | `LOCALIZATION_OPTIMISTIC_CONCURRENCY.md`, міграція `20261215100000`, тест `localization-optimistic-concurrency.e2e-spec.ts`
| LOC-04C: інформаційна архітектура і альтернатива          | Done                                    | §4 архітектури                                                                                         |
| LOC-04D: прототип у Design Studio, Revision 01            | **Visual acceptance rejected**          | Власник: UI/UX не відповідає мокапу; функціональна і архітектурна частини не відхилені. Специфікація, розділ 0 |
| 23 сценарії прототипу                                     | Done (Revision 01 і 02)                 | `model.ts` (`SCENARIO_SETUPS`), `metadata.ts`                                                          |
| Коректна семантика покриття (uk = джерело, без 0%)        | Done (Revision 02)                      | `coverageOf` (`effective` vs editorial), тести в `model.spec.ts`, специфікація розділ 7                |
| Design fidelity: Огляд за мокапом                         | Revision 04: **прийнято власником** (візуальний напрям, 2026-12-13) | Hero «Локалізація», KPI-ряд з п’яти карток, аналітика 41/29/28, AI-картка без операцій. Знімок `revision-03/control-1536x1024-overview.png` |
| Design fidelity: Revision 02 (попередня спроба)           | Замінено Revision 03                     | Знімки `revision-02/` збережено як історію                                                  |
| Design fidelity: робочий простір з панеллю редагування    | Revision 04: **прийнято власником** (візуальний напрям, 2026-12-13) | Таблиця 71% і редактор 29% на `xl`, прапорці мов, місця використання (демо). Знімок `revision-03/desktop-translations-workspace.png` |
| Design fidelity: Мови, Реєстр, Історія в одній системі    | Частково                                | Та сама система карток і таблиць. Точні відступи і дії в рядку ще потребують полірування, див. розділ 12 |
| Таблиця відхилень від мокапу (Reference → Implementation → Deviation → Reason) | Done                  | `LOCALIZATION_CENTER.md`, розділ 12                                                                    |
| Симуляція без GraphQL-мутацій                             | Done                                    | браузерний тест перевіряє нуль GraphQL-мутацій (крім `touchPresence` оболонки)                         |
| Горизонтальне переповнення                                | Done (0 px)                             | 9 знімків Revision 02: 6 desktop, 2 mobile, оболонка                                                   |
| Unit, lint, typecheck                                     | Done                                    | 98 з 98 unit, lint і typecheck пройшли на Revision 02                                                  |
| Browser smoke CI-командою на Revision 02                  | Done: 47 passed, 1 skipped (існуючий skip) |
| Візуальне приймання власником Revision 02                 | Замінено Revision 04                            | прототип не Approved                                                                                   |
| Визначення моделі доступу owner-only чи явне надання      | **Відкрито (рішення 1)**                | §6 архітектури                                                                                         |
| Видалення мови (LOC-09)                                   | Не відкрито (за планом)                 | —                                                                                                      |
| LOC-05 масові операції                                    | Не почато (за вимогою)                  | —                                                                                                      |
| LOC-06 міграція інтерфейсу                                | Не почато (за вимогою)                  | —                                                                                                      |
| LOC-04 production-реалізація                              | Не почато (за вимогою)                  | —                                                                                                      |

## Фінальне приймання LOC-04 (Revision 04, 2026-12-13)

| Вимога | Статус | Примітка |
| --- | --- | --- |
| Візуальний напрям Revision 04 | Прийнято власником | Статус прототипу draft, Approved не встановлено |
| Revision 05 | Не починати | За рішенням власника |
| Повноширинна Toolbar із вкладками й контекстними діями | Відкладено до production | Інтегрувати, якщо такі дії потрібні |
| Заміна самописного ICU parser/formatter на `@dss/localization` та next-intl | Відкладено до production | Вимога production implementation |
| Спільні production validators | Відкладено до production | Вимога production implementation |
| Демо-показники активності та місця використання | Не переносити як реальні дані | Вимога production implementation |
| AI Translation | Заглушка | Не підключено |
| Production activation gate | Чинний, не змінено | — |
| Admin Session Boundary | Відкритий блокер | §1 архітектури |
| Optimistic concurrency | Не реалізовано | §3 архітектури |
| LOC-05, LOC-06, production API | Не почато / не підключено | За вимогою |

## LOC-04E: Admin Session Boundary (серверна реалізація, 2026-12-13)

Статус: серверна частина реалізована на гілці `feat/admin-session-boundary`. Command Deck UI і browser E2E реалізовано і перевірено (фінальна верифікація, §17); прив’язка до production не виконана (default deny), відкриті пункти — §17.5 (див. `ADMIN_SESSION_BOUNDARY.md` §15.4). Production лишається на `UnavailableAdminSessionBoundary`.

| Вимога | Статус | Посилання |
| --- | --- | --- |
| AS-01 idle 15 хв (owner-configurable) | Реалізовано | `ADMIN_SESSION_BOUNDARY.md` §15.1 |
| AS-02 absolute 8 год | Реалізовано | §15.1 |
| AS-03 activity лише після успішних адмін-операцій | Реалізовано | `admin-elevation-activity.interceptor.ts` |
| AS-04 5 спроб за 15 хв на користувача між сесіями | Реалізовано (Redis, резервування, звільнення прив'язане до токена вікна). Тести на реальному Redis: конкуренція, пізнє звільнення, нове вікно, активний lock, відмова Redis | `admin-elevation-attempt-limiter.ts`, `admin-elevation.e2e-spec.ts` (§18) |
| AS-05 CSRF / Origin | Реалізовано для адмін-мутацій GraphQL. Транспортний контракт і fail closed (без fallback-секрету) задокументовано; негативні тести є. REST і Server Actions адмін-ендпоінтів не мають | `admin-csrf.guard.ts`, `AUTH_SESSION_LIFECYCLE.md` (транспортний контракт), §18 |
| AS-06 fail closed, розмежування помилок | Реалізовано | `admin-elevation.errors.ts` |
| AS-07 елевація через permission | Реалізовано (мутації вимагають `admin.command-deck.access`) | `admin-elevation.resolver.ts` |
| AS-08 аудит доступний Owner | Читання реалізовано: лише Owner (`AdminOwnerGuard`) і підвищена сесія; сирі IP і User-Agent не повертаються. Відкрито: політика зберігання IP/UA (рішення власника) | `admin-elevation.resolver.ts` (`adminElevationAuditLog`), §18 |
| AS-09 retention 365 днів без автоматичного видалення | Рішення зафіксовано; cleanup не реалізовано за рішенням | `ADMIN_SESSION_BOUNDARY.md` §9 |
| AS-10 міграція `AdminElevation` | Реалізовано | `20261213100000_admin_elevation` |
| AS-11 role-based перевірки Command Deck | Перевірка ролі збережена, бо не зайва (§15.3) | `admin-command-deck.resolver.ts` |
| AS-12 документ інтегровано з реалізацією | Реалізовано | `ADMIN_SESSION_BOUNDARY.md` §15 |
| Atomic lifecycle і race-захист | Реалізовано, перевірено інтеграційними тестами на реальній БД | `admin-elevation.e2e-spec.ts` |
| Тести idle і absolute boundary з контрольованим годинником | Реалізовано | `admin-elevation.e2e-spec.ts` |
| Command Deck UI (E6) і browser E2E | Реалізовано: 12/12 браузерних сценаріїв на ізольованому середовищі | `ADMIN_SESSION_BOUNDARY.md` §17.1 |
| Фінальний API E2E (LOC-04E) | 129/129 суїтів, 1302/1302 тестів на чистій базі | `ADMIN_SESSION_BOUNDARY.md` §17.1 |
| Матриця адміністративних операцій | 80 операцій; 38 без тестових доказів (відкрита прогалина) | `ADMIN_SESSION_BOUNDARY.md` §17.4 |
| Зауваження Security Review | Частково: відкрито лімітер на Redis, читання аудиту Owner, PII-політика; див. §17.3 | `ADMIN_SESSION_BOUNDARY.md` §17.3 |
| Прив’язка `AdminSessionBoundaryImpl` до Localization Registry | Не реалізовано (потребує `sessionId` в `LocalizationActor`) | §15.4 |
| Production binding | Не змінено: `UnavailableAdminSessionBoundary` | — |


## LOC-04F: Optimistic concurrency

| Вимога | Статус | Доказ |
| --- | --- | --- |
| Row revision у мовах, ключах і перекладах; backfill і монотонність | Done | Міграція `20261215100000_localization_optimistic_concurrency`, CHECK `revision >= 1`, без дрейфу схеми |
| ABA: generation identity | Done | Незмінний UUID рядка як `generationId`; тести 8, 9, 29 |
| Атомарна перевірка expectedVersion у БД | Done | Умовні `UPDATE/DELETE` і `FOR UPDATE`; тести 3, 4, 7 |
| Create і upsert з явною семантикою | Done | Тести 5, 6; `saveTranslation` без silent upsert |
| CONFLICT з reason і версіями; allowlist у GraphQL | Done | Тести 2, 19; `graphql-error.formatter.ts` |
| Без побічних змін при CONFLICT | Done | Тести 11, 23, 21 |
| History, audit, freshness, catalog version | Done | Тести 12, 13, 14, 28 |
| Синхронізація: реальна зміна vs ідемпотентна | Done | Тест 10 |
| Permissions, елевація, default deny, коди помилок | Done | Тести 15, 16, 17, 18 |
| Паралельне видалення ключа і записи перекладів (P1, remediation) | Done | Порядок блокувань: ключ FOR SHARE у записі/видаленні перекладу; тести 20, 21, 22 (детерміновано і без deadlock) |
| Source precondition для збереження перекладу (P1, remediation) | Done | `expectedKeyGenerationId`, `expectedSourceVersion`, `SOURCE_CHANGED`; тести 23, 24, 25, 26, 27, 28 |
| Freshness A→B→A без помилкового FRESH (P1, remediation) | Done | Тест 28 |
| Відповідь saveLocalizationTranslation з оновленим токеном (P2, remediation) | Done | `AdminLocalizationTranslation!`; тест 19 |
| removeLocalizationTranslation лишається Boolean | Done, за рішенням | Перечитування ключа після видалення |
| schema.gql штатною генерацією | Done | `apps/api/src/schema.gql` оновлено збіркою |
| UI-контракт LOC-04G (включно з SOURCE_CHANGED) | Описано, не реалізовано | `LOCALIZATION_OPTIMISTIC_CONCURRENCY.md` §10 |
| Production binding | Default deny, не змінено | `UnavailableAdminSessionBoundary` |
| Залишок: 500 замість 400 для відсутнього поля у variables | Відкрито, поза LOC-04F | `LOCALIZATION_OPTIMISTIC_CONCURRENCY.md` §11 |
