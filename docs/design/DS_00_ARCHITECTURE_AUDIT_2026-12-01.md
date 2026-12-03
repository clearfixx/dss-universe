# DS-00 — Design System architecture audit

Date: 2026-12-01. Source baseline: `feature/app-shell-refinement` HEAD `09a5812d4cfc5651bbf15af635a9944d3763895f`. Scope: remote source inspection only; **not** a computed-browser CSS audit or a local test run.

## Baseline and coordination

- PR #253 remains open/draft, GitHub reports mergeable; nine exact-SHA check-runs concluded successfully (Quality Gate, dependency audit, web smoke, API watch restart, three native capability jobs, two containment jobs). These are not visual acceptance.
- Upstream `main` advanced to `6e3a82f5` (#323, Research Lab activity); branch is one upstream commit behind and 109 ahead. The incoming commit changes Research Lab/activity, worker, schema/migration—not shared UI files. Integrate later through the established controlled sync procedure, not during DS-00.
- `coordination/codex-claude/AGENT-CHAT.md` last recorded coordination handoff on November 28, for SYNC-02B; it is not a real-time lease. Open PR #324 `feature/forum-trash-journal` changes forum topic, moderation, editor document/CSS, reply composer, API schemas and generated GraphQL. These files must not be changed in DS packages without refreshed coordination.
- PostgreSQL migration status (100/100), local startup and visual acceptance could not be reverified remotely. No DB operations were attempted.

## Sources and existing contracts

- `docs/design/DESIGN_SYSTEM.md` is an implementation history; its initial blue-violet baseline and Navbar/Sidebar description are superseded by newer DFR entries and the two-zone Sidebar implementation.
- `docs/design/DFR_COLOR_SYSTEM_AUDIT.md` identifies older literal colors and currently provisional Kanagawa field-border contrast. `docs/adr/ADR-0005-theme-engine.md` already accepts versioned/validated allowlisted semantic tokens and rejects arbitrary theme CSS/JS.
- `apps/web/src/components/shell/README.md` still describes a contextual-only Sidebar and a global Module Launcher. This is contradictory to the implemented two-zone Sidebar and the latest owner decision; revise under a separate coordinated Shell/documentation change, not by reverting implementation.
- `AGENTS.md` and `apps/web/AGENTS.md` require helper scripts under `tools/agent-helpers/`, shared-Shell coordination and local Next.js 16 documentation checks before modifying Next.js internals.

## Inventory and duplication map

| Location | Current role | DS-00 finding |
| --- | --- | --- |
| `apps/web/src/app/globals.css` | `@theme inline` Tailwind mapping; legacy `:root`; v1 and Kanagawa design variables; Kanagawa scoped control/overlay CSS | CSS is the working runtime token source. Three palettes coexist intentionally for migration; do not activate Kanagawa globally. Some component-state styling sits in global CSS rather than recipes. |
| `apps/web/src/config/design-system.ts` | Older exported JS literal palette/radii | Contains `#050816`, cyan `#22D3EE` and radius 8–24px unrelated to Kanagawa. GitHub default-branch code search found no consumer besides the definition; verify all branch-specific imports locally before deletion. Do not promote this file as the token source. |
| `apps/web/src/components/ui/button.tsx` and `badge.tsx` | CVA variants | Existing recipe implementations, not blank-slate rewrite candidates. Retain public API and variants, including `asChild` for Button. |
| `apps/web/src/components/ui/card.tsx`, `input.tsx`, `select.tsx`, `choice-fields.tsx` | Semantic classes/data-slots and form semantics | No shared recipe catalog yet. Card `--card-spacing`, Button/Input size/palette and Kanagawa scoped CSS overlap in responsibility; extract incrementally with computed-style parity tests. |
| `apps/web/src/components/ui/design-scope.tsx` | React context + `data-dss-design` wrapper | `v1 | kanagawa` is an established portal contract. Avoid adding a second runtime scope provider in DS-01/02. |
| `dialog.tsx`, `select.tsx`, `tooltip.tsx`, `dropdown-menu.tsx`, `sheet.tsx`, `popover.tsx` | Radix portals | Current components propagate revision onto portal surfaces. Nested scope, overlay/backdrop and focus behavior require browser regression; avoid rewriting portals as style extraction. |
| `apps/web/src/components/design/*` and `/command-deck/design/ui-kit` | Controlled actual-component preview | Demo only; not design source or alternative implementation. |
| `packages/ui/package.json` | Pre-existing `@dss/ui` placeholder | Exists with no components or exposed API. `@dss/design-system` is an independent proposed styles-and-contracts package, not a replacement React UI Kit. Avoid double-implementing React primitives. |
| `apps/web/src/features/editor/*.module.css`, Forum, Admin and Media | Component/feature-owned styling | Literal colors and local CSS require classification: UI state vs semantic content/brand/authorization/hidden data. Editor and forum overlap with PR #324; Upload Center is protected. |
| `apps/web/src/components/shell/dss-application-shell.tsx` and `app/community/following/page.tsx` | Shell-owned outer gutters (16/24/32px); following adds max-w-5xl and a card | Following is a good later layout pilot; nested scoped wrappers are painted automatically unless transparent, and padding may stack. Verify computed styles at desktop/mobile before edits. |

Inventory is source-level, not a complete module-wide literal-class count. The web has existing `class-variance-authority`, `clsx`, `tailwind-merge`, Tailwind v4, Radix, shadcn Nova. Workspace includes `packages/*`; Turbo builds upstream dependencies. Package `@dss/design-system` is not yet present.

## ADR DS-00-001 — source of truth and ownership

**Decision:** CSS-first for runtime token **values**. Keep `globals.css` + existing scope variables authoritative for legacy, v1 and Kanagawa until safe extraction. Introduce a typed TypeScript contract referencing **semantic variable names**, not a second hand-maintained set of color hex values. If CSS is later split into `packages/design-system`, import it exactly once from web with tested cascade order; only then remove the original definitions. Do not implement an independent JS token palette, theme runtime or global activation in DS-01/02.

**Decision:** retain React components in `apps/web/src/components/ui` and `DesignScope` as the compatibility boundary. Extract pure variant recipes only after parity tests; allow local composition classes. Avoid theme-specific recipes and a new `@dss/ui` React layer.

**Decision:** `@dss/design-system` package is justified only when it owns actual typed contracts/recipes or distributable CSS, not empty scaffolding. Keep CSS utility classes statically discoverable; validate Tailwind v4 `@source` if recipe source lies outside web. Validate custom utilities and `twMerge` ordering before broader migration.

**Decision:** postpone persistence, CSS overrides, SSR theme selection and nested portal theme routing to DS-09. Preserve revision semantics and default v1, and do not let themes alter IAM or feature behavior.

## Risk register and gates

1. **High — conflict:** open #324 touches editor/forum/design-sensitive CSS, schema and generated GraphQL. Exclude those paths and coordinate handoff.
2. **High — accessibility:** provisional quiet field outlines below 3:1 where border is the only identifying cue; test computed contrast and focus.
3. **High — scope:** global Kanagawa activation can affect approved Upload Center, media picker, editor controls and auth; explicitly prohibited.
4. **Medium — CSS cascade:** shadcn component classes, unlayered scope tokens, `@layer components`, `@theme inline`, className and Radix portals can override each other. Verify actual computed styles before recipe extraction.
5. **Medium — docs drift:** old navigation and blue-violet references mislead agents; update with explicit historical/superseded annotations instead of a silent rewrite.
6. **Medium — build:** external Tailwind class discovery and `tailwind-merge` custom semantics need isolated tests before moving recipes.

## DS-00 exit / next work

Source architecture and decision boundaries audited; nine baseline CI checks verified. Runtime/browser, local lint/build, Upload Center regression, and live coordination with Claude are **not** validated by this document. Proceed with a limited DS-01 typed semantic contract and DS-02 package bootstrap after explicit file ownership notice; no component migration or shared Shell/editor change in the same commit. Before any write, recheck branch HEAD and PR #324 scope. Preserve PR #253 draft and never update `main` without owner approval.
