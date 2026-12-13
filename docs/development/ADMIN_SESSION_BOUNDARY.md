# Admin Session Boundary — архітектурний контракт (LOC-04E)

> Статус: **Admin Session Policy v1.0 (AS-01…AS-12)** — погоджено власником. PR #392 злито (`3e21ddaf`). LOC-04E: серверна реалізація виконана (§15). Command Deck UI, browser E2E, прив’язка до production і CSRF для REST та Server Actions відкриті (§15.4).
> починає реалізацію, не змінює Prisma-схему, не змінює guards і не підключає
> production API. Production-адміністрування localization лишається default deny.
>
> Гілка: `feat/localization-command-deck-prototype`, HEAD `27bd1134` (PR #392).
> Документ винесено в окремий branch `docs/loc-04e-admin-session-boundary` від `main`,
> без PR. Він не змінює PR #392 і його reviewed HEAD.

## 0. Межі пакета

- Admin Session Boundary — **спільна інфраструктура IAM/Auth і Command Deck**, а
  не локальний механізм Localization Center.
- Мета: один серверний механізм адміністративної елевації, який використовують
  усі адміністративні модулі, включно з LOC-04.
- Не в цьому пакеті: реалізація, міграції, GraphQL-зміни в коді, LOC-04F,
  LOC-05, LOC-06, production API.

## 1. Аудит поточного стану (факти з коду)

| Факт | Джерело | Наслідок |
| --- | --- | --- |
| `UnavailableAdminSessionBoundary` denies every call; production binding unchanged | `apps/api/src/modules/localization/infrastructure/unavailable-admin-session-boundary.ts`, `localization.module.ts` | Production localization administration закрито за замовчуванням. Так і має лишатися до приймання нового механізму. |
| Інтерфейс `AdminSessionBoundary.require(actor, permission)` | `apps/api/src/modules/localization/domain/localization.rules.ts` | Готова точка інтеграції. Нова реалізація має повертати лише позитивний результат або кидати `ACCESS_DENIED`. |
| Немає жодної адміністративної елевації, блокування чи таблиці адмін-сесій | пошук по `apps/api/src`, `prisma/` | Механізм треба створювати. Вимога «не дублювати» стосується інших реалізацій, яких на main немає. |
| Тестовий override `AllowingTestAdminSession` лежить у `test/support/` і використовується в E2E | `apps/api/test/support/allowing-admin-session.ts` | Коректно для E2E. Але spec `src/modules/localization/infrastructure/admin-session-boundary.spec.ts` імпортує його з `src/`, а реєстр API забороняє такі імпорти. **Знахідка:** перенести spec в `test/` або явно погодити виняток. |
| Основна сесія: `Session` (userId, tokenHash, expiresAt, revokedAt) | `apps/api/prisma/schema.prisma` | Елевація має прив’язуватися до `Session.id`, а не створювати нову систему сесій. |
| Access-токен живе 15 хвилин; refresh-токен — сесія браузера або 7 днів | `docs/architecture/AUTH_SESSION_LIFECYCLE.md` | **Конфлікт назв:** 15 хвилин в owner decision означає admin idle timeout. Це інший таймер. Елевація не має залежати від терміну access-токена і не має продовжуватися від його оновлення. |
| JWT-стратегія перечитує стан сесії на кожен запит (`owner`, `expiry`, `revokedAt`, `accountStatus`, `authVersion`) | `docs/audits/D3_1_ACCESS_SESSION_BOUNDARY_2026-10-11.md` | Перевірка стану сесії вже серверна і авторитетна. Елевація може використати той самий шлях. |
| Повторне підтвердження пароля вже є для зміни email (`currentPassword`) | `apps/api/src/modules/auth/application/services/auth.service.ts` (`changeEmail`) | Для елевації можна повторити цей патерн без нової криптографії. |
| Захист від brute force на вході: лічильники identity/IP через `LoginAbuseCounter` | `apps/api/src/modules/auth/application/services/login-abuse-protection.service.ts` | Патерн throttling і durable-переходів можна повторно використати для повторного підтвердження пароля. |
| `JwtAuthGuard`, `PermissionsGuard`, `@RequirePermissions` | `apps/api/src/core/auth`, `apps/api/src/core/authorization` | Порядок guards: основна сесія → елевація → permission → решта policies. |
| `AuditWriterService` пише незмінні редаговані записи | `apps/api/src/core/audit/services/audit-writer.service.ts` | Аудит елевації використовує наявний writer. |
| CSRF-захисту не знайдено ні в API, ні в web | пошук по `apps/api/src`, `apps/web/src` | Для GraphQL-мутацій, що змінюють стан елевації, потрібен механізм. Це відкрите рішення (§9). |

### Знахідки, які стосуються майбутнього пакета (не виправляти в LOC-04E без рішення)

1. **`AdminCommandDeckResolver` перевіряє назву ролі** (`admin` / `owner`) поряд із permission. Це суперечить правилу «не замінювати permission checks перевіркою назви ролі». Потрібне рішення власника: прибрати перевірку ролі в межах LOC-04E чи окремим пакетом.
2. **Spec у `src/` імпортує test-support** (див. таблицю вище).
3. **CSRF-механізм відсутній** при cookie-автентифікації.

## 2. Підтверджені owner decisions (`COMMAND_DECK_OWNER_DECISIONS.md`)

Підтверджено власником, без зміни:

- Після входу адміністратор або owner **підтверджує поточний пароль** перед входом у Command Deck.
- Адміністративна елевація **окрема** від сайтової сесії і **прив’язана** до неї.
- **Ручне блокування** знімає елевацію без виходу із сайту.
- **Idle timeout 15 хвилин** за замовчуванням, налаштовується власником.
- **Фонове опитування не продовжує** елевацію.
- Блокування діє **на всі вкладки** цієї сесії; розблокування **знову вимагає пароль**.
- **Вихід із сайту, відкликання сесії або втрата адміністративних повноважень** скасовують елевацію.
- **Кожен адміністративний API** перевіряє межу на сервері. Таймери і приховані кнопки в браузері не є авторизацією.

## 3. Модель загроз

| # | Загроза | Контроль |
| --- | --- | --- |
| T1 | Викрадена сайтова сесія використовується без пароля | Елевація потребує пароль. Без неї адміністративні операції відхиляються. |
| T2 | Підбір пароля на етапі елевації | Лічильники за користувачем і за сесією, поріг і вікно (значення — рішення §9). Загальна відповідь без розкриття стану акаунта. |
| T3 | CSRF на мутаціях елевації або блокування | Механізм CSRF (рішення §9); перевірка `Origin`; мутації лише POST/GraphQL з явним типом вмісту. |
| T4 | Session fixation: елевація переживає повторний вхід | Елевація прив’язана до конкретного `Session.id`. Новий вхід створює нову сесію і не успадковує елевацію. |
| T5 | Елевація продовжується фоновим опитуванням або оновленням токена | Тільки явні адміністративні дії оновлюють `lastActivityAt`. Refresh токена і polling не змінюють. |
| T6 | Елевація переживає зміну повноважень | Перевірка на кожному запиті: роль/permission і `authVersion` з основної сесії. |
| T7 | Елевація переживає logout або відкликання сесії | Відкликання сесії автоматично скасовує пов’язану елевацію (перевірка `Session.revokedAt`). |
| T8 | Витік пароля, токенів чи хешів у логах і аудиті | Аудит без пароля, токенів, хешів, сирих IP/UA (тільки хеші або маскування). Тест на відсутність секретів у записах. |
| T9 | Недоступність Redis/БД ставить межу в «дозволено» | Fail closed: будь-яка помилка перевірки — відмова. |
| T10 | Гонка при блокуванні на кількох вкладках | Блокування — запис у БД, що читають усі запити. Тест на паралельне блокування і повторну елевацію. |
| T11 | Розкриття існування акаунта через відповідь або час | Однакова відповідь на неправильний пароль і неіснуючий акаунт; однаковий шлях виконання (тест часу з допуском). |
| T12 | Елевація дає додаткові permissions | Ні. Елевація лише підтверджує сесію. Permission перевіряється окремо. |

## 4. Архітектура

```
Запит адмін-операції
  └─ JwtAuthGuard               основна сесія валідна (наявний механізм)
  └─ AdminElevationGuard        елевація валідна, прив’язана до Session.id і authVersion,
  │                             не заблокована, не прострочена (lastActivityAt не змінює)
  └─ PermissionsGuard           потрібне permission (наявний механізм)
  └─ policies                   решта чинних authorization policies
  └─ activity update            лише після успіху всіх попередніх кроків і лише для
                                операцій з класифікацією «продовжує елевацію» (AS-03)
```

Компоненти (нові, мінімальні):

- `AdminElevation` — єдине джерело стану елевації (див. §5).
- `AdminElevationService` — `elevate`, `lock`, `status`, `revokeForSession`, `revokeForUser`. Викликає наявний rate-limit патерн і `AuditWriterService`.
- `AdminElevationGuard` — перевіряє стан на кожному адмін-запиті.
- `AdminSessionBoundaryImpl` — реалізація `AdminSessionBoundary.require`: елевація + permission. Прив’язується до production **лише після приймання** (§10). До того `UnavailableAdminSessionBoundary` лишається.

Повторне використання: `JwtAuthGuard`, `PermissionsGuard`, `Session`, login-abuse патерн, `AuditWriterService`, `changeEmail`-патерн перевірки пароля. Нова система сесій **не створюється**.

## 5. Модель даних (потребує окремого погодження міграції)

Нова модель `AdminElevation` (назви — пропозиція):

| Поле | Тип | Призначення |
| --- | --- | --- |
| `id` | uuid | ідентифікатор |
| `userId` | FK User | власник елевації |
| `sessionId` | FK Session | прив’язка до основної сесії (T4) |
| `elevatedAt` | timestamp | початок елевації |
| `lastActivityAt` | timestamp | оновлюється лише після PermissionsGuard і policies, лише для дозволених операцій (AS-03, §3) |
| `idleExpiresAt` | timestamp | `lastActivityAt + idleTimeout` (15 хв, налаштовується) |
| `absoluteExpiresAt` | timestamp | `elevatedAt + 8 год` (AS-02) |
| `lockedAt` / `lockReason` | timestamp? / enum | `MANUAL`, `IDLE`, `SESSION_REVOKED`, `AUTHORITY_CHANGED` |
| `revokedAt` | timestamp? | скасування (замість видалення, для аудиту) |

Індекси: `(userId, revokedAt)`, `(sessionId)`. Не зберігати пароль, токени, сирі IP/UA.

Одна активна елевація на сесію. Повторна елевація скасовує попередню.

## 6. Життєвий цикл

Стани: `NOT_ELEVATED` → `ELEVATED` → `LOCKED` (ручне або idle) → `ELEVATED` (лише після пароля) → `ENDED` (logout, відкликання, зміна повноважень, абсолютний термін, якщо є).

| Подія | Перехід | Примітка |
| --- | --- | --- |
| Успішний пароль | `NOT_ELEVATED`/`LOCKED` → `ELEVATED` | Створює запис, скасовує попередній |
| Невдалий пароль | без змін | лічильник, аудит без пароля |
| Ручне блокування | `ELEVATED` → `LOCKED(MANUAL)` | Діє на всі вкладки (читання з БД) |
| Idle 15 хв (AS-01) | `ELEVATED` → `LOCKED(IDLE)` | Відлік лише від дозволених операцій; polling не рахується |
| Absolute 8 год (AS-02) | `ELEVATED` → `ENDED(EXPIRED)` | Не продовжується жодною активністю |
| Дозволена адмін-операція після перевірок | `lastActivityAt` оновлюється атомарно | Не polling, presence, prefetch, refresh, status queries або відхилені/неавторизовані запити (AS-03) |
| Logout / відкликання `Session` | → `ENDED(SESSION_REVOKED)` | Перевірка при кожному запиті |
| Зміна ролі/permission/authVersion | → `ENDED(AUTHORITY_CHANGED)` | Перевірка при кожному запиті |
| Недоступність перевірки | відмова (fail closed) | T9 |

Розблокування після `LOCKED` завжди вимагає пароль.

## 7. API-контракт (чернетка GraphQL)

Типи та поля — пропозиція; реалізація лише після погодження.

```graphql
enum AdminElevationLockReason { MANUAL IDLE SESSION_REVOKED AUTHORITY_CHANGED }

type AdminElevationStatus {
  elevated: Boolean!
  lockReason: AdminElevationLockReason
  idleExpiresAt: DateTime
  absoluteExpiresAt: DateTime      # лише якщо рішення §9 це передбачає
}

# query: стан елевації поточної сесії. Не оновлює lastActivityAt.
adminElevationStatus: AdminElevationStatus!

# mutation: підтвердження пароля. Помилки: INVALID_PASSWORD (загальна),
# RATE_LIMITED, NOT_AUTHORIZED (немає права на елевацію за політикою).
elevateAdminSession(input: { currentPassword: String! }): AdminElevationStatus!

# mutation: ручне блокування. Не потребує пароля.
lockAdminSession: AdminElevationStatus!
```

Правила:

- `elevateAdminSession` і `lockAdminSession` перевіряють CSRF-механізм (§9).
- Жодна відповідь не розкриває, чи існує акаунт.
- Жодна відповідь не містить пароля, токенів чи хешів.
- Адмін-операції не мають окремого «продовження»: вони самі оновлюють `lastActivityAt`.
- Фонові запити клієнта не викликають жодних мутацій елевації.

## 8. Аудит

Події (через `AuditWriterService`, з редагуванням):

- `ADMIN_ELEVATION_GRANTED`, `ADMIN_ELEVATION_DENIED` (з кодом причини)
- `ADMIN_ELEVATION_LOCKED` (`MANUAL` / `IDLE`)
- `ADMIN_ELEVATION_ENDED` (`SESSION_REVOKED` / `AUTHORITY_CHANGED` / `EXPIRED`)
- `ADMIN_OPERATION_DENIED` (недостатня елевація чи permission)

Метадані: `userId`, `sessionId` (ідентифікатор, не токен), `reason`, `correlationId`. **Заборонено:** пароль, токен, хеш, сирі IP/UA.

## 9. Admin Session Policy v1.0 (рішення власника)

| ID | Рішення | Реалізація в контракті |
| --- | --- | --- |
| AS-01 | Idle timeout 15 хв, налаштовується Owner | §6, `idleExpiresAt` |
| AS-02 | Absolute timeout 8 год | `absoluteExpiresAt = elevatedAt + 8 год` |
| AS-03 | Активність продовжують лише дозволені явні адмін-операції | §3, класифікація операцій нижче |
| AS-04 | 5 невдалих спроб підтвердження пароля за 15 хв; тимчасове обмеження, без постійного блокування акаунта | Rate limit за користувачем, а не за окремою сесією (§3, T2) |
| AS-05 | CSRF-токен, перевірка Origin і SameSite cookie attributes | §3, T3; спільний захист для всіх cookie-authenticated state-changing операцій |
| AS-06 | Fail closed | §3, T9; розмежування помилок (нижче) |
| AS-07 | Елевація через відповідний permission; Owner і уповноважені адміністратори | §2; елевація сама permissions не надає |
| AS-08 | Аудит елевації доступний Owner за замовчуванням | §8 |
| AS-09 | Цільовий термін зберігання адміністративного аудиту — 365 днів. **Остаточне рішення власника (2026-12-13):** автоматичне видалення, TTL і scheduled cleanup не реалізовувати; ручне видалення через Command Deck заборонено; редагування записів аудиту заборонено; доступ — Owner за замовчуванням; використовувати наявний `AuditWriterService`; політику інших журналів не змінювати; експорт і архівацію в LOC-04E не реалізовувати. 365 днів — цільовий період, а не команда видаляти записи. Загальна Audit Retention Policy — окремий майбутній пакет. | Закрито; не блокер LOC-04E |
| AS-10 | Міграція `AdminElevation` у межах пакета | §5; погоджено, але мердж PR #392 і дозвіл на пакет ще потрібні |
| AS-11 | Role-based перевірки Command Deck привести до узгодженого authorization contract | Знахідка 1 (§1); виправлення разом із тестами регресії |
| AS-12 | Документ інтегрувати з реалізацією | Оновлюється в межах того самого пакета |

### Класифікація адміністративних операцій (AS-03)

- **Продовжують елевацію:** явні адміністративні мутації і запити даних, що виконуються користувачем і пройшли JwtAuthGuard, елевацію, PermissionsGuard і решту policies.
- **Не продовжують:** polling, presence, prefetch, session refresh, `adminElevationStatus`, будь-які відхилені або неавторизовані запити, а також запити з клієнтським прапорцем «active», який сам по собі не є доказом.
- Класифікація задається на сервері декоратором операції; клієнт не може її змінити.

### Розмежування помилок

| Випадок | Відповідь |
| --- | --- |
| Немає або невалідна основна сесія | `UNAUTHENTICATED` |
| Немає, заблокована або прострочена елевація | `ADMIN_ELEVATION_REQUIRED` (з причиною lock/expired) |
| Недостатні permissions | `FORBIDDEN` |
| Неправильний пароль | `INVALID_PASSWORD` (загальна відповідь) |
| Rate limit | `RATE_LIMITED` |
| Інфраструктурна недоступність | `SERVICE_UNAVAILABLE`, без відкликання валідної основної сесії |

Fail closed означає відмову в доступі, а не перетворення всіх помилок на `INVALID_PASSWORD` чи `ACCESS_DENIED`.

### Інші відкриті пункти

- Знахідка 1: `AdminCommandDeckResolver` перевіряє назву ролі поряд із permission. Виправляти разом із regression-тестами, не розширюючи фактичні повноваження ролей.
- Знахідка 2: spec у `src/` імпортує test-support. Переносити разом із збереженням архітектурної політики.

## 10. План реалізації (після погодження контракту)

| Крок | Зміст | Вихід |
| --- | --- | --- |
| E1 | Погодження §9 | Підписаний контракт |
| E2 | Міграція і репозиторій `AdminElevation` | Schema, migration, тести репозиторію на тестовій БД |
| E3 | `AdminElevationService` (elevate, lock, status, revoke) + rate limit + аудит | Unit-тести переходів |
| E4 | `AdminElevationGuard` і `AdminSessionBoundaryImpl` | Unit-тести; production binding ще не змінено |
| E5 | GraphQL-контракти і integration-тести на реальній БД | Integration-набір |
| E6 | Command Deck UI: стани locked / elevating / elevated / re-auth | Browser E2E |
| E7 | Безпекова перевірка, CI, приймання власником | Рішення про перемикання binding |

Перемикання `UnavailableAdminSessionBoundary` на нову реалізацію — **окреме рішення після E7**. Не безумовний дозвіл.

## 11. Критерії приймання

- Адмін-операція без валідної елевації відхиляється на сервері, навіть якщо UI заблоковано.
- Елевація не дає жодного permission.
- Logout, відкликання сесії і зміна повноважень скасовують елевацію на наступному запиті.
- Polling і refresh токена не продовжують елевацію.
- Ручне блокування діє на всі вкладки.
- Розблокування вимагає пароль.
- Недоступність перевірки дає відмову.
- Аудит без секретів.
- Production localization admin залишається default deny до окремого рішення.

## 12. Тестова матриця

| Рівень | Сценарій |
| --- | --- |
| Unit | Усі переходи §6; межа терміну (рівність `expiresAt`); idle відлічує лише від адмін-дій; polling не змінює стан; повторна елевація скасовує попередню |
| Unit | Відмова при помилці БД/Redis (fail closed); відсутність секретів в аудиті |
| Integration (реальна БД) | Elevate успіх/невдача; lock; relogin не успадковує елевацію; logout скасовує; зміна `authVersion` скасовує; паралельне блокування |
| Security | Brute force на паролі; CSRF без токена відхиляється; session fixation; replay старого токена; однакова відповідь для неіснуючого акаунта; тест на відсутність секретів у логах і відповідях |
| Browser E2E | Login → locked → elevate; ручне блокування; idle 15 хв з контрольованим годинником; розблокування вимагає пароль; кілька вкладок |
| Регресія | Існуючі 23 сценарії прототипу не змінюються; `AllowingTestAdminSession` лишається лише в тестах |

## 13. Підготовка LOC-04F (лише контракт, не реалізація)

- `version` — монотонний лічильник рядка, оновлюється при кожній зміні.
- `expectedVersion` — обов’язковий у мутаціях зміни. Нерівність — `CONFLICT`.
- Атомарна умовна зміна: `UPDATE ... WHERE id = ? AND version = ?`; нуль рядків — конфлікт.
- Видалення і повторне створення: нові рядки отримують новий `generationId`, а не повторно використовують старий ідентифікатор; `expectedVersion` містить і generation. Це захищає від ABA.
- Lost update: неможливий, бо оновлення без правильного `expectedVersion` відхиляються.
- UI при конфлікті: показати актуальну версію, дати перезавантажити або зберегти свою після перегляду (вже є в прототипі).
- Немає реалізації в цьому пакеті.

## 14. Межі, які не змінюються

- AI Translation лишається заглушкою.
- Production activation gate чинний.
- Admin Session Boundary — відкритий блокер до приймання.
- Optimistic concurrency не реалізовано.
- LOC-05 і LOC-06 не починати.
- Production API не підключати.

## 15. Реалізація LOC-04E (факт, перший проход)

> Примітка: §15.1 (CSRF через `SameOriginGuard`), §15.3 і §15.4 описують стан до перегляду PR #393. Актуальний стан — у §16.

### 15.1 Що реалізовано

| Вимога | Реалізація | Файли |
| --- | --- | --- |
| Модель `AdminElevation`, одна активна елевація на `Session.id` | Таблиця з `activeSessionId` і унікальним індексом; рядок активний, коли `activeSessionId` не NULL | `prisma/schema.prisma`, міграція `20261213100000_admin_elevation` |
| Атомарні переходи | Кожен перехід бере `SELECT … FOR UPDATE` по рядку `sessions`; elevate, lock, revoke і activity серіалізуються по сесії | `core/admin-elevation/admin-elevation.service.ts` |
| Activity не продовжує елевацію при polling, status і відхилених запитах | `status` і `assertElevated` не пишуть `lastActivityAt`; `recordActivity` викликає інтерцептор лише після успіху операції | `admin-elevation-activity.interceptor.ts` |
| Idle 15 хв (AS-01), налаштовується через `ADMIN_ELEVATION_IDLE_TIMEOUT_MINUTES` (5–60) | Некоректне значення повертає стандарт і не розширює вікно | `admin-elevation.policy.ts` |
| Absolute 8 год (AS-02) | Activity обмежена абсолютним строком | `admin-elevation.policy.ts` |
| Ліміт 5 спроб за 15 хв на користувача, між сесіями (AS-04) | Redis Lua: спроба резервується до перевірки пароля, тому паралельні запити не обходять ліміт | `admin-elevation-attempt-limiter.ts` |
| Повторне використання перевірки пароля | `AuthService.verifyCurrentPassword` (той самий шлях, що `changeEmail`), контракт `CURRENT_PASSWORD_VERIFIER` | `core/auth/contracts`, `modules/auth` |
| Guard після JwtAuthGuard, перед PermissionsGuard | `AdminElevationGuard` перевіряє сесію, `authVersion`, статус користувача і строки; застарілу елевацію завершує атомарно | `admin-elevation.guard.ts` |
| Розмежування помилок | `UNAUTHENTICATED`, `ADMIN_ELEVATION_REQUIRED`, `FORBIDDEN`, `INVALID_PASSWORD`, `RATE_LIMITED`, `SERVICE_UNAVAILABLE`; інфраструктурна помилка не відкликає основну сесію | `admin-elevation.errors.ts` |
| CSRF для cookie-автентифікованих мутацій | `SameOriginGuard`: state-changing запит із cookie потребує `Origin` з `WEB_ORIGINS`; Host і forwarded-заголовки не довіряються | `same-origin.guard.ts` |
| Аудит без секретів | `ADMIN_ELEVATION_GRANTED`, `DENIED`, `LOCKED`, `ENDED` через `AuditWriterService` у тій самій транзакції; пишуться лише id, причини і час | `admin-elevation.service.ts` |
| GraphQL-контракт | `adminElevationStatus`, `elevateAdminSession(input: {currentPassword})`, `lockAdminSession` | `admin-elevation.resolver.ts`, `src/schema.gql` |
| AS-11: Command Deck | Перевірка назви ролі збережена (див. §15.3) | `core/authorization/admin-command-deck.resolver.ts` |
| AS-09 | Без автоматичного видалення, TTL, cleanup, ручного видалення і редагування; доступ Owner | Рішення власника, §9 |
| Тестовий override поза `src` | Spec-локальний двійник у `localization/infrastructure/admin-session-boundary.spec.ts`; імпорт `test/support` прибрано | spec |

### 15.2 Міграція

- `20261213100000_admin_elevation`: enum `AdminElevationEndReason`, таблиця `AdminElevation`, унікальний індекс на `activeSessionId` (NULL-значення не конфліктують), індекси `(userId, elevatedAt)` і `(sessionId)`, FK на `users` і `sessions` з каскадом.
- Перевірка дрейфу: `prisma migrate diff --from-config-datasource --to-schema … --exit-code` дає `No difference detected`.
- Тестова БД: ізольована `dss_asb_test` з окремою роллю. Пароль лише в ігнорованому `apps/api/.env`.

### 15.3 Рішення і знахідки під час реалізації

- **AS-11 (знахідка 1).** Перевірка назви ролі `admin`/`owner` поряд із permission не є зайвою. Користувач, якому пряме право `admin.command-deck.access` видано без ролі, має отримати відмову (`appearance-transport` e2e). Прибирання розширило б повноваження, тому перевірку збережено. Це відхилення від формулювання «прибрати зайві перевірки ролей», рішення фіксую тут.
- **Command Deck probe і елевація.** `adminCommandDeckAccess` лишається permission-only без вимоги елевації. Існуючий e2e очікує `true` для адміна без елевації. Вимога пароля перед входом у Command Deck на сервері потребує рішення власника: або погоджено оновити цей тест, або ввімкнути елевацію для probe разом з Command Deck UI (E6). Без змін тесту не можна.
- **Власник отримує всі permissions** (seed), тож прибирання перевірки ролі не змінило б його доступ. Саме перевірка ролі обмежує доступ понад permission.
- **Лічильник спроб** винесено в core (Redis); залежності `core → modules` немає.
- **Знахідка 2** (test-support у `src`) закрита.

### 15.4 Відкрито (не реалізовано в цьому пакеті)

- **E6 Command Deck UI** (стани locked, elevating, elevated, re-auth) і **browser E2E**: не реалізовано. Веб-клієнт не має екрана підтвердження пароля.
- **AdminSessionBoundaryImpl для Localization Registry**: не створено. `LocalizationActor` не містить `sessionId`, а його зміна торкається Localization API, яке без окремого погодження не змінюємо. `UnavailableAdminSessionBoundary` лишається прив'язаним до production.
- **Привʼязка до production** не виконана: рішення після E7 і незалежного security review.
- **CSRF для REST і Server Actions**: REST-адмін-ендпоінтів і Server Actions для адмін-операцій немає. SameOriginGuard покриває GraphQL-мутації. Synchronizer-token не впроваджено: адмін-мутації автентифікуються Bearer-токеном, тож cross-site підробка без cookie неможлива, а cookie-запити перевіряються за Origin.
- **Читання аудиту Owner**: окремого API чи екрана немає.
- **Загальна політика retention аудиту**: окремий майбутній пакет (AS-09).
- **LOC-04F/G, LOC-05, LOC-06, Revision 05**: не починалися.

### 15.5 Перевірки

| Набір | Результат |
| --- | --- |
| Юніт: політика, guards, interceptor, same-origin, limiter, localization spec | 27 з 27 пройшли |
| Інтеграція на реальній БД і Redis (`admin-elevation.e2e-spec.ts`) | 16 з 16 пройшли |
| Регресія e2e: `appearance-transport` (Command Deck probe), `localization-registry` | 37 з 37 пройшли разом з інтеграцією |
| Регресія юніт: auth, authorization, auth-module, localization, admin-elevation | 222 пройшли, 54 пропущено (були пропущені й раніше) |
| Lint (змінені та нові файли) | Без помилок |
| Typecheck і `nest build` | Пройшли |
| Drift-перевірка схеми | Без різниць |
| GraphQL-схема | `src/schema.gql` згенеровано сервером, містить нові типи |

Повний Full CI, Required Merge Gate і browser E2E перевіряються після відкриття PR.

## 16. Виправлення за незалежним переглядом PR #393

Переглянутий HEAD перед виправленням: `d54a76013343fc6b4f32520d30e37689da0498fb`. Вердикт перегляду: «Changes Required». PR не зливається без повторного незалежного Security Review і явного дозволу власника.

### 16.1 Матриця: знахідка → реалізація → доказ → статус

Статус: **Виконано** означає, що реалізація є і перевірена тестом у цьому пакеті. **Частково** означає, що є реалізація, але бракує тесту або повного охоплення. **Відкрито** означає, що не зроблено.

| Знахідка перегляду | Реалізація | Доказ перевірки | Статус |
| --- | --- | --- | --- |
| P1 CSRF: лише Origin недостатньо | `admin-csrf.ts`: токен, прив'язаний до `Session.id`, HMAC, строк 60 хв, порівняння за сталий час; `AdminCsrfGuard` вимагає заголовок `x-dss-admin-csrf` для всіх адмін-мутацій, Origin перевіряється, коли присутній; query `adminCsrfToken` видається лише допущеному користувачу | Юніт: `admin-elevation-guards.spec.ts` (відсутній, підроблений, чужа сесія, прострочений, майбутній токен, чужий Origin) | Виконано (сервер). Веб-BFF не пересилає токен, це відкрито |
| P1 CSRF: транспорт, SSR/BFF | Задокументовано: Server Components і Server Actions викликають API з Bearer без cookie, тож CSRF має бути на API | Аналіз коду `apps/web/src/proxy.ts`, `features/auth/admin-access.ts` | Виконано (аналіз) |
| P1 CSRF: покриття REST і Server Actions | Адмін-REST-ендпоінтів і адмін-Server Actions немає; охоплено GraphQL-мутації `elevateAdminSession`, `lockAdminSession` | Огляд resolver-ів | Частково: матриця покриття без записаних REST/Server Actions |
| P1 Конкурентність елевації: lock під час перевірки пароля | Епоха `Session.adminElevationEpoch` піднімається кожним відкликанням; `elevate` перевіряє епоху, `authVersion` і стан сесії в короткій транзакції; довгих блокувань під час перевірки пароля немає | e2e: `fences a pending elevation when a lock lands during password verification` | Виконано |
| P1 Конкурентність: revoke, logout, ban, зміна облікових даних | `AdminElevationRevocationService` у тих самих транзакціях: ban, деактивація, зміна облікових даних, reset пароля, вимкнення 2FA, revoke, revoke-others | Тести на реальній БД відсутні для кожного callsite | Частково: wiring є, інтеграційних тестів на кожен шлях немає |
| P1 Fencing активності | `AdminElevationRef` (`elevationId`) передається з guard у інтерцептор; `recordActivity` оновлює лише рядок з цим id; `lastActivityAt` не рухається назад | e2e: `does not let an old elevation reference extend a newer elevation`, `does not let a stale activity restore a locked elevation`; юніт: інтерцептор передає посилання | Виконано |
| P1 Єдина політика допуску | `admin-access.policy.ts`: `isAdministrativeEligible` (право + роль admin/owner); `AdminEligibilityGuard` для адмін-query і мутацій елевації | Юніт: звичайний користувач з прямим правом отримує FORBIDDEN | Виконано для елевації. `AdminCommandDeckResolver` лишається з власною перевіркою ролі (AS-11), не переведений на спільну політику |
| Command Deck probe: розділення допуску і елевації | Probe не змінено: лишається permission + роль, без пароля, без захищених даних. Екран «лише підтвердити пароль» не реалізовано | `appearance-transport` (4/4) | Відкрито (UI і контракт стану) |
| P2 Лімітер: атомарний успіх | Резервація до перевірки; успіх знімає лише власну резервацію (`DECR`), не видаляє лічильник і блокування; блокування має TTL | Юніт: `releases only its own reservation...`; e2e: ліміт між сесіями | Частково: немає тестів гонок успіх–помилка і скидання–новий lock |
| P2 Аудит: повнота | Аудит: GRANTED, DENIED, LOCKED, ENDED, ADMIN_OPERATION_DENIED; відкликання пише ENDED з причиною; дублювання не передбачено (умовне оновлення) | e2e: аудит без секретів | Частково: не покрито усі події (наприклад, idle/absolute при читанні статусу) тестами |
| P2 Аудит: IP і User-Agent | Не маскуються, лише обрізаються за довжиною (64 і 256). Обрізання не є маскуванням; правила зберігання і доступу не змінено | Огляд `audit-redaction.service.ts` | Задокументовано. Політику маскування PII потребує рішення власника |
| P2 Аудит: читання Owner | Окремого читання немає | — | Відкрито |
| Інваріанти БД: nullable UNIQUE | Документацію виправлено: `activeSessionId` є звичайним UNIQUE, PostgreSQL дозволяє багато NULL, тож унікальність стосується лише активних рядків | Міграція `20261213110000_admin_elevation_fencing` | Виконано |
| Інваріанти БД: CHECK і складений FK | CHECK: активний збігається з сесією; активна без кінцевих полів; завершена звільнена з причиною; строки впорядковані. Складений FK `(sessionId, userId)` гарантує власника | `prisma migrate deploy` на ізольованій БД; 4 CHECK присутні; drift-перевірка без різниць | Виконано (застосування). Негативних тестів вставки немає: Частково |
| E4: `AdminSessionBoundaryImpl` | Перевіряє сесію, конкретну елевацію (`assertElevated`) і дозвіл; `LocalizationActor.sessionId` з довіреного auth-контексту | 4 тести через test DI: без сесії, без елевації, без дозволу, успіх | Виконано. Production прив'язка лишається `UnavailableAdminSessionBoundary` |
| E6: UI Command Deck (стани, блокування, multi-tab) | Не реалізовано | — | Відкрито |
| Browser E2E (сценарії приймання) | Не реалізовано, керований годинник для E2E не створено | — | Відкрито |
| Full CI і Required Merge Gate | Не запускалися на фінальному HEAD | — | Відкрито |

### 16.2 Перевірки, які виконано

| Набір | Результат |
| --- | --- |
| Typecheck API (`tsc --noEmit`) | Пройшов |
| Lint змінених файлів (eslint) | Без помилок |
| Юніт: admin-elevation, localization, auth-репозиторії | 63 пройшли, 43 пропущено (репозиторні тести з БД пропускаються без окремого прапора, як і раніше) |
| Інтеграція на реальній БД і Redis: `admin-elevation` і `appearance-transport` | 22 з 22 пройшли (Redis `REDIS_PORT=6390`, ізольований від `dss_redis`) |
| Drift-перевірка схеми після міграції | Без різниць (код виходу 0) |

Не виконано: повний набір юніт-тестів API, `nest build`, `graphql:check`, веб-перевірки, Playwright E2E, Full CI.

### 16.3 Що залишається до готовності до злиття

1. E6 UI Command Deck з усіма станами і синхронізацією вкладок, без таймера в браузері як джерела істини.
2. Веб-BFF, який пересилає CSRF-токен для адмін-мутацій.
3. Browser E2E за сценаріями приймання з керованим годинником і окремими портами.
4. Інтеграційні тести відкликання на кожному auth-шляху і негативні тести CHECK.
5. Тести гонок лімітера на реальному Redis.
6. Читання аудиту Owner (мінімальний захищений endpoint, якщо існуючої інфраструктури недостатньо).
7. Повний CI на фінальному HEAD і повторний незалежний Security Review.
