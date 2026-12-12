# Research Lab frontend acceptance

The backend evidence is recorded in [the backend acceptance report](PHASE_11_RESEARCH_LAB_BACKEND_ACCEPTANCE.md). This report covers RL-7 UI integration and the remaining browser checks on 2026-12-03.

## Delivered UI

- Public catalog, search, canonical reading route, related pages, metadata and sitemap; Research Lab appears in the shared module navigation.
- Private Wiki draft editing with versioned saves, submission, Guardian review and explicit self-publication.
- Published history, revision diff, rollback, subscriptions, comments and rating.
- Audience and interaction controls shown only when the backend grants the corresponding moderation permission.
- Same-origin private Media proxy forwarding the session only to the API, with `private, no-store` and no upstream error body exposure.
- Generated typed GraphQL operations for all of these flows.

## Browser acceptance

On a dedicated `dss_rl_ui_*` PostgreSQL database and Redis queue, the API, web app and Media worker were started locally. `tools/agent-helpers/research-lab/full-flow.mjs` creates fresh actors and tests the real browser and API path. It passed:

1. Author creates a draft, uploads an attachment and submits a revision.
2. Guardian reviews and publishes; a guest reads the publication and downloads the exact Media bytes through the web proxy.
3. Author comments and rates; Guardian self-publishes a later edit and rolls it back through the history UI.
4. A distinct moderator restricts the page to members. The guest receives 404 for the page and file, while a member retains both. Guardian receives no moderation controls. The moderator restores public access and the guest finds the page in Search.

The repository Playwright smoke suite covers desktop catalog/search, a 375 px viewport without horizontal overflow, and guest redirects for private routes. It passed 3/3. The full-flow helper is a local acceptance harness and requires the three services and disposable database; CI runs the browser smoke suite and API E2E separately.

On 2026-12-11, the full-flow harness passed again against current `main` with `run-full-flow.ps1`: it built the local package and Prisma Client, migrated and seeded a new disposable database, ran API/Web/Worker with disposable Redis, and removed the database afterward. The browser verified attachment processing, exact published file bytes, and the 404 response for a guest after access was restricted.

## Local quality evidence

- Web unit tests: 313/313; Research Lab delivery API E2E: 16/16; shell navigation tests: 13/13; architecture tests: 142/142.
- Web and API typecheck, web lint, production web build, Prisma drift check and changed-file Prettier check passed.
- The backend acceptance report records the broader migration, security, replay, performance and recovery evidence. The required PR Merge Gate remains the final integration check.
