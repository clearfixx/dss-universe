# DSS Design Studio

Internal engineering tool inside Command Deck for designing, demonstrating, testing and accepting future DSS Universe screens with the **real** shared components. It is not a product, a CMS or a Figma replacement. Package: DS-Studio-01.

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
The viewer shows the standalone preview in a **same-origin iframe**. A separate document means: the real global CSS and media queries follow the frame width; Radix portals render into the frame's own `body` (checked: Dialog, Popover, DropdownMenu, Select, Tooltip); Command Deck CSS, scopes and providers do not leak in; focus and Escape behave as in production. The preview route renders no Command Deck shell. The presence beacon does nothing inside a frame, and prototypes perform no requests (the isolation spec forbids `fetch`, Apollo, mutations, storage and cookies in prototype code). No CSS or tokens are duplicated.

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

## 14. Known limitations
Scope/scenario change reloads the frame (local prototype state resets); viewer choices are not persisted; no visual comparison, comments, backend workflow, screenshots or pixel diff; Windows high-contrast palettes were checked only through Chromium forced-colors emulation.

## 15. Future stages
Visual Comparison and Design Acceptance sections, Layout Patterns, first real prototype (Community Hub, designed by the owner with ChatGPT).
