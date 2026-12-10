# DSS Universe — Design System v1.0

Status: implementation contract; visual acceptance pending.

**Recovery notice (2026-11-28):** [DFR color system audit and migration plan](DFR_COLOR_SYSTEM_AUDIT.md) supersedes older navigation and radius planning guidance where inconsistent. Balanced 3/6/10/14 px is the owner-approved provisional scale for Palette Lab, implemented in the opt-in Kanagawa preview CSS. Two-zone Sidebar is the current navigation contract; no decorative glow in working UI. Existing DF implementation notes below are retained as historical implementation evidence.

## Principles

Use the owner-provided Design System and Navigation Language reference images, with later owner decisions taking precedence. Flat matte surfaces, restrained violet accents, quiet dividers, compact controls. No decorative glow, glossy icons or background gradients. Preserve modal backdrop blur. Preserve the approved Upload Center; shared changes must not regress its appearance or behavior.

## Foundation

Use semantic CSS tokens rather than page-specific colors. Proposed implementation baseline (subject to visual acceptance): background #0B0F14, shell #111827, cards #1A2332. Keep accessible foreground, focus and semantic status colors. Inter / Inter Tight is the typography direction; do not silently substitute a different font as final. Spacing scale: 4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96 px. Radius scale: 2, 4, 8, 12 px and full. Controls 4 px, compact details 2 px, cards and standard dialogs 8 px, large surfaces 12 px; full primarily avatars and indicators. Legacy radius values remain outside the opt-in scope.

Use existing shared React primitives, preserve their public API where possible, and normalize size, icon alignment, hover, focus, disabled, invalid and loading states. Preserve keyboard navigation, labels and focus restoration. Replace native selects where appropriate with accessible shared controls without breaking form submission. Dialog footer should use the same surface as the body.

### Implementation contract (DF-01)

The preview is opt-in via `DesignScope` in `apps/web/src/components/ui/design-scope.tsx`. Do not enable it at the document root until visual acceptance. React context carries the scope to Dialog, Sheet and DropdownMenu portal content without moving portal containers. Keep local class overrides and native accessibility contracts intact.

Inter and Inter Tight normal variable WOFF2 assets are bundled under `apps/web/src/app/fonts/` with Latin and Cyrillic subsets and SIL OFL licenses. No network font fetch is required during build. Heading tokens: display 48, H1 36, H2 28, H3 24, H4 20 px; body 18/16/14 and caption 12 px. Use these according to hierarchy, not as a mechanical global replacement.

Shared primitives:
- Button, Input, Textarea, Label, NativeSelect, Checkbox, Radio and Switch: preserve native events, refs, forms and class overrides. Choice fields use native HTML controls rather than a second selection engine; use Radix menus for actions, not form values. Switch is a native checkbox exposed as a switch.
- Dialog, Sheet, DropdownMenu: preserve focus restoration, keyboard navigation and backdrop blur.
- Card, Badge, Avatar, Separator: use semantic surface and status tokens; avatars retain circular shape.
- Table: native table markup with horizontal overflow. Sorting, selection, filtering and pagination remain feature responsibilities.
- Feedback (`feedback.tsx`): Alert, EmptyState, Skeleton and LoadingState. Use explicit live roles for dynamic messages, text labels alongside status colors, and motion-safe skeleton animation.
- NewsPagination and shell Breadcrumbs are existing navigation implementations; retain route ownership and current-page semantics.

This is a staged implementation, not a completion certificate. Control coverage and overlay tokens are implemented; responsive behavior, CI and owner screenshot review must be verified before DF-01 acceptance. Upload Center is excluded.

## Navigation

Navbar is global; desktop Module Launcher is a compact dropdown, not a second sidebar. Sidebar is contextual and must not waste space when empty. Toolbar owns contextual actions. Breadcrumbs use real routes, current page is not a link; mobile may show nearest accessible parent. Global actions must have real capabilities and permission checks. Mission Control is not Command Deck. Use DSS Intelligence naming. Do not invent roles, links or placeholder actions.

### Shell preview boundaries (DF-03B)

Opt the header, contextual sidebar, breadcrumbs and mobile navigation into v1 individually. The main route content and route-owned toolbar controls remain outside the scope until module acceptance; the toolbar layout alone uses consistent spacing. Portal content inherits the chrome scope. Do not scope the entire application shell or alter the approved Upload Center content. Personal Hub and Quick Add use actual existing actions; no role label or notification shortcut is fabricated.

### Public News preview (DF-04A)

News catalog, article, loading and error boundaries opt into v1 locally. Use semantic cards, native filters and shared feedback. Decorative synthetic gradient covers are replaced with a neutral icon fallback in the catalog; the full article no longer displays an empty decorative banner. Existing article content, links, attachment downloads, comments, sharing and pagination contracts are retained. Newsroom, forum-owned components and Upload Center are not migrated by this package.

## Internal UI Kit

Owner-approved location: Command Deck. Proposed route /command-deck/design/ui-kit, integrated by Claude using existing server authorization (canAccessAdminDeck). No public navigation or persistence. Showcase imports actual shared primitives, not replicas. Sections: foundations, components, navigation, overlays, feedback, patterns. Interactive variants and states, responsive preview where practical. No new dependency or Theme Engine implementation required.

## Delivery

DF-00 documentation; DF-01 foundation; DF-02 UI Kit; DF-03 App Shell; DF-04 module consistency; DF-05 visual acceptance. Keep PR #253 draft until owner acceptance. Coordinate via AGENT-CHAT.md; Claude owns administrative integration and community module work. No backend rewrite. Run lint, typecheck, relevant tests and build; compare real screenshots to owner references before acceptance. Do not mark an unreviewed screen accepted.

Reference images supplied in chat: product vision, navigation language, design system, community hub, logo animation, forum, user hover card. Original binary assets and final logo are not yet stored here; do not claim exact visual matching until verified.

### Newsroom preview (DF-04B)

Use scoped semantic editorial list, editor metadata fields, workflow panels and error states. Share editorial status presentation between list and workspace. Keep DssEditor outside any new DesignScope, including its embedded media upload UI; preserve document serialization, editor permissions, workflow guards, versions, scheduling and pin actions. The outer workspace grid remains unscoped until editor acceptance.

### Members and profile preview (DF-04C)

