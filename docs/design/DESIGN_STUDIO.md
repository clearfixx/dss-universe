# DSS Design Studio

Internal engineering tool inside Command Deck for designing, demonstrating, testing and accepting future DSS Universe screens with the **real** shared components. It is not a product, a CMS or a Figma replacement. Package: DS-Studio-01 (merged into `main` in PR #370, squash `fca75808`). First prototype: `community-hub-hero` (DS-Studio-02, Revision 03, Draft).

## 1. Purpose
Show the current design system, host interactive screen prototypes built from shared UI, check responsiveness, states and design scopes, record approved decisions and hand approved presentation code to production modules.

## 2. Architecture
```
Semantic tokens → @dss/design-system recipes → shared UI (components/ui) → module presentation components → prototype composition | production composition
```
No second UI library, no new app, backend, auth or permissions. Files:

| Path | Role |
| --- | --- |
| `features/design-prototypes/types.ts` | contract: status, module, scope, viewports, metadata, entry |
| `features/design-prototypes/registry.ts` | `PROTOTYPE_REGISTRY`, `validateRegistry`, `getPrototype`, `resolvePreview`, `previewHref` |
| `features/design-prototypes/<id>/{metadata,fixtures,prototype}` | one folder per prototype |
| `components/design/studio/*` | catalog, viewer, preview runtime |
| `app/command-deck/design/prototypes/**` | routes |

Production code never imports the registry, fixtures or the Studio runtime (enforced by `isolation.spec.ts`).

## 3. Routes (all behind Command Deck access)
- `/command-deck/design/prototypes` — catalog (search, module and status filters, empty state).
- `/command-deck/design/prototypes/<id>` — viewer; optional `?scope=&scenario=&viewport=`.
- `/command-deck/design/prototypes/<id>/preview?scope=&scenario=` — standalone preview, no Studio chrome.
Existing `/command-deck/design/ui-kit` (Foundations, UI Kit, Colour proposal) is unchanged; the sidebar gains **Screen Prototypes**.

## 4. Access control
Every page calls `loadAdminCommandDeckAccess()` first and answers `404` without it, **before** the prototype id is resolved (no id probing), including the standalone preview URL. No new roles or permissions; the global RBAC model is untouched. Hiding a navigation item is never the protection.

## 5. Prototype Registry
Metadata is source-controlled TypeScript; React components are reached only through a literal dynamic import in the registry (`load: () => import("./<id>/prototype")`), never from a URL, JSON or eval. Contract fields: `id` (stable kebab-case), `title`, `description`, `module`, `version` (x.y.z), `status`, `scenarios` (first = initial), `viewports`, optional `specPath`, `approvedRevision`. `validateRegistry` is run by the tests (unique ids, valid enums, `approved` requires `approvedRevision`, only approved carries one).

## 6. Preview runtime and isolation
The viewer shows the standalone preview in a **same-origin iframe**; the preview route renders no Command Deck shell.

**What this architecture guarantees**
- A separate preview document: Command Deck CSS, design scopes and providers do not leak in, and the prototype's do not leak out.
- The real global CSS and media queries follow the frame's real pixel width (no transform scaling).
- Radix portals render into the preview document's own `body` (checked for Dialog, Popover, DropdownMenu, Select, Tooltip).
- A controlled registry: only registered prototypes can be loaded, through literal dynamic imports; the URL only selects a key.
- Server-side access control on every Studio route, before the prototype id is resolved.
- The current prototype uses local fixtures only.
- Presence: the standalone preview route (`/command-deck/design/prototypes/<id>/preview`) sends no presence, framed or in its own tab; every other page, framed or not, behaves as before (`isPrototypePreviewPath`, covered by `presence-beacon.spec.tsx`).

**What it does not guarantee**
- A same-origin iframe is **not a security boundary for JavaScript**: the preview inherits the capabilities of its origin (cookies, same-origin requests, storage).
- Nothing at runtime blocks a prototype, or a component it imports, from calling the network or a mutation. Static checks cannot see transitive production dependencies.
- `isolation.spec.ts` is a source-level guard (denied imports in Studio files, an import allowlist for prototype folders, no direct network/storage/dynamic-code calls, literal registry imports). It only inspects the current sources and is **not** a runtime sandbox.
- "No production side effects" is therefore kept by architecture rules, the tests above, and mandatory Code Review of every prototype and its fixtures.
Not introduced here: a separate origin, backend or auth, a sandbox runtime, global network interception, new CSP restrictions.

## 7. Design scopes
`legacy` (genuinely unscoped `:root`), `v1`, `kanagawa` (the real `DesignScope`, so portals follow through React context). The viewer's choice is local state; the user's global theme, cookies and storage are not touched. Unknown scope falls back to `legacy`, unknown scenario to the first scenario, unknown prototype id is `404`.

## 8. Viewports
Mobile 390, Tablet 768, Laptop 1280, Desktop 1440, Full width (available). These are test widths, not breakpoints. The iframe gets the real pixel width (no CSS `transform`), the container scrolls horizontally when it is wider than the area; the standalone preview gives full-window testing (Playwright etc.).

## 9. Fixtures and scenarios
Deterministic local fixtures with stable ids and fixed dates; no production API, personal data, uploads or analytics. Scenarios are per prototype (typical: default, empty, loading, error, long-content, permission-limited) and use the shared `Skeleton`/`LoadingState`/`ErrorState`/`EmptyState`. Interactions are local React state; demo actions never mutate anything. **Reset** remounts the preview at the initial scenario.

## 10. Lifecycle
`draft` → `review` → `approved` → `archived`. Statuses are repository metadata; there is no editing UI or workflow. Agents never set `approved`: only the owner approves, tied to a prototype **version** and a Git revision recorded in `approvedRevision`. A significant change to an approved design is a new version with a new approval.

## 11. Adding a prototype
1. Create `features/design-prototypes/<id>/` with `metadata.ts` (`PrototypeMetadata`), `fixtures.ts`, `prototype.tsx` (`export default function X({ scenario }: PrototypeProps)`, `"use client"`).
2. Register: add `{ metadata: xMetadata, load: () => import("./<id>/prototype") }` to `PROTOTYPE_REGISTRY`.
3. Copy `PROTOTYPE_SPEC_TEMPLATE.md` to a spec and link it in `specPath`.
4. Compose shared components only; if a new reusable primitive is needed, record the need separately.
5. Run the web tests; check the catalog, viewer and standalone preview in all scopes and viewports.

## 12. Design acceptance and handoff
ChatGPT designs with the owner and builds the prototype; the owner reviews it in the browser; on approval the owner records version + revision. Claude integrates the approved **presentation components** into the production module under a separate brief, adding real data and business logic in a production container; fixtures and demo handlers stay out of production. Do not pre-emptively refactor existing modules into the presentation structure.

## 13. Responsibilities
Owner: concept, approvals, merge. ChatGPT: UX, prototypes, specs, independent review, design fidelity. Claude: Studio infrastructure, production integration, checks, PRs. Codex: independent engineering tasks per AGENT-CHAT. Do not edit shared tokens/recipes or the same production components concurrently without coordination.

## 14. Verification status and known limitations
| Item | Level |
| --- | --- |
| Registry, catalog, viewer, route access, presence suppression, import guards | automatic unit tests (`vitest`) |
| Catalog → viewer → scope → mobile viewport → Dialog (portal in frame, Escape, focus return) → scenarios → Reset → standalone preview; no mutations or preview presence; menu keyboard, tooltip (hover, keyboard), select Escape; direct preview URL without session/access | automatic browser tests (`apps/web/e2e/design-studio.spec.ts`, Playwright, against a small GraphQL stand-in) |
| Every scope × scenario, viewports 390–1440 without horizontal overflow | manual, real Chromium (Playwright/browser pane) |
| `:active`/hover of destructive buttons, 4x AvatarGroup | script `tools/agent-helpers/design-system/c01-residual-checks.mjs` (real pointer) |
| Forced colors | Chromium emulation only; **real Windows High Contrast palettes are not tested** (open for DS-D) |
| Other browsers (Firefox, Safari), touch devices | not tested |
| Windows/macOS/Linux specific font or scrollbar differences | not tested |

Residual limits accepted at DS-Studio-01 closure (not verified, not fixed): real Windows High Contrast palettes, Firefox, Safari, physical touch devices, pixel comparison, the same-origin iframe as a security boundary, and a third-party process replacing a file the C-01 script created during its run.

Known limitations: scope or scenario change reloads the frame (local prototype state resets); viewer choices are not persisted; the Radix tooltip stays open if the pointer leaves the iframe straight into the parent page (it closes on the next pointer move inside the frame); no visual comparison, comments, backend workflow, screenshots or pixel diff. The Command Deck header requests `/api/media/avatars/fallback/<user>.svg`, which answers 404 on a dev server without the production reverse proxy for `/api`; this is the existing shell, appears on every Command Deck page including the UI Kit, and is unrelated to the Studio.

## 15. Future stages
Visual Comparison and Design Acceptance sections, Layout Patterns, further prototypes (the first, `community-hub-hero`, is in Draft).

## 16. Running the Studio browser tests
`apps/web/e2e/design-studio.spec.ts` runs with the normal Playwright command (`pnpm --filter @dss/web test:e2e`). It needs no backend: the spec starts a tiny GraphQL stand-in (`e2e/helpers/studio-api-stub.ts`) on web port + 50 that answers only the Command Deck access check and the viewer query and records every mutation; `playwright.config.ts` points the dev server at it (other e2e specs are unaffected: with no stub running the API is unreachable exactly as before). Locally, stop any `next dev` of this checkout first (one dev server per directory) or set `DSS_WEB_TEST_PORT`. Waits are on DOM state and React hydration, not fixed sleeps; first visits to a route allow for dev-server compilation through an explicit 30 s on those assertions only.

### Hydration and the API stand-in (CI notes)
- React marks elements one by one while it hydrates, so a button can be interactive while a later one is not. A focus or click that arrives before that is lost without any error. Studio specs therefore wait (`hydrated(...)`) for the **last interactive element** of the prototype before the first interaction. This was the confirmed cause of a CI-only tooltip failure (the Tooltip trigger was not hydrated yet when it received focus; measured: in 12 of 12 loads the Actions button was hydrated while the Tooltip trigger was not).
- `ECONNREFUSED 127.0.0.1:<web port + 50>` in the dev-server log is server-side rendering of other specs asking the GraphQL stand-in after `design-studio.spec.ts` has closed it (it only lives for that serial file). It is noise, not a failure; `ECONNRESET ... aborted` lines are navigations cancelled by the next `goto`.
