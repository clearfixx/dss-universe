# Optimistic concurrency Localization Registry (LOC-04F)

Статус: реалізовано в `feat/localization-optimistic-concurrency` (PR #394), з виправленнями після Code Review (P1 паралельне видалення, P1 source precondition, P2 відповідь мутації). Production Localization Registry binding лишається **default deny**: `UnavailableAdminSessionBoundary` не замінено.

## 1. Три механізми, які не змішуються

| Механізм | Де живе | Для чого | Змінюється |
| --- | --- | --- | --- |
| **Row revision** (`revision`) | `localization_languages`, `localization_keys`, `localization_translations` | CAS: відхиляє застарілий запис редактора | При кожній зміні рядка, в тому самому атомарному statement |
| **Source version** (`sourceVersion`) і **source hash** (`sourceHash`) | ключ і переклад | Freshness перекладу і source precondition збереження | Лише при зміні `sourceUk` (updateCustomKeySource і sync) |
| **Catalog version** (`localization_catalog_state.version`) | singleton | Версія опублікованого runtime snapshot | Лише при змінах, видимих у публічному каталозі |

Revision **не замінює** sourceVersion і не замінює catalog version. Зміна `context` піднімає revision ключа, але не sourceVersion, тому не блокує переклад.

## 2. Межі concurrency

- **Мова**: одна revision на рядок (name, isActive). Мови не видаляються фізично, тому ABA для мов не виникає.
- **Ключ**: одна revision на рядок (sourceUk, context, retiredAt, результат sync). Конкуруючі зміни sourceUk і context серіалізуються на цій межі.
- **Переклад**: одна revision на рядок (пара keyId, languageId). Охоплює value. Freshness перекладу визначається sourceVersion і sourceHash, не revision.

## 3. Токени і передумови

**Зміна існуючого запису** (мови, ключа, перекладу) передає два поля разом:

- `expectedVersion: Int!` — row revision, яку редактор прочитав;
- `expectedGenerationId: ID!` — незмінний `id` рядка (ABA-захист: пересоздання з тим самим ключем дає інший `id`).

**Збереження перекладу** (`saveLocalizationTranslation`) додатково вимагає передумови джерела для створення і для оновлення:

- `expectedKeyGenerationId: ID!` — `id` ключа, який редактор бачив;
- `expectedSourceVersion: Int!` — sourceVersion ключа, який редактор бачив.

Токен самого перекладу (`expectedVersion`, `expectedGenerationId`) необов'язковий: без нього можна лише створити; оновлення потребує токен.

**Чому не `expectedSourceHash`.** `sourceVersion` змінюється при кожній зміні `sourceUk` (updateCustomKeySource інкрементує, system-key-sync інкрементує при `sourceChanged`) і монотонний в межах покоління ключа. Тому sourceVersion однозначно визначає текст джерела. Hash записується з того ж рядка в тій самій транзакції і не додає гарантії; його відсутність у контракті рішення, а не недогляд.

**Чому не revision ключа.** Revision змінюється і при зміні context, retirement та sync без зміни тексту. Використання revision як передумови блокувало б переклади без причини.

## 4. Атомарність і порядок блокувань

Перевірки в `saveTranslation` виконуються **після** блокування ключа, не до нього. Блокування ключа береться одним statement:

`SELECT ... FROM localization_keys WHERE key = $1 FOR SHARE`

Це повертає останні зафіксовані значення (після очікування PostgreSQL перечитує рядок) або нічого, якщо ключ видалено. Тому перевірки покоління і sourceVersion не можуть застаріти до запису.

**Порядок блокувань, єдиний для всіх операцій:**

1. рядок ключа (`FOR SHARE` для запису і видалення перекладу; `FOR UPDATE` для видалення ключа; `UPDATE` для зміни source, context, retirement, sync);
2. рядки перекладів (`UPDATE`/`DELETE`; при видаленні ключа — каскад);
3. singleton `localization_catalog_state` (`bumpCatalogVersion`).

Sync бере advisory lock `localization.key-registry` і потім змінює ключі, і лише після цього catalog state. Жодна операція не бере блокування в зворотному порядку, тому взаємного очікування (deadlock) немає. Тест 22 перевіряє це під паралельним навантаженням.

**Чому видалення ключа і переклади серіалізуються.** `deleteCustomKey` бере ключ `FOR UPDATE`. Запис і видалення перекладу беруть ключ `FOR SHARE`, тому не можуть змінити переклад між читанням історії і каскадом. Раніше запис перекладу не блокував ключ, і історія могла не відповідати видаленому стану. Тест 20 доводить це детерміновано.

**Порядок перевірок у `saveTranslation`:**

1. ключ існує (інакше `CONFLICT`, `RECORD_DELETED`);
2. `id` ключа дорівнює `expectedKeyGenerationId` (інакше `CONFLICT`, `GENERATION_CHANGED`);
3. ключ не відставлений (`CONFLICT`, «Key is retired.»);
4. мова існує (`NOT_FOUND`);
5. `sourceVersion` дорівнює `expectedSourceVersion` (інакше `CONFLICT`, `SOURCE_CHANGED`);
6. значення валідне відносно `sourceUk` (`INVALID_INPUT`);
7. токен перекладу (`STALE_VERSION`, `GENERATION_CHANGED`, `RECORD_DELETED`, `ALREADY_EXISTS`);
8. умовний `UPDATE ... WHERE id AND revision`, інкремент revision, історія, audit, catalog version.

Інваріант freshness A→B→A зберігається: переклад, підготовлений для першого A, після повернення до A має `sourceVersion` старий і `STALE`. Збереження для поточної версії дає `FRESH`.

## 5. Create і upsert

- **Створення ключа і мови**: без токена. Конкурентне створення того самого ключа: `UNIQUE` відхиляє другого з `CONFLICT`.
- **Переклад**: семантика визначається токеном перекладу.
  - токена немає і перекладу немає → створення (з передумовами ключа);
  - токена немає, переклад є → `CONFLICT`, `ALREADY_EXISTS`;
  - токен є, переклад є і збігається → оновлення;
  - токен є, перекладу немає → `CONFLICT`, `RECORD_DELETED`;
  - передано лише одне поле токена → `BAD_USER_INPUT`.
- Silent upsert заборонено. Безумовного force overwrite немає.

## 6. Коди помилок

| Код | Значення |
| --- | --- |
| `CONFLICT` + `reason` | Невідповідність: `STALE_VERSION`, `GENERATION_CHANGED`, `RECORD_DELETED`, `ALREADY_EXISTS`, `SOURCE_CHANGED`, або «Key is retired.» без reason |
| `NOT_FOUND` | Мова не знайдена |
| `INVALID_INPUT` | Невалідне значення, формат локалі або неповний токен |
| `ACCESS_DENIED` / `FORBIDDEN` | Немає permission або адміністративної елевації |

Деталі `CONFLICT` (allowlist у `graphql-error.formatter.ts`): `reason`, `expectedVersion`, `currentVersion`, `currentGenerationId`, `expectedSourceVersion`, `currentSourceVersion`. Значення перекладів і адміністративні дані не передаються.

Для збереження перекладу відсутній ключ тепер дає `RECORD_DELETED`, а не `NOT_FOUND`: клієнт отримав ключ з read-моделі, тож відсутність означає видалення.

## 7. Відповіді мутацій

- `saveLocalizationTranslation` повертає `AdminLocalizationTranslation!` з `version`, `generationId`, `locale`, `value`, `status`, `invalid`, `sourceVersion`, `updatedAt`, `updatedById`. Клієнт одразу має новий токен і статус freshness, перечитування не потрібне.
- `removeLocalizationTranslation` лишається `Boolean!`. Після видалення клієнт перечитує ключ через `adminLocalizationKeys`. Повернення видаленого запису не додавалося, бо рядка більше немає.
- Мутації ключів і мов повертають оновлені read-моделі з новим токеном (як і раніше).

## 8. Синхронізація

- Реальна зміна системного ключа (текст, retirement, restore) піднімає revision і sourceVersion, і робить токени редакторів недійсними.
- Ідемпотентна синхронізація (той самий bundle) не змінює жодної revision і не створює конфліктів (тест 10).

## 9. Тести (PostgreSQL)

`apps/api/test/localization-optimistic-concurrency.e2e-spec.ts`, 29 сценаріїв:

- **1–4** — revision-контракт: оновлення з актуальним токеном, відхилення застарілого, одна переможна зміна з двох, конкуруючі sourceUk і context.
- **5–7** — створення перекладу, перезапис без токена заборонено, оновлення проти видалення.
- **8–9** — ABA для ключа і для перекладу.
- **10** — sync змінює revision лише при реальній зміні; ідемпотентний sync — ні.
- **11–14** — відсутність побічних змін при CONFLICT, історія і audit при успіху, freshness, catalog version.
- **15–18** — відмови за правами і елевацією, production default deny, розмежування кодів.
- **19** — GraphQL-контракт: токени в read-моделі, CONFLICT з allowlist-полями, збереження перекладу повертає оновлену модель, SOURCE_CHANGED через HTTP, обов'язковість `expectedSourceVersion`.
- **20** — детерміновано: видалення чекає на запис, який тримає спільне блокування ключа; історія містить значення, яке фактично видалено (`KEY_REMOVED` з `previousValue` = останнє значення).
- **21** — детерміновано: запис, що чекає на видалення, отримує `RECORD_DELETED` і нічого не пише.
- **22** — 5 раундів паралельних записів, видалень і знять переклади: без deadlock і без сирих помилок БД.
- **23** — переклад для старої sourceVersion відхиляється (створення і оновлення), без побічних змін.
- **24** — оновлення джерела між читанням і збереженням: `SOURCE_CHANGED`; свіже читання дає `FRESH`.
- **25** — детерміновано: зміна джерела, що зафіксувалася поки збереження чекає, бачиться збереженням: `SOURCE_CHANGED`.
- **26** — детерміновано: retirement і зміна sync, що зафіксувалися поки збереження чекає, відхиляють його.
- **27** — зміна context не є зміною джерела: збереження, підготоване до неї, проходить і `FRESH`.
- **28** — A→B→A: переклад для першого A відхилено і ніколи не `FRESH`; для поточної версії — `FRESH`.
- **29** — видалений ключ дає `RECORD_DELETED`, пересоздний з новим id — `GENERATION_CHANGED`.

**Детермінований interleaving.** Тести 20, 21, 25, 26 тримають транзакцію з блокуванням відкритою, запускають операцію під тестом, чекають через `pg_stat_activity`, поки вона реально заблокована на очікуваному statement, і лише тоді фіксують утримувану транзакцію. Це не `Promise.all` без контролю порядку.

Зауваження: тести 25 і 26 імітують зміну джерела і retirement тим самим UPDATE, що й бізнес-методи, всередині утримуваної транзакції. Вони перевіряють, що збереження бачить результат зміни, а не сам метод зміни (його перевіряють тести 1, 24, 28).

Міграція перевірена на БД з наявними записами (backfill) і без дрейфу схеми (`prisma migrate diff --from-config-datasource --to-schema`).

## 10. Контракт для UI (LOC-04G, не реалізовано в цьому пакеті)

- Чернетка перекладу не втрачається при будь-якому `CONFLICT`: локальні зміни лишаються у формі.
- `STALE_VERSION` або `GENERATION_CHANGED` на перекладі: показати поточне значення з сервера поруч із чернеткою; «Завантажити актуальну версію» бере новий токен; повторне збереження з новим токеном.
- `SOURCE_CHANGED`: показати, що текст джерела змінився (версії з `expectedSourceVersion` і `currentSourceVersion`), перечитати ключ і передати нову `expectedSourceVersion`. Чернетка перекладу не скидається.
- `RECORD_DELETED` на ключі або перекладі: окремий стан «запис видалено»; чернетку можна зберегти лише як новий запис після підтвердження.
- `ALREADY_EXISTS`: переклад з'явився; перечитати і показати як оновлення.
- Повторний конфлікт після перечитування показати без втрати чернетки.
- Production Localization Center не підключається в цьому пакеті; Revision 04 лишається візуальним еталоном.

## 11. Обмеження і відомі рішення

- Токен прив'язано до `id` рядка; після видалення і створення того самого ключа редактор має перечитати запис.
- Видалення мов фізично заборонене, тому ABA для мов не потрібно.
- `CONFLICT`, відхилений за токеном або передумовою, не пише окремий audit-запис (допустимо за чинною audit policy); відмови за правами пишуть `*_denied`, як і раніше.
- `ALREADY_EXISTS` через перехоплений `P2002` не містить поточної версії: клієнт має перечитати.
- `removeTranslation` для відсутнього перекладу повертає `CONFLICT` (раніше `false`).
- Legacy-набори використовують хелпери `*Latest` (`test/support/localization-latest.ts`), які читають токени з БД неатомарно. Вони перевіряють поведінку без конкуренції; конкуренцію покриває окремий набір.
- Відсутнє обов'язкове поле у **variables** GraphQL-запиту повертає `500 INTERNAL_SERVER_ERROR`, а не 400. Це загальна поведінка форматера помилок застосунку, не специфічна для LOC-04F; виправлення винесено окремо, у цьому пакеті форматер не змінювався для цього.

## LOC-04G addition: KEY_RETIRED

A translation save against a retired key returns `CONFLICT` with `details.reason = "KEY_RETIRED"`, `currentVersion`, and `currentGenerationId`. The web layer maps it to a read-only message and does not offer a save. It is covered by `localization-optimistic-concurrency.e2e-spec.ts`.