Scope directory and public profile locally; use native filters and shared table primitives, preserve URL filters and ranking data. Boundary pagination controls are real disabled buttons. Preserve profile cover images, social actions, privacy filtering, server-defined title/achievement colors and existing three-column composition. Replace decorative gradients with flat tokens; omit unimplemented overflow actions and unverified shield decoration. Active profile section is announced with aria-pressed. Loading and route failures use scoped feedback primitives. No changes to profile actions, permissions, data loading or Upload Center.

### Settings preview (DF-04D)

Apply isolated DesignScope to owner profile settings and protected platform appearance. Native selects, switches and radio controls retain browser submission and existing action contracts; completion progress announces its actual percentage. Use semantic success/warning/destructive feedback for session and two-factor states. The media removal submit bypasses the unrelated required media ID field; the existing server action remains authoritative. Preserve IAM guards, privacy fields, credential changes, 2FA secret/recovery-code lifecycle, and shell variant persistence. No Theme Engine, new navigation variants, Upload Center or backend changes.

### Mission Control preview (DF-04E)

The authenticated home route uses MissionControlOverview, distinct from administrative CommandDeckOverview. Module cards derive from the existing authenticated navigation registry with admin access disabled; administrative entry remains in the guarded global navigation. The activity feed keeps existing server loading, visit marker and module presenters. Distinguish unavailable from empty feeds, show actual counts, and do not label deterministic counts as an AI-generated briefing. DSS Intelligence is reserved for its real feature. Guest landing, Command Deck, Upload Center and backend stay unchanged.


### DFR — scoped component coverage (2026-11-29)

The Kanagawa preview uses balanced radii (3/6/10/14 px) and tonal hierarchy. It remains opt-in; the legacy v1 scope is retained for comparison. Popover, Tooltip and AlertDialog inherit the portal design scope. Tabs and Accordion use Radix keyboard semantics. Tag supports optional removal with a contextual accessible label. Progress uses native HTML semantics; omit value for indeterminate progress. Spinner is decorative and must accompany a textual loading announcement. ErrorState leaves retry and live announcement ownership to the caller.

Kanagawa-only data and feedback surface rules quiet card footers, selected table rows, alerts, empty states and skeletons. Status text remains meaningful without color. UI Kit examples are local and resettable; they do not call platform services. Toast lifecycle and global placement remain separate work. No global activation or Upload Center migration is authorized by this package. Visual, contrast and keyboard acceptance remain outstanding.


### UI Kit finalization — feedback and navigation

Toast is a controlled presentation primitive with explicit dismissal and status/alert semantics. The UI Kit demonstrates it inline without timers or a global notification provider; global placement, queueing and timeout policy remain integration decisions. Pagination retains the existing page selector, manual entry, ellipses and boundary controls; only the Kanagawa preview selected surface is normalized. Tests cover local dismissal, alternate palette portal scope, Escape and pagination entry. Browser-level responsive, focus restoration, computed contrast and Upload Center regression checks remain acceptance gates.


### Overlay & Select refinement

Kanagawa overlay motion uses explicit enter/exit keyframes (180/140 ms), with reduced-motion opt-out. Tooltip includes a Radix arrow. Menus use 8 px container padding and 36 px minimum item height. The shared Radix Select is demonstrated in form controls; existing native form consumers remain unchanged pending migration checks for validation, submission and reset. No global activation.


### UI Kit acceptance and migration boundary

The palette selector, form sort selector and pagination page selector now share the Radix Select primitive. Pagination preserves direct page entry, boundary controls and load-more behavior. Native selects elsewhere remain supported until their owning module is migrated. The owner accepted the overlay refinement visually, with a remaining pagination select issue subsequently addressed in code; final browser confirmation and CI are still required. App Shell migration must preserve navigation behavior, permissions and the approved Upload Center.


### DFR-03A — application chrome

The existing explicit application-shell scopes (desktop sidebar, header, breadcrumbs and mobile navigation) now use Kanagawa. The main content and route-owned toolbar remain outside these scopes, including Upload Center content. Navigation models, permissions, route ownership and stored sidebar state are unchanged. The expanded personal menu retains its dedicated width and composition instead of inheriting compact menu sizing. Command Deck and module surfaces remain separate migration targets. Browser acceptance and CI are required before expanding the scope.

### DFR-03B — Mission Control surface

Mission Control uses its own Kanagawa scope; module cards use tonal hover rather than a high-contrast border. The shell E2E contract checks Kanagawa chrome colors and portal scope while retaining the unscoped main boundary. Route-owned toolbars and Upload Center are unchanged. Native macOS DEBT-037/R6 qualification failure is tracked separately; no security checks are relaxed.

### DFR-03C — contextual toolbar and content boundary

The shell-owned optional toolbar uses a dedicated Kanagawa scope with semantic divider and foreground tokens, wrapping actions with a 12 px gap. Main retains its existing width and responsive padding, with a minimum width of zero. Route children are not wrapped in the toolbar scope; module-owned controls and Upload Center are not migrated by this change. Mission Control unit coverage now expects its actual Kanagawa scope. Browser acceptance remains required.

### DFR-03D — Command Deck

The separate administrative shell and overview now use Kanagawa semantic surfaces, quiet active navigation, consistent control radii and scoped mobile Sheet. The header is opaque rather than frosted. The UI Kit retains its nested palette comparison. Existing route permissions, disabled future actions, session lookup and logout remain unchanged. Individual admin feature components may still contain legacy styles and require module-level review. Browser acceptance and CI remain pending.

### DFR-04A — News and Newsroom

Public catalog, article, loading/error states, editorial list and existing editor control scopes now use Kanagawa. Card and adjacent-article hover uses tonal surfaces rather than high-contrast outlines. The catalog E2E scope assertion follows the migration. Native form selects retain their submission and controlled-value contracts pending a dedicated migration; the rich editor and upload integration are intentionally not re-scoped. No editorial permissions, data fetching or workflow changes.

### DFR-04B1 — Community Hub browsing

Hub and forum section routes opt into Kanagawa. Shared section and topic rows use semantic surfaces, dividers and text colors while preserving responsive columns, subforum disclosure, counts, links and visibility. Topic detail, composers, moderation and editor/upload surfaces remain separate migration targets. Newsroom scope assertion updated. CI and visual acceptance pending.

