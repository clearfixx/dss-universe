# Authentication session lifecycle

The DSS web application keeps access and refresh credentials in secure,
HttpOnly, same-site cookies. The browser never exposes either token to client
components.

## Request lifecycle

1. A fresh access token allows the request to continue.
2. An expired or malformed access token with a refresh token triggers one
   refresh attempt in the Next.js proxy.
3. Successful refresh rotates both tokens and forwards the new credentials to
   the current server render as well as the browser response.
4. Rejected refresh credentials are deleted. Protected routes redirect to the
   login page with a local `returnTo` destination.
5. A temporary authentication-service outage preserves the refresh credential
   instead of destroying the session.

The proxy is an early UX gate, not an authorization boundary. Every protected
GraphQL resolver and every mutating server action must still enforce its own
authentication and authorization.

## Route policy

Private workspaces currently include Command Deck, Media, Members, Newsroom and
Settings. Public news, recovery and password-reset routes remain accessible
without a session. Signed-in users may still use recovery links because a
successful password reset intentionally revokes their previous sessions.

## Cookie policy

- Access token: 15 minutes.
- Refresh token: browser session by default, or seven days when persistence is
  requested.
- Persistent-session marker: HttpOnly metadata used only to retain the selected
  refresh-cookie lifetime after token rotation.

Logout asks the API to revoke the current device session, clears all local
session cookies even when the API is unavailable, and returns the user to the
login page.

## Administrative elevation (LOC-04E)

Адміністративна елевація прив’язана до `Session.id` основної сесії і не замінює її.

- Підтвердження пароля для елевації використовує той самий шлях перевірки, що `changeEmail` (`AuthService.verifyCurrentPassword`).
- Елевація зберігається в таблиці `AdminElevation`. Вона завершується при логауті (відкликання сесії), бані або зміні `authVersion`, при ручному блокуванні, при простої 15 хв або абсолютному строку 8 год.
- Ручне блокування знімає елевацію без виходу з сайту.
- Запити `adminElevationStatus` і фонові запити не продовжують елевацію.
- Деталі: `docs/development/ADMIN_SESSION_BOUNDARY.md` §15.

### Перевірені переходи елевації (LOC-04E, фінальна верифікація)

Переходи перевірено браузерним E2E (`apps/web/e2e/admin-elevation`) на ізольованому середовищі (`dss-loc-asb-test`, PostgreSQL 5434, Redis 6380) і серверними тестами.

| Перехід | Що відбувається | Доказ |
| --- | --- | --- |
| Підтвердження пароля | Елевація створюється лише після правильного пароля; неправильний пароль дає `INVALID_PASSWORD` | browser: «eligible user without elevation…» |
| Ручне блокування | Елевація завершується з причиною MANUAL; основна сесія лишається | browser: «manual lock…» |
| Повторна елевація | Після блокування потрібен пароль знову; створюється нова елевація | browser: «re-elevation…» |
| Бездіяльність і абсолютний строк | Сервер повертає стан IDLE або ABSOLUTE; фонові запити не продовжують елевацію | browser: «idle expiry…», «absolute expiry…»; серверні boundary-тести |
| Мульти-вкладка | Елевація в одній вкладці відкриває другу; блокування закриває її | browser: «an elevation in one tab…» |
| Вихід (logout) | Вихід завершує основну сесію і елевацію; наступний вхід вимагає пароль | browser: «logout ends the administrative session…» |
| Відкликання права | Доступ до Command Deck закрито (404), елевація не відновлюється | browser: «revoked permission…» |
| Недоступність сховища | Елевація закрита (fail closed, `SERVICE_UNAVAILABLE`); після відновлення працює | browser: «an unavailable elevation store…» |
| Захищена операція | Після елевації операція з CSRF приймається; після блокування відхиляється з `ADMIN_ELEVATION_REQUIRED` | browser: «a protected operation…» |
| CSRF | Мутація без токена відхиляється з кодом `FORBIDDEN` | browser: «a mutation without the CSRF token…»; API: `admin-operations-authorization.e2e-spec.ts` |

Політика вирівняна з `docs/development/ADMIN_SESSION_BOUNDARY.md` §17. Production-прив'язка `AdminSessionBoundaryImpl` лишається `UnavailableAdminSessionBoundary` (default deny).
