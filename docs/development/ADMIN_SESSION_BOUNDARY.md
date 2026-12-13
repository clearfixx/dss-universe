# Admin Session Boundary — архітектурний контракт (LOC-04E)

> Статус: **чернетка для погодження власником.** Документ готує контракт. Він не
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
  └─ AdminElevationGuard        елевація валідна, прив’язана до поточного Session.id,
  │                             не заблокована, не прострочена; оновлює lastActivityAt
  └─ PermissionsGuard           потрібне permission (наявний механізм)
  └─ policies                   решта чинних authorization policies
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
| `lastActivityAt` | timestamp | оновлюється лише явними адмін-діями (T5) |
| `idleExpiresAt` | timestamp | `lastActivityAt + idleTimeout` (15 хв, налаштовується) |
| `absoluteExpiresAt` | timestamp? | абсолютний термін — **рішення §9** |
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
| Idle 15 хв | `ELEVATED` → `LOCKED(IDLE)` | Відлік лише від явних адмін-дій; polling не рахується |
| Адмін-операція | `lastActivityAt` оновлюється | Лише якщо елевація активна |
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

## 9. Відкриті рішення власника (потрібні для реалізації)

1. **15 хвилин:** чи це лише inactivity timeout, чи також абсолютний термін елевації? Пропоную: inactivity 15 хвилин + абсолютний термін, значення на вибір власника. Без абсолютного терміну елевація живе, поки є активність.
2. **Що вважається активністю:** будь-яка адмін-операція чи лише явна дія користувача в Command Deck? Пропоную: адмін-операція, ініційована користувачем.
3. **Пороги** для підбору пароля: кількість спроб і вікно. Пропоную значення за патерном login-abuse, узгоджене з owner.
4. **CSRF-механізм:** токен у заголовку + перевірка `Origin` (пропоную) чи лише `SameSite` + `Origin`.
5. **Політика відмови при збоях:** fail closed (пропоную, підтвердити).
6. **Хто може елевуватися:** лише owner, чи також admin за явним делегуванням permission? Пропоную: owner-only за замовчуванням, делегування через permission без зміни коду.
7. **Видимість і зберігання аудиту** елевації (хто бачить, як довго).
8. **Міграція** `AdminElevation`: погодити окремо від реалізації.
9. **Знахідка 1** (роль замість permission в `AdminCommandDeckResolver`): виправити в LOC-04E чи окремим пакетом.
10. **Розміщення цього документа:** винесено в окремий branch від `main` без PR. Рішення щодо подальшого місця — за власником.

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