### DFR-04B2 — Community topic detail

Topic detail opts into Kanagawa; post cards, quote blocks, action bars, rating, polls and reply composer chrome use semantic neutral surfaces and text. Existing status colors and permission checks are retained. The rich editor implementation is unchanged, but its inherited topic scope requires visual regression checks including upload integration. No voting, moderation or submission logic changed. CI and browser acceptance pending.

### DFR-04B3 — Community authoring and discovery

New topic, search and following routes opt into Kanagawa. Topic composer and inline post editor use semantic field surfaces and visible keyboard focus; existing native form controls, query parameters, validation, permissions and submission logic are retained. Post permalink route remains a redirect. Rich editor source is unchanged; inherited scope and upload integration require browser regression checks. Prior B2 CI was not yet reported when this package was prepared.

### DFR-04B4 — Community moderation and feedback

Moderation overview, trash, sanctions, personal sanctions, not-found, error and hub loading opt into Kanagawa. Shared moderation controls, trash table and feedback surfaces use semantic neutral colors. Existing destructive/status distinctions, permission checks, restoration and sanction logic are retained. Native GET filters remain native. CI for B2/B3 was not available at preparation time; full visual acceptance remains outstanding.

### DFR-04C — Profile and member discovery

Profile view, loading and unavailable states, member directory and its unavailable state explicitly opt into Kanagawa. Profile links, interests, achievements, tabs and member card hover use semantic tokens. Forum author reputation dialog fields and journal dividers follow the same palette. Profile scope unit assertion updated. Existing profile visibility, wall actions, rankings and reputation permissions remain unchanged. Personal Hub menu and Mission Control were migrated in DFR-03. CI and browser acceptance pending.

### DFR-04D — Settings and notifications

Profile settings and unavailable state, platform appearance form and notification center opt into Kanagawa. Two-factor panels use consistent control radii; notification unread surfaces, markers, dividers and keyboard focus use semantic tokens. Existing native form controls retain their submission semantics. Authentication, privacy, session management, 2FA, shell variant persistence and notification read actions are unchanged. Added profile settings scope assertion. CI and browser acceptance pending.

### DFR-04E — Command Deck internal surfaces

Administrative feature views inherit the existing Kanagawa shell scope. Community administration, section settings, tags, moderator assignment, ranking and XP settings, bans, appeals, rules and static page management use semantic neutral surfaces, dividers, text and control radii. Native form submission, role checks, server actions and destructive/status distinctions remain intact. Rich editor implementation and UI Kit comparison scope are unchanged. CI and browser acceptance pending; remaining literal color and focus audit belongs to DFR-04F.

### DFR-04F1 — Consistency audit and acceptance blockers

Public static pages and placeholder module routes now explicitly opt into Kanagawa; community error controls use semantic foreground and focus. Source inspection confirms DesignScope defaults to v1 and uses React context for portals, and the public shell leaves route children outside its chrome scopes. Media Library still has literal legacy colors; AuthGateway uses separate CSS modules. Neither was migrated in this pass, pending a boundary review of media/upload and authentication surfaces. Editor document rendering remains unchanged.

CI evidence: PR #253 is open/draft; at 9d9c02fc check-runs was empty and the latest listed Actions runs were for 8e74266c (successful). Quality Gate listens to pull_request and pushes to main/develop, not arbitrary feature-branch pushes. Missing PR-triggered runs are not evidence of passing checks; the exact cause is unconfirmed. Do not activate globally or merge until the current head passes CI and browser acceptance, including portal inheritance and upload regression.

### DFR-04F2 — Media catalog and authentication

Media catalog route and loading state opt into Kanagawa; catalog filters remain native GET controls. No upload or storage actions were changed. AuthGateway retains its layout and native forms, with an explicit scope, matte surfaces, semantic colors, larger form text, visible keyboard focus and reduced-motion support. Demo content and authentication contracts are unchanged. Browser acceptance of auth layout and media/upload separation remains required.

### DFR-04F3 — Targeted consistency corrections

Pagination popup height now respects both the 16rem cap and Radix available height. Dropdown minimum width and expanded personal menu maximum width respect available space. Forum state panels and post rating controls use semantic foreground/status colors and keyboard focus; moderation tabs follow the same focus and motion contract. No vote, pagination or navigation behavior changed. These are targeted source-level corrections, not a completed exhaustive literal-color inventory. Browser collision, nested scope and upload regression remain acceptance gates.

### DFR-04F4 — Quality gate stabilization

Added regression tests for explicit nested legacy portal scope and Kanagawa dialog backdrop inheritance. Existing UI Kit tests cover palette switching, select, popover and confirmation portals; application shell smoke checks keep main unscoped. At 27e5df00 both check-runs and PR workflow runs were empty; PR #253 remains open and draft. Connector exposes reruns of existing jobs but no workflow dispatch for a new SHA. A normal authenticated Git push to the feature branch is the next diagnostic; do not rerun an old SHA as evidence of current quality. No CI configuration or PR lifecycle changes were made. Upload Center visual regression and full current-head quality checks remain outstanding.


### DS-A — Foundation rules (2026-12-06)

Owner decision 2026-12-06: recipes target the Balanced radius scale 3/6/10/14 px (DFR audit); the 2/4/8/12 px values above remain historical and v1 keeps its current values until the owner retires v1. Recipes consume semantic tokens only and are palette-agnostic.

