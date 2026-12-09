# `@dss/localization`

Framework-neutral localization contracts shared by the API and the web app:
ICU MessageFormat validation, message key contract, locale codes (News subset),
catalog merge and the bundled Ukrainian system messages.

Rules:

- No NestJS, Next.js, Prisma or React imports.
- Behaviour changes here change both API validation and web rendering; cover them with tests.
- The bundled `src/messages/uk.json` is the source of system keys for synchronization.
