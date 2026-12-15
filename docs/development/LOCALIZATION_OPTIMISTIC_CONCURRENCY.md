# Optimistic concurrency Localization Registry (LOC-04F)

Статус: реалізовано в `feat/localization-optimistic-concurrency`. Production Localization Registry binding лишається **default deny**: `UnavailableAdminSessionBoundary` не замінено.

## 1. Три механізми, які не змішуються

| Механізм | Де живе | Для чого | Змінюється |
| --- | --- | --- | --- |
| **Row revision** (`revision`) | `localization_languages`, `localization_keys`, `localization_translations` | Optimistic concurrency: відхиляє застарілий запис редактора | При кожній зміні рядка, у тій самій атомарній операції |
| **Source version / source hash** (`sourceVersion`, `sourceHash`) | ключ і переклад | Freshness перекладу: FRESH/STALE, політика A→B→A | Лише при зміні `sourceUk` (і синхронізації системного джерела) |
| **Catalog version** (`localization_catalog_state.version`) | singleton | Версія опублікованого runtime snapshot і invalidation | Лише при змінах, видимих у публічному каталозі |

Row revision **не замінює** freshness і **не замінює** catalog version. Зміна `context` піднімає revision ключа, але не `sourceVersion` і не catalog version (так було і до LOC-04F: контекст не публікується).

## 2. Межі concurrency (boundaries)

- **Мова** (`LocalizationLanguage`): одна revision на рядок. Охоплює `name` і `isActive`. Мови не видаляються фізично, тому ABA для мов не виникає; `generationId` все одно передається для єдиної форми токена.
- **Ключ** (`LocalizationKey`): одна revision на рядок. Охоплює `sourceUk`, `context`, `retiredAt` і результат синхронізації. Конкуруючі зміни `sourceUk` і `context` серіалізуються на цій межі: виграє одна, друга отримує `CONFLICT`.
- **Переклад** (`LocalizationTranslation`): одна revision на рядок (пара `keyId`, `languageId`). Охоплює `value`. Freshness перекладу залишається на `sourceVersion`, а не на revision.

## 3. Токен

Токен існуючого запису складається з двох полів, які передаються разом:

- `expectedVersion: Int!` — row revision, яку редактор прочитав;
- `expectedGenerationId: ID!` — незмінний `id` рядка.

`generationId` **не додає колонку**: рядки мають UUID, який ніколи не перевикористовується. Якщо ключ або переклад видалено і створено знову з тим самим ключем чи локаллю, новий рядок має інший `id`, і старий токен не збігається (ABA-захист).

## 4. Атомарна перевірка в PostgreSQL

Кожна зміна існуючого запису є **умовною операцією**:

- `UPDATE ... WHERE id = $id AND revision = $expected`, з `revision = revision + 1` у тому самому statement;
- для видалення ключа: `SELECT ... WHERE id AND revision FOR UPDATE`, потім читання перекладів (вставки блокуються `KEY SHARE`), історія, `DELETE`;
- для видалення перекладу: `DELETE ... WHERE id AND revision`.

Попередня перевірка версії в коді (`assertRevision`) лише відсікає явно застарілий токен до запису. Вона **не є** механізмом конкуренції; рішення приймає умовна операція в БД. Усі зміни рядка, історія, audit, інкремент catalog version і runtime invalidation виконуються в одній транзакції `write()`. При `CONFLICT` транзакція відкочується: жодна історія, audit чи catalog version не стверджує, що редагування відбулося.

Advisory lock `localization.key-registry` (синхронізація і додавання ключів) збережено без змін.

## 5. Create і upsert

- **Створення** (`createLanguage`, `createLocalizationKey`): без токена. Конкурентне створення того самого ключа або мови: `UNIQUE` у БД відхиляє другого з `CONFLICT`.
- **Переклад**: `expectedVersion` і `expectedGenerationId` у вхідних даних визначають семантику:
  - обидва відсутні і перекладу немає → створення;
  - обидва відсутні, переклад є → `CONFLICT`, `reason = ALREADY_EXISTS`;
  - обидва передані, переклад є і збігається → оновлення;
  - передано лише одне поле → `BAD_USER_INPUT` (валідація);
  - передано, перекладу немає (видалений) → `CONFLICT`, `reason = RECORD_DELETED`.
- Silent upsert заборонено. Безумовного force overwrite немає.

## 6. Коди помилок