- **Layers.** `--dss-layer-raised` (10) and `--dss-layer-overlay` (50) are declared on `:root` (portal content renders outside scopes) and typed as `globalTokens.layer` in `@dss/design-system`. Dialog, AlertDialog, Sheet, Dropdown, Popover, Select and Tooltip use `z-(--dss-layer-overlay)`; do not write numeric `z-*` in shared primitives. Values are unchanged from the previous `z-50`/`z-10`.
- **Colour ratchet.** `apps/web/src/config/design-debt-ratchet.spec.ts` stops design debt from growing. It is a way to reduce debt step by step, not a static CSS analyser, and it does not claim to catch every way of writing a colour.
  - *Roots:* `apps/web/src` and `packages/design-system/src` (so future recipes in `packages/design-system/src/recipes` are covered). *Types:* `.ts`, `.tsx`, `.css`. Baseline keys are repository-relative paths with `/` on every platform (`design-debt-baseline.json`).
  - *Excluded, each on purpose:* test files (`*.spec.ts(x)`, `*.test.ts(x)`), declaration files (`*.d.ts`), and the runtime token stylesheet `apps/web/src/app/globals.css`, where literal colours are the legitimate definitions. No directory is excluded except `node_modules`, `dist`, `.next`, `coverage`. Any other `globals.css` is scanned. A missing root fails the test.
  - *Controlled forms (Tailwind v4.3 theme):* prefixes `bg text text-shadow border border-{x,y,t,r,b,l,s,e} divide ring ring-offset inset-ring outline fill stroke shadow inset-shadow drop-shadow decoration accent caret from via to` followed by a colour family (`red orange amber yellow lime green emerald teal cyan sky blue indigo violet purple fuchsia pink rose slate gray zinc neutral stone mauve olive mist taupe`) and a shade `50–950`, with any variant (`hover:`, `dark:`, `md:`, `[&>svg]:`), `!` prefix and opacity modifier; plus hex colours with 3, 4, 6 or 8 digits, including arbitrary values such as `bg-[#…]`.
  - *Deliberately not controlled:* `white`/`black` (not palette steps; backdrops use `bg-black/10`), `rgb()`/`hsl()`/`oklch()` literals, named CSS colours, colours assembled from strings at runtime, `style` objects, SVG attributes other than hex, classes written under another prefix, and colours coming from data. Short words that are valid hex are counted as false positives and sit in the baseline.
  - *Rules:* the check is per file, so a class moved from a component into a recipe is a new debt in the recipe file and fails. A fixed file keeps spare room until the baseline is refreshed; refresh it after removing debt. The baseline changes only with `DSS_UPDATE_DEBT_BASELINE=1` (never automatically); a normal run never writes it. Use semantic tokens (`bg-card`, `text-muted-foreground`, `text-destructive`); status colours via `--success`, `--warning`, `--destructive`. Brand scenes (arrival, sphere, landing) stay in the baseline as accepted exceptions.
- **Removed.** `apps/web/src/config/design-system.ts` (legacy literal palette; no consumer found in any branch or worktree on this computer — see DS_AUDIT_2026-12-06.md §9 for the exact scope).


### DS-B — Component recipes (2026-12-06)

Recipes are typed class contracts in `packages/design-system/src/recipes/<family>.ts`, one file per family, exported from the package index. They own variants, sizes and states; React components in `apps/web/src/components/ui` own markup, behaviour, refs and accessibility, and merge caller classes with `cn(recipe(...), className)`.

**Rules for a new or extracted recipe**
1. Use `cva`; write every class as a complete literal (Tailwind discovers them through the explicit `@source` of the package). No dynamic class building.
2. Semantic tokens only. The colour ratchet applies to recipe files (`packages/design-system/src` is a scanned root).
3. An extraction keeps the previous classes exactly. Add a parity spec in `apps/web/src/components/ui` with the frozen pre-extraction class strings; differences between controls stay explicit and are unified only by a reviewed design change.
4. Keep the public props of the React component. Do not add variants without a real consumer.
5. Scope-specific sizing stays in `globals.css` until its tokens exist for every scope.

**Fields (step 1).** `fieldVariants({ control })` with `input`, `textarea`, `nativeSelect`, `selectTrigger`. The shared surface (border, field background, outline, invalid border) is one constant; focus ring, invalid ring and dark-mode parts are shared by the text-like fields. Step 2 (owner approved 2026-12-06): the Radix select trigger now shares the native select's box and states — `h-8`, `rounded-lg`, `px-2.5`, 3 px ring at 50 %, invalid ring, dark surface; only its flex layout differs. In the Kanagawa scope `select-trigger` joins the field rules in `globals.css` (control height 40 px, radius, field background, disabled background, 2 px focus outline, invalid border), so trigger and input are the same height (before: 36 px vs 40 px). The native select still has no `transition`, placeholder or `md:text-sm` handling; that stays as is.

**Surfaces and Card (step 3).** `surfaceVariants({ level })` in `packages/design-system/src/recipes/surface.ts` owns the filled, rounded, outlined planes: `card` (in-page content), `floating` (Popover, Tooltip, Dropdown content and sub-content, Select list; popover tokens, overlay outline, menu radius, `shadow-md`) and `modal` (Dialog, AlertDialog; same overlay tokens, card radius, no shadow). `cardVariants()` and `cardSlots` (`recipes/card.ts`) hold the Card root and the header, title, description, action, content and footer classes. Components compose them as `cn(surfaceVariants({ level }), "<layout and animation>", className)`; spacing, sizing, animation and the Dropdown sub-content `shadow-lg` stay with the component. Extraction only: `surface-recipe.spec.tsx` freezes the rendered classes of all 15 consumers (Card root default/sm and six slots, Popover, Tooltip, Dropdown content and sub-content, Select, Dialog, AlertDialog). Sheet keeps its own surface (no ring, no radius) and the hand-made card surfaces in modules (about 100 uses of `rounded-… bg-card`) are package C work.

**Badge and Tag (step 4).** `recipes/badge.ts` holds `badgeVariants` (the nine variants, moved unchanged from `ui/badge.tsx`), `tagVariants()` and `tagRemoveButton`. `Badge` and `Tag` keep their props and `data-slot`/`data-variant`; `badge.tsx` still exports `badgeVariants` (re-sourced from the package). `badge-recipe.spec.tsx` freezes the class sets of all nine Badge variants, Tag and the Tag remove button (compared after `cn`, as the components render). Ad hoc chips in modules (`rounded-full … px-2 … text-[10px]`) are package C work.

**Tabs and Table (step 5).** `recipes/tabs.ts` exports `tabsSlots` (list, trigger, content) and `recipes/table.ts` exports `tableSlots` (container, table, header, body, footer, row, head, cell, caption); strings moved unchanged from `ui/tabs.tsx` and `ui/table.tsx`. The components keep Radix wiring, `data-slot`, the `scope="col"` default on `TableHead` and `cn(slot, className)` merging. `tabs-table-recipe.spec.tsx` freezes the rendered classes of all 12 parts. Sorting, selection and pagination stay with callers; hand-made tabs and tables in modules are package C work.

