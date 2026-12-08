# DSS Color Lab (DS-Studio)

Prototype id `color-lab`, status **draft**, no `approvedRevision`. An experimental palette workbench inside the Design Studio. It is a design tool, not a production change: nothing here alters global tokens, the Kanagawa scope, production UI, Upload Center or any other prototype.

Route: `/command-deck/design/prototypes/color-lab` (standalone: `/preview?scope=kanagawa&scenario=workbench|compare|states`).

**Dependency:** the Community Hub, App Shell and Who-online blocks in the Live Preview are imported (relative paths) from the `community-hub-hero` prototype of PR #372. This branch is cut from that PR's HEAD and must merge after it (or be rebased once #372 lands). Shared UI is used from `apps/web/src/components/ui/*` only.

## Areas
- **Token Editor** (`token-editor.tsx`): 34 tokens in 9 groups, each with name, purpose, swatch, colour picker, hex input (also `#rgba`/`#rrggbbaa`), reset-token, change indicator and the resolved colour for derived tokens (`var(--token)` references).
- **Live Preview** (`playground.tsx`): real DS components (Button, Input, Textarea, Select, NativeSelect, Checkbox, Radio, Switch, Label, Card, Table, Tabs, Badge, Tag, Avatar, AvatarGroup, Accordion, Separator, Dialog, AlertDialog, Sheet, Popover, Tooltip, Alert, Toast, Progress, Skeleton, Spinner, EmptyState, ErrorState, DropdownMenu) plus Community Hub blocks.
- **Inspector** (`inspector.tsx`, `pairs.ts`, `color-math.ts`): WCAG 2.2 contrast for 22 text pairs (AA/AAA, large AA/AAA), 5 non-text pairs (3:1, only where the colour identifies a control or state), decorative borders (reported, never a failure) and surface separation (informative). Translucent colours are composited on the real surface. Colours are never auto-corrected.
- **Compare** (`?scenario=compare`): two independent palettes, identical content, difference table with per-token copy in both directions.
- **States** (`?scenario=states`): nine forced states side by side. Forced hover/selected/focus reuse the tokens of the real pseudo-state (muted, menu-active, ring); they approximate real `:hover`/`:focus-visible`, which remain usable by hand.
- **Presets** (`presets-panel.tsx`, `storage.ts`): save as, duplicate, update, delete, reset token/palette, JSON import (validated; unknown tokens dropped with a warning; cycles and invalid values rejected), JSON/CSS export, changed-only export. Persistence in browser local storage under `dss-color-lab:v1`; no DB, no API.
- **Full preview**: hides editor and inspector and requests browser fullscreen. Below 1024 px the three areas become tabs.

## Palettes
- **A — Current Kanagawa**: copied from `[data-dss-design="kanagawa"]` in `apps/web/src/app/globals.css`; a unit test compares every token declared there. Derived tokens are kept as references (`--dss-menu-active: var(--muted)` etc.).
- **B — HTML Original**: read from the owner's HTML Preview 03. Not present in the HTML and inherited from A (not original): destructive, destructive-foreground, destructive-soft, success-soft, warning-soft, info-soft, brand-cyan, dss-choice-outline. Mapping choices from the HTML: popover = menu surface `#2b2936`; secondary = button `#2b2936`; muted = hover tile `#2a2835`; accent = link `#b7a4d8`; selected = `.active` `#343040`; input border = dialog input border `#45404f`; field = `#2b2936`; ring = focus outline `#a18bc9`; shell-surface = sidebar `#201f29`.
- **C — Kanagawa Refined**: the owner's starting hypothesis, applied on top of B (not approved).

## Isolation
Palettes are applied as custom properties on the preview panes only (inline style); the lab chrome stays on Kanagawa A. Typography tokens are never set: font families are identical in every palette (tested). Portalled overlays (Dialog, Popover, Select, …) sit outside the pane, so one stylesheet, present only while the prototype is mounted, applies the palette of the pane last used to `body` and to portalled design scopes. **Explicit limitation (Compare):** the production Dialog, Popover, Select, DropdownMenu, Sheet and Tooltip portal to `document.body` and expose no container, so a dialog opened from pane A or B cannot be scoped to its own pane without changing production components (a portal-container context), which is out of scope. Overlays therefore follow the pane last used and the Compare header says so; overlay appearance in Compare must not be read as an exact side-by-side. Single-palette mode is exact. Overlays are compared by switching the palette and reopening them.

**Full preview:** hides editor and inspector; browser fullscreen is best-effort on top. A refused request keeps the preview mode with a note; leaving fullscreen by Escape/F11 (`fullscreenchange`) ends the mode.

The Studio isolation guard allows web storage in exactly one file (`color-lab/storage.ts`) — the only change to that test.

## Token audit (findings)
1. The Kanagawa scope declares 33 colour tokens; shell-surface exists only in Kanagawa (extension). `dss-link`, `dss-menu-active`, `dss-dialog-footer`, `dss-card-outline` are derived references.
2. Studio/Hub surfaces **do not use `shell-surface`**: Navbar and Sidebar use `card`/local `color-mix` (see Fidelity Fix 02), so the "App Shell" surface of palette C has limited effect until the shell components consume the token — a design-system gap.
3. HTML vs Kanagawa A: page `#17171f` vs `#1b1a22`; sidebar `#201f29` vs card-equal; card `#23222d` vs `#22212b`; primary `#a18bc9` vs `#957fb8`; foreground `#dedbe5` vs `#e6e1df`.
4. **Measured contrast finding:** the form-control border on a card (`input` on `card`) is 1.30:1 (A) and 1.56:1 (B, C), below the 3:1 non-text requirement for identifying a control. All other evaluated text/non-text pairs pass AA in all three palettes. Not fixed (no automatic correction).
5. Surface separation is subtle by design: card vs page 1.20:1 (A); the hierarchy relies on surface steps, not borders.

## Gaps and limits
- No shared ContextMenu, Pagination, Breadcrumbs, Toolbar, Navbar, Sidebar/NavRail or Community Hub blocks in the DS (prototype components used).
- Forced states approximate real pseudo-states. Hidden-content block of the Community Hub is not in the prototype yet (not shown).
- The Inspector computes from the token model; it does not read component-level `color-mix`/opacity (e.g. the Hub's local `color-mix` surfaces) from the DOM.
- Contrast uses sRGB WCAG 2.x maths, not APCA.