| Код | Значення |
| --- | --- |
| `CONFLICT` + `reason` | Невідповідність токена; деталі див. нижче |
| `NOT_FOUND` | Мова або ключ, якого немає, коли токен не передавався |
| `INVALID_INPUT` | Невалідне значення, формат локалі або неповний токен |
| `ACCESS_DENIED` / `FORBIDDEN` | Немає permission або адміністративної елевації |

Причини `CONFLICT`:

- `STALE_VERSION` — той самий рядок, інша revision (поля `expectedVersion`, `currentVersion`, `currentGenerationId`);
- `GENERATION_CHANGED` — рядок було видалено і створено знову (ABA);
- `RECORD_DELETED` — рядка немає;
- `ALREADY_EXISTS` — створення поверх існуючого запису або конкурентне створення.

У `extensions` GraphQL-помилки передаються лише `reason`, `expectedVersion`, `currentVersion`, `currentGenerationId` (allowlist у `graphql-error.formatter.ts`). Значення перекладів і адміністративні дані не передаються; клієнт перечитує запис через `adminLocalizationKeys`.

## 7. Синхронізація

- Реальна зміна системного ключа (текст, retirement, restore) піднімає revision і робить токени редакторів недійсними.
- Ідемпотентна синхронізація (той самий bundle) не змінює жодної revision і не створює конфліктів (перевірено тестом).

## 8. Read-моделі

`adminLocalizationLanguages` і `adminLocalizationKeys` віддають `version` і `generationId` для мов, ключів і перекладів; мутації після успіху повертають оновлений запис з новим токеном. Ці поля доступні лише з permission і елевацією (як і решта адмін-читання).

## 9. Тестові докази

`apps/api/test/localization-optimistic-concurrency.e2e-spec.ts`, реальна PostgreSQL:

1. успішне оновлення з актуальним токеном;
2. відхилення застарілого токена з версіями;
3. два одночасні оновлення: один переможець;
4. конкурентні `sourceUk` і `context` на межі ключа;
5. конкурентне створення перекладу;
6. перезапис існуючого перекладу без токена заборонено;
7. оновлення проти видалення: рівно один консистентний результат;
8. ABA для ключа;
9. ABA для перекладу;
10. синхронізація змінює revision тільки при реальній зміні; ідемпотентний sync не змінює нічого;
11. при `CONFLICT` немає побічних змін (revision, catalog, history, audit);
12. історія і audit: рівно один запис при успіху;
13. freshness перекладу зберігається (контекст не стейлить, джерело стейлить);
14. catalog version рухається один раз на публікаційну зміну і не рухається при конфлікті;
15. відмова без permission (`ACCESS_DENIED`);
16. відмова без адміністративної елевації через HTTP (`ADMIN_ELEVATION_REQUIRED`);
17. production default deny (`UnavailableAdminSessionBoundary`);
18. розмежування кодів помилок;
19. GraphQL-контракт: токени в read-моделі, `CONFLICT` з `extensions`, обов'язковість токена схемою.

Міграція перевірена на БД з наявними записами (застосовано до `dss_test` з даними попередніх прогонів) і без дрейфу схеми (`prisma migrate diff --from-config-datasource --to-schema`).

## 10. Контракт для UI (LOC-04G, не реалізовано в цьому пакеті)

- Чернетка редактора не втрачається при `CONFLICT`: локальні зміни зберігаються в стані форми.
- Після `CONFLICT` UI показує актуальне значення з сервера і локальну чернетку поруч.
- «Завантажити актуальну версію» перечитує запис і підставляє новий токен.
- Повторне збереження після перегляду відправляє новий токен; повторний конфлікт при наступній конкурентній зміні обробляється так само.
- Якщо `reason = RECORD_DELETED` або `ALREADY_EXISTS`, UI показує окремий стан: запис видалено або з'явився інший; чернетку можна зберегти як новий запис після підтвердження.
- Production Localization Center не підключається в цьому пакеті; Revision 04 лишається візуальним еталоном.

## 11. Обмеження

- Токен прив'язано до `id` рядка; при видаленні і створенні того самого ключа редактор має перечитати запис.
- Видалення мов фізично заборонене (як і раніше), тому ABA для мов не потрібно.
- `CONFLICT`, що відхилений за токеном, не пише окремий audit (допустимо за чинною audit policy); відмови за правами пишуть `*_denied`, як і раніше.