**Menu and feedback (step 6).** `recipes/menu.ts` exports `menuSlots` (content, subContent, item, selectableItem, indicator, label, separator, shortcut, subTrigger); content and sub-content include the floating surface. `recipes/feedback.ts` exports `alertVariants`, `feedbackSlots` (Alert title/description, EmptyState parts, Skeleton, LoadingState, Spinner, ErrorState, Progress) and `toastSlots` (the Toast shell is the modal surface, tone colours, dismiss button). Strings moved unchanged; components keep Radix wiring, roles, `data-slot` and `cn(slot, className)`. `menu-feedback-recipe.spec.tsx` freezes the rendered classes of every menu part, Alert variant, feedback part, Progress and Toast tone. The Select item keeps its own taller row and is not part of the menu recipe; Sheet and Accordion are untouched.

### DS-B Final — recipe architecture completion (2026-12-07)

Closes package B. Package C (module migration) starts only after this is accepted.

**Recipes (`packages/design-system/src/recipes`, one file per family; public exports in `src/index.ts`).**

| File | Exports | Used by |
| --- | --- | --- |
| `button.ts` | `buttonVariants` | Button |
| `field.ts` | `fieldVariants({ control })` | Input, Textarea, NativeSelect, SelectTrigger |
| `choice.ts` | `choiceVariants({ control })`, `labelVariants` | Checkbox, Radio, Switch, Label |
| `surface.ts` | `surfaceVariants({ level })` (card, floating, modal, sheet), `backdropVariants({ motion })` | Card, Popover, Tooltip, Dropdown, Select list, Dialog, AlertDialog, Sheet, Toast |
| `card.ts` | `cardVariants`, `cardSlots` | Card |
| `sheet.ts` | `sheetSlots` | Sheet (geometry, four sides, slide animations) |
| `accordion.ts` | `accordionSlots` | Accordion |
| `badge.ts` | `badgeVariants`, `tagVariants`, `tagRemoveButton` | Badge, Tag |
| `tabs.ts`, `table.ts` | `tabsSlots`, `tableSlots` | Tabs, Table |
| `menu.ts` | `menuSlots` (dropdown parts, `selectItem`, `selectIndicator`) | DropdownMenu, SelectItem |
| `feedback.ts` | `alertVariants`, `feedbackSlots`, `toastSlots` | Alert, EmptyState, ErrorState, Skeleton, LoadingState, Spinner, Progress, Toast |

**Shared control contract.** Design scope → CSS tokens (values stay in `globals.css`) → recipes (names only) → components. Declared on `:root` (legacy), in the shared `v1`/`kanagawa` baseline block (so a nested v1 preview inside Kanagawa resets correctly) and overridden in the Kanagawa block; `semantic-tokens.spec.ts` enforces that all three exist, that `:root` equals the baseline and that heights ascend.

| Token | legacy / v1 | Kanagawa | Used for |
| --- | --- | --- | --- |
| `--dss-control-xs/sm/md/lg` | 24 / 28 / 32 / 36 px | 28 / 32 / 40 / 48 px | button heights, icon button sizes; `md` is also the field height |
| `--dss-control-px-xs/sm/md/lg` | 8 / 10 / 10 / 10 px | 8 / 12 / 16 / 20 px | button inline padding |
| `--dss-field-px` | 10 px | 12 px | input, native select, select trigger, textarea inline padding |
| `--dss-choice-size` | 16 px | 20 px | checkbox and radio box |
| `--dss-switch-width/height/thumb` | 36 / 20 / 14 px | 40 / 24 / 18 px | switch track and thumb |

Radius is not part of this table: it already follows `--radius` and the `--dss-radius-*` tokens per scope. `kanagawaExtensionTokens` now holds only `--dss-choice-outline`; the control sizes moved into the shared contract.

**Scoped CSS removed, with proof.** Kanagawa slot rules for button height/padding/size/weight, icon sizes, field height/padding/background, input/select radius and checkbox/radio/switch dimensions were deleted. A computed-style snapshot of 35 controls × 3 scopes × 4 states × 24 properties (10 080 values) is identical before and after.

**Scoped CSS kept on purpose (documented exceptions).** Button gap and the xs/sm button radius in Kanagawa (the recipe radius is `min(--radius-md, 10|12px)` and `--radius-md` is resolved on `:root`, so it cannot see the Kanagawa radius — removing it changed Kanagawa xs/sm radius from 6 to 10/12 px, caught by the snapshot); Kanagawa focus (outline instead of ring), invalid and disabled treatments, the textarea box (`min-height` 96, padding 10/12), checkbox/radio/switch skins and colours, outline/ghost/secondary button states, menu paddings and overlay animations. These are scope-specific treatments, not shared geometry, and are not forced into tokens.

**Caller overrides.** Callers win: a `className` like `h-12` or `px-6` replaces the token class (tailwind-merge). New in B-Final: that is also true in Kanagawa, where the old scoped height/padding rules used to beat caller classes. No production consumer passes both a size and a Kanagawa-only height today; Kanagawa is only used in the UI Kit and DFR previews.

**Switch geometry.** The thumb offset derives from the existing tokens: `top = (switch-height − switch-thumb − 2px border) / 2`, `translate-x = switch-width − switch-thumb − 6px` (2 px border in total plus a 2 px inset on both sides, with the thumb positioned in the padding box). Measured 2 px / 16 px in legacy, v1 and Kanagawa, identical to the former fixed `top-0.5` / `translate-x-4`. `left` stays `left-0.5`. No new tokens. Checked, unchecked, disabled, keyboard focus and `motion-reduce` were checked in a browser; `forced-colors` could not be emulated with the available tools, so only the generated rule (`forced-colors:appearance-auto`) is verified, not a rendered result.

**Two kinds of acceptance (do not mix them).**

1. *Computed-style parity* (`tools/agent-helpers/design-system/control-snapshot.js`): clones control nodes into scope wrappers and compares 24 computed properties × 4 states × 3 scopes; for Switch also the `::before` styles (`top`, `left`, size, `translate`, background, radius) unchecked and checked. It proves that styles did not change. Disabled/invalid rows are style snapshots, not behaviour checks. A focus sample counts only where `:focus-visible` really matched (the tool reports `focusNotApplied`; the final run had 0). Latest result: 432 samples, 0 differences before/after the Switch change.
2. *Interactive behaviour* (browser, by hand or the overlay harness): opening/closing, keyboard, focus return, Escape order, pointer events. Done for Select/Dropdown/Tooltip inside Dialog and Sheet in v1 and Kanagawa, for a Select with no design scope (opens, lists options, selects, closes, no scope attribute on the list), and for a disabled Select trigger (native disabled button).

Neither is a substitute for the visual acceptance of package D.

**Overlay stacking (known limitation).** Dialog, Sheet, Select list, Dropdown and Tooltip content all use `z-50`. Nested overlays work because later portals are appended later in the DOM; there is no overlay manager. A change that reorders portals or adds a layer above `z-50` must be tested again. Not changed in B.

**Owner decisions recorded (B-Final review).** Three Dialog/AlertDialog/Sheet title styles stay (revisit in D). The Kanagawa exceptions listed above are approved and are not removed for their own sake. Upload Center stays protected; its visual acceptance is an item of the package D checklist (no route exists yet).

**Component matrix (`apps/web/src/components/ui`).**

| Component | Source of design classes | Note |
| --- | --- | --- |
| Button, Input, Textarea, NativeSelect, Select (trigger), Checkbox, Radio, Switch, Label | recipe + control tokens | |
| Card, Popover, Tooltip, Dropdown, Select list, Dialog, AlertDialog, Sheet, Toast | recipe (`surfaceVariants`, `backdropVariants`, `sheetSlots`) | AlertDialog backdrop has no motion (unchanged) |
| Badge, Tag, Tabs, Table, Accordion, Alert/Empty/Error/Skeleton/Loading/Spinner, Progress | recipe | |
| SelectItem | `menuSlots.selectItem` | own taller row, menu-active tokens |
| Avatar, Separator | tokens in the component | exception: no duplication to remove |
| DesignScope | — | provider, no classes |
| Dialog/AlertDialog/Sheet title and description | local strings | exception: three different title styles (`leading-none` only in Dialog); unifying them is a visual change for the owner |
| IconButton | Button `icon-*` sizes | no separate component |

**Boundaries.** B is closed by this PR. C migrates modules (palette utilities, hand-made cards/chips) and starts after acceptance; D is the full UI Kit visual acceptance. Not created: ContextMenu, Pagination API, layout primitives, Theme Engine, provider, `@dss/ui`.

## Semantic colour contract and AvatarGroup (Package C-01)

**Status tokens.** `--destructive-soft`, `--success-soft`, `--warning-soft`, `--info-soft` are the colours for status *text and icons* (also on 5–20 % tinted surfaces). They are never used for fills or borders. Utilities: `text-destructive-soft`, `text-success-soft`, `text-warning-soft`, `text-info-soft`. Used by Badge, Toast, destructive menu item, helper/error text. Values per scope (legacy / v1 / Kanagawa): destructive `#FFA1AD / #FCA5A5 / #F2A6AE`, success `#5EE9B5 / #86EFAC / #B3D08C`, warning `#FFD230 / #FCD34D / #EED3A1`, info `#74D4FF / #7DD3FC / #A1C9D9`. Measured contrast on surfaces and tints is 6.4–13.7:1.

**`--destructive-foreground`** (`#0B0F1A / #0B0F14 / #121219`) is the text colour on solid `--destructive`. `Button variant="destructive-solid"` uses it: dark text, hover/active lighten the fill with `color-mix(in oklab, var(--destructive), var(--foreground) 10 % / 16 %)` (no `/90` alpha, which would break dark text). The tinted `destructive` variant keeps its name, API, fills and geometry; only its text role changed from `text-destructive` (3.85 / 4.20 / 4.42:1 on the tint, below AA) to `text-destructive-soft` (≥4.7:1 on every surface at rest /10 and hover /20). Its `dark:` fills (/20, /30) are unreachable because no `.dark` ancestor is rendered; /30 is reported as informational only. No production destructive button was bulk-migrated. `destructive` (tinted) and `destructive-solid` are two approved variants; the name is final.

**Legacy primary** is `#8457EA` with white text (4.63:1); `--ring` stays `#8B5CF6`; v1 and Kanagawa primaries are unchanged.

**Field border (`--input`) — owner decision 2026-12-07: current values approved; options A and B rejected.** `--input` stays `rgba(139,132,196,0.24)` (legacy), `#536177` (v1), `#36343F` (Kanagawa); `--border`, field fills, border width and geometry are unchanged. Measured worst-case boundary contrast: 1.39:1 / 2.30:1 / 1.04:1. This is a visual-style decision, not WCAG 2.2 AA conformance; where a field boundary is the only cue identifying a field it is an open accessibility risk, to be solved contextually during module migration with surface hierarchy or another sufficiently contrasting cue. Thresholds are not weakened and the current borders are not claimed to pass AA. The study (UI Kit → Field boundary study) stays as reference material.

**Kanagawa principle (long-term requirement for the redesign).** Kanagawa improves readability and visual hierarchy through correctly organised surfaces, not through brighter borders. Separation is achieved by the hierarchy of canvas, shell, card, muted, field and overlay surfaces; tonal differences; typography; spacing and layout; clear interactive states; and contextual cues. Do not compensate for a weak surface hierarchy with bright borders.

**AvatarGroup** (`apps/web/src/components/ui/avatar-group.tsx`, recipe `recipes/avatar.ts`). Data-driven, non-interactive stack built on the existing Avatar:

```tsx
<AvatarGroup members={[{ id, name, imageUrl? }]} max={3} surface="card" size="default" label="Authors" />
```

Canonical import for new code: `import { AvatarGroup } from "@/components/ui/avatar-group"`. 32 px, 6 px overlap, 2 px ring in the parent surface colour (`surface`: canvas | card | muted | overlay), `+N` badge of the same size (`99+` above 99), initials fallback (Unicode-aware, `?` if empty), `role="img"` with an aria-label listing the names, children `aria-hidden`, renders nothing for an empty list. No shadows, gradients or hover motion. `max` is normalised by `normalizeMax`: missing or non-finite (`NaN`, `±Infinity`) → 3; otherwise rounded down with a minimum of 1; if it exceeds the member count everyone is shown without overflow. `surface` must be passed by the consumer to match the real parent surface (no DOM detection or global context). The legacy children-based `AvatarGroup`/`AvatarGroupCount` in `ui/avatar.tsx` are marked `@deprecated` (JSDoc), stay for forum-post-thanks and are removed only after the Forum package migrates its consumers; production groups are not replaced here and no third implementation is created.

**Local exceptions.** Indigo, XP categories and staff roles stay local colours (no `--indigo`, `--category-*`, `--role-*` tokens) and remain counted in the design-debt statistics.

## DSS Design Studio (DS-Studio-01)

Prototype workspace inside Command Deck: see `DESIGN_STUDIO.md` (architecture, registry, isolated preview, scopes, viewports, lifecycle, how to add a prototype) and `PROTOTYPE_SPEC_TEMPLATE.md`. Prototypes compose shared components only; production code does not depend on the Studio.

**C-01 residual checks (closed in DS-Studio-01).** With real pointer in Chromium (Playwright, `tools/agent-helpers/design-system/c01-residual-checks.mjs`): `destructive-solid` active is lighter than hover in all scopes (legacy L 0.672 → 0.692, v1 0.736 → 0.752, Kanagawa 0.749 → 0.760) with dark text; tinted `destructive` hover is /20 in all three scopes (v1 included), text stays `destructive-soft`, and it has no separate active fill (only the 1px press offset). Forced-colors (Chromium emulation only, not Windows High Contrast): buttons fall back to system ButtonFace/ButtonText and stay readable; real Windows High Contrast palettes remain open for DS-D Visual Acceptance. The script is reproducible: it installs and removes its own temporary harness routes, refuses to start if either route directory already exists, never deletes files it did not create, and its lifecycle is covered by `node --test tools/agent-helpers/design-system/temp-routes.test.mjs`. AvatarGroup at 4× device scale shows a single clean 2px ring; the standalone Avatar inner border is not visible as a second outline.

## Kanagawa Violet Elevation v1.0
The final colour specification of the Kanagawa scope (surfaces, text, buttons, states, rules): [KANAGAWA_VIOLET_ELEVATION.md](KANAGAWA_VIOLET_ELEVATION.md). Base surfaces must not be overridden locally.

## DF-02 — UI Kit and component recipes

Builds on packages A, B and DS-B Final (above) and keeps Kanagawa Violet Elevation v1.0 unchanged. Recipes own look and states; `apps/web/src/components/ui` owns markup, behaviour and accessibility; pages own composition only.

### Component matrix

"Before" is `main` at `9746fece`. Tests are Vitest specs in `components/ui` unless noted.

| Group | Component | Before | Now | Style source | States | Remaining |
|---|---|---|---|---|---|---|
| Actions | Button | recipe; secondary restyled by a Kanagawa CSS rule; no loading | `loading`; secondary read from `--dss-button-secondary-*` in the recipe | `button.ts` | hover, active, focus, disabled, loading, expanded | — |
| Actions | IconButton | `icon-*` sizes only | component with required `aria-label` | `button.ts` | as Button | — |
| Actions | ButtonGroup | missing | not created: no consumer needs it | — | — | add with the first real use |
| Forms | Input, Textarea | recipe | read-only look | `field.ts` | focus, invalid, disabled, read-only | border below 3:1 |
| Forms | Field | missing | label + hint + error wiring | `field.ts` (`fieldLayoutSlots`) | invalid | one control per Field |
| Forms | Select, NativeSelect, Switch, Label | recipe | unchanged | `field.ts`, `choice.ts` | open, checked, disabled, invalid | — |
| Forms | Checkbox | recipe | `indeterminate`, with its Kanagawa mark | `choice.ts`, `globals.css` | checked, indeterminate, disabled, invalid | — |
| Forms | RadioGroup | single native Radio | fieldset group | `field.ts`, `choice.ts` | checked, disabled, invalid | — |
| Data | Card, Badge, Tag, Avatar, AvatarGroup, Separator, Accordion | present | unchanged | their recipes | hover, open | — |
| Data | Table | recipe | `TableEmpty` row | `table.ts` | hover, selected, empty | sorting/selection belong to callers |
| Data | Typography | none | `typographyVariants` roles | `typography.ts` | — | existing pages not migrated (DF-04) |
| Navigation | Tabs, DropdownMenu | recipe | unchanged | `tabs.ts`, `menu.ts` | selected, open, disabled | — |
| Navigation | ContextMenu | missing | content, item, label, separator | `menu.ts` | open, focus, destructive | no consumer yet; no sub-menus |
| Navigation | Breadcrumbs | only in the shell | `ui/breadcrumbs` | `navigation.ts` | current | shell not migrated (DF-03) |
| Navigation | Pagination | inside News | `ui/pagination`; News re-exports it | `navigation.ts` | current, disabled | Ukrainian default labels |
| Overlays | Dialog, AlertDialog, Sheet | three title styles | one title/description style (`overlaySlots`) | `surface.ts`, `sheet.ts` | open, focus trap, Escape | — |
| Overlays | Popover, Tooltip | recipe | unchanged | `surface.ts` | open | — |
| Feedback | Alert | colour variants | optional `icon` | `feedback.ts` | five tones | icon is opt-in |
| Feedback | Toast | colour tones | tone icon | `feedback.ts` | dismiss | no queue or placement |
| Feedback | Loader | Spinner only | named `Loader` | `feedback.ts` | busy | — |
| Feedback | Skeleton, Progress, EmptyState, ErrorState | recipe | unchanged | `feedback.ts` | — | — |

### Requirement matrix (DF-02A–F)

Status: **had** — met on `main` before DF-02; **new** — done in DF-02; **partial** — see the note. Evidence names a spec in `apps/web/src/components/ui` unless stated; "kit" is `design-ui-kit.spec.tsx`, "e2e" is the UI Kit test in `e2e/design-studio.spec.ts`. A name here means that spec exercises the behaviour, not that every state of it was checked.

| Req. | Requirement | Status | Evidence | Note |
|---|---|---|---|---|
| A | Button variants, sizes, disabled, icons | had | button; kit "Controls" | secondary and outline are separate variants |
| A | Loading, icon-only button | new | df02-components; e2e | |
| A | Secondary: transparent, sand text, thin border | had, moved to tokens | e2e computed colours; button | |
| A | ButtonGroup | not done | — | no consumer |
| B | Input, Textarea, Select, Switch, Label, Checkbox | had | field-recipe, fields, choice-fields, choice-recipe | |
| B | RadioGroup, helper and error messages, indeterminate | new | df02-components; e2e | |
| B | Read-only | new | field-recipe; catalogue | |
| B | Focus-visible and invalid | had | field-recipe; e2e (focus outline, aria-invalid) | |
| B | No overly contrasting borders | had | — | control border stays below 3:1 |
| C | Card, Badge, Tag, Avatar, AvatarGroup, Table, Separator, Accordion | had | surface-recipe, badge-recipe, avatar-group, tabs-table-recipe, sheet-accordion-recipe, data-display | Avatar and Separator have no spec of their own |
| C | Empty table, typography roles | new | df02-components; e2e contrast | pages not migrated (DF-04) |
| D | Tabs, DropdownMenu | had | tabs-table-recipe, menu-feedback-recipe; kit | |
| D | Pagination: pages, select, manual entry, validation, disabled | had (News), now shared | features/news/news-pagination; kit | keyboard relies on native controls |
| D | Breadcrumbs, ContextMenu | new | df02-components; e2e (Shift+F10, arrows, activation, Escape, focus return) | no production consumer yet |
| E | Dialog, AlertDialog, Sheet, Popover, Tooltip | had | design-scope, surface-recipe; kit | |
| E | One title style | new | sheet-accordion-recipe | AlertDialog and Dialog titles have no dedicated assertion |
| E | z-index, Escape, focus return, portal scope | had | design-scope; application-shell e2e; e2e (Sheet, ContextMenu) | two layer tokens: raised, overlay |
| E | Scoped portal container for Color Lab Compare | not done | — | analysed below |
| F | Alert, Toast, Skeleton, Progress, Empty, Error | had | feedback, menu-feedback-recipe; kit | |
| F | Loader, status icons (not colour alone) | new | df02-components | icons on Alert are opt-in |
| F | Reduced motion | partial | choice recipe, globals.css media rule | not verified per component |
| Catalogue | Real components only; every file in `components/ui` listed and imported | new | config/design-system-boundaries | |
| Catalogue | Variants, sizes, live states, surfaces, purpose, usage, limits | partial | kit; e2e | states are shown for the main components, not for each one; e2e exercises the new components, not only their import; the surface switch affects the catalogue stage only |
| Tokens | No theme name or literal colour in recipes and components | new check | config/design-system-boundaries | `design-scope.tsx` is the one place that names themes |
| Isolation | Nested v1 inside Kanagawa takes its own surface and secondary tokens | new | e2e; design-scope | portals follow the scope through context |
| Accessibility | WCAG 2.2 AA | partial | e2e paragraph contrast on three surfaces and nested popovers | no screen reader or full audit |

### Theme Engine readiness
A theme is a set of values for the tokens in `tokens/semantic-tokens.ts` under a scope selector. DF-02 added the surface, metadata, scrollbar and secondary-button names to that typed contract. Recipes and shared components name no theme and no colour (enforced by a spec). Not ready yet: Kanagawa still styles some slots by CSS rules in `globals.css` (checkbox, radio, menu and surface parts), which a new theme would have to repeat or those rules would have to move into recipes. The Theme Engine itself is not part of DF-02.

### Contracts fixed after visual acceptance
- **Button:** `loading` and `asChild` exclude each other (a type error). A child element such as a link cannot be disabled, so no ARIA-only "disabled" is set on it. A loading button is natively disabled: neither mouse nor keyboard activates it.
- **Checkbox:** a passed `indeterminate` controls the mixed state; it is written back after every render and change, because the browser clears the DOM property on click.
- **ContextMenu:** opens with Shift+F10, focuses the first item, and returns focus to the trigger. Verified in Chromium only; macOS keyboards have no Shift+F10, which is one more reason every action needs a visible path.
- **Metadata on popover surfaces:** `--dss-text-metadata` (#9591A5) is 4.06:1 on #34333F. Inside popover surfaces (`.bg-popover`) Kanagawa maps it to `--muted-foreground` (5.41:1). The global token, the surface and the palette are unchanged. The e2e test requires 4.5:1 for each paragraph of the catalogue stage against the backgrounds actually painted behind it; it is not a WCAG audit.

### Visible production changes
- Dialog titles get normal line height (`leading-snug`) instead of `leading-none`; AlertDialog titles use `--foreground`.
- Read-only inputs and textareas now have the muted fill.
- Kanagawa metadata text on popover surfaces (menus, popovers, dialogs, sheets) uses the muted foreground.
- Kanagawa secondary buttons look the same as before; legacy and v1 too. Only the place of the definition moved.

### Rules
- **New component:** a recipe file per family, semantic tokens only, a thin component in `components/ui`, a spec, a catalogue entry (`components/design/component-catalog-data.ts`).
- **Extending:** add a variant or prop only with a real consumer; callers may pass layout classes, not new colours for base surfaces.
- **Variants:** primary is the one main action; secondary is a quieter named action; outline is a field-like control; ghost is for toolbars; destructive for removal.
- **Accessibility:** icon-only actions need a name; state is never colour alone; context-menu actions must also be reachable another way.

### Known limits
- The UI Kit palette option is still labelled "Kanagawa Hybrid · Balanced" although it renders Violet Elevation (next UI Kit change).
- Control borders stay below 3:1; reduced motion is not verified per component; ButtonGroup waits for a consumer; Theme Engine, portal containers (separate decision), App Shell (DF-03) and module migration (DF-04) are outside DF-02.
- Overlays are portalled to `body`; in Color Lab Compare they take the palette of the last active pane. A scoped portal container is possible (a context read by every `*Content`), but changes the portal contract of production overlays and needs a separate decision.
- `components/states/async-states.tsx` still hard-codes colours; it serves the media library, which this package does not touch (DF-04).
- Accessibility was checked by unit and browser tests of behaviour; no screen reader and no full WCAG 2.2 AA audit.

### Boundaries
DF-02 is this component layer and its catalogue. DF-03 is the App Shell (Navbar, Sidebar, Toolbar, shell breadcrumbs). DF-04 migrates modules to these components.
