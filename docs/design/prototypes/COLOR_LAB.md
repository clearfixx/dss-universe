# DSS Color Lab (DS-Studio)

Prototype id `color-lab`, status **draft**, no `approvedRevision`. An experimental palette workbench inside the Design Studio. It is a design tool, not a production change: nothing here alters global tokens, the Kanagawa scope, production UI, Upload Center or any other prototype.

Route: `/command-deck/design/prototypes/color-lab` (standalone: `/preview?scope=kanagawa&scenario=workbench|compare|states`).

The Community Hub in the Live Preview and in Full Preview is the real `community-hub-hero` prototype, rendered in its own document (see Rendering fidelity). Shared UI is used from `apps/web/src/components/ui/*` only.

## Areas
- **Token Editor** (`token-editor.tsx`): 34 tokens in 9 groups, each with name, purpose, swatch, colour picker, hex input (also `#rgba`/`#rrggbbaa`), reset-token, change indicator and the resolved colour for derived tokens (`var(--token)` references).
- **Live Preview** (`playground.tsx`): real DS components (Button, Input, Textarea, Select, NativeSelect, Checkbox, Radio, Switch, Label, Card, Table, Tabs, Badge, Tag, Avatar, AvatarGroup, Accordion, Separator, Dialog, AlertDialog, Sheet, Popover, Tooltip, Alert, Toast, Progress, Skeleton, Spinner, EmptyState, ErrorState, DropdownMenu) plus the Community Hub page in a frame (Navbar, Sidebar, canvas, Welcome Banner, section cards, activity, moderation queue, who is online, Community Pulse).
- **Inspector** (`inspector.tsx`, `pairs.ts`, `color-math.ts`): WCAG 2.2 contrast for 22 text pairs (AA/AAA, large AA/AAA), 5 non-text pairs (3:1, only where the colour identifies a control or state), decorative borders (reported, never a failure) and surface separation (informative). Translucent colours are composited on the real surface. Colours are never auto-corrected.
- **Compare** (`?scenario=compare`): two independent palettes, identical content, difference table with per-token copy in both directions.
- **States** (`?scenario=states`): nine forced states side by side. Forced hover/selected/focus reuse the tokens of the real pseudo-state (muted, menu-active, ring); they approximate real `:hover`/`:focus-visible`, which remain usable by hand.
- **Presets** (`presets-panel.tsx`, `storage.ts`): save as, duplicate, update, delete, reset token/palette, JSON import (validated; unknown tokens dropped with a warning; cycles and invalid values rejected), JSON/CSS export, changed-only export. Persistence in browser local storage under `dss-color-lab:v1`; no DB, no API.
- **Full preview**: hides editor and inspector, shows only the Community Hub (both palettes in Compare) at the real width of the window, and requests browser fullscreen. Below 1024 px the three areas become tabs.

## Palettes
**Update (v1.0):** preset D is now the final [Kanagawa Violet Elevation v1.0](../KANAGAWA_VIOLET_ELEVATION.md) and equals the Kanagawa scope in `globals.css`; A is kept as the previous Kanagawa. The D row of the surface table below is current; the A row describes the previous palette.
Four built-in presets. A, B and C are unchanged.
- **A — Current Kanagawa**: copied from `[data-dss-design="kanagawa"]` in `apps/web/src/app/globals.css`; a unit test compares every token declared there. Derived tokens are kept as references (`--dss-menu-active: var(--muted)` etc.).
- **B — HTML Original**: read from the owner's HTML Preview 03. Not present in the HTML and inherited from A (not original): destructive, destructive-foreground, destructive-soft, success-soft, warning-soft, info-soft, brand-cyan, dss-choice-outline. Mapping choices from the HTML: popover = menu surface `#2b2936`; secondary = button `#2b2936`; muted = hover tile `#2a2835`; accent = link `#b7a4d8`; selected = `.active` `#343040`; input border = dialog input border `#45404f`; field = `#2b2936`; ring = focus outline `#a18bc9`; shell-surface = sidebar `#201f29`.
- **C — Kanagawa Refined**: the owner's starting hypothesis, applied on top of B (not approved).
- **D — Kanagawa Violet Elevation**: A with exactly four surfaces replaced by the hierarchy approved after the interactive design test. Everything else is identical to A (a unit test lists the changed tokens). Approved values are `hsl()`; the preset stores their hex conversion (error under 0.5 of a colour step, tested):

| Surface | Token | Approved | Stored |
|---|---|---|---|
| Sidebar (darkest) | `--dss-surface-sidebar` | `hsl(240deg 13.73% 10%)` | `#16161d` |
| Page background | `--background` | `hsl(240deg 12.68% 13.92%)` | `#1f1f28` |
| Navbar (Violet Elevation) | `--dss-surface-navbar` | `hsl(246deg 12% 16.5%)` | `#26252f` |
| Card / content panel | `--card` | `hsl(246deg 10.2% 19.22%)` | `#2d2c36` |

No new bottom border was added to the Navbar. This is a preset for visual acceptance only: nothing was moved into production tokens or UI.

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

## Rendering fidelity (Color Lab Rendering Fidelity package)

### Layout defects: root causes
1. **The Hub answered to the window, not to the pane.** The Hub blocks (Navbar, Sidebar/Rail, banner, grids; about 80 uses of viewport breakpoints such as `md:`, `min-[1024px]:`, `min-[1190px]:`) were mounted inside Compare panes about 370 px wide in a 1440 px window. Every media query saw 1440 px, so a desktop composition (full Sidebar, multi-column grids) was drawn into a narrow column: labels wrapped a few characters per line, cards overlapped and the Navbar was cut. **Cause: Color Lab**, not the Hub components and not the shared DS recipes. The DS components in `components/ui/*` have no viewport-dependent layout except portalled dialogs (`sm:max-w-sm`), which is correct for dialogs; the Hub itself behaves correctly in a real window at 1920 to 320 px (existing e2e).
2. **Compare split by window width** (`xl:grid-cols-2`), not by the space the preview area really has: the two columns lost width to the 680 px of editor and inspector.
3. **White scrollbars:** the Lab and the Hub prototype did not declare `color-scheme`; only `[data-dss-design="kanagawa"]` does (and only at `:where` specificity), so scroll areas outside that scope were drawn light.

### Fixes
- The Hub now renders in a same-origin frame (`hub-frame.tsx`): its media queries follow the real pane width, both Compare panes (and Full Preview) get identical conditions, and its portalled overlays stay in the frame document. The palette reaches the frame as one constructable stylesheet (not a DOM node, so React cannot remove it); the selector doubles its attribute to out-rank the design-scope rules, including portalled scopes. This also removes the Hub from the portal limitation below.
- Compare puts the panes side by side only when the **preview area** (container query) is at least 1152 px wide; otherwise they stack at full width. Each pane is a container; the gallery of DS components uses container queries (`@2xl:`) instead of window breakpoints.
- The Lab chrome and the Hub prototype set `color-scheme: dark`, `scrollbar-width: thin` and a `--muted` thumb (the recipe the production shell already uses for its scroll areas).
- Nothing was hidden with `overflow-hidden`, clipped text, smaller type or scaling.

### Colour fidelity: root causes
The Lab showed the **nominal** tokens; the Hub showed **derived** colours:
- Hub canvas: `bg-[color-mix(in oklab, var(--background) 82%, black)]` → `#121117` instead of `--background` `#1b1a22` (the owner measured `#111116`).
- Hub Sidebar and Rail: `bg-[color-mix(in oklab, var(--card) 88%, var(--background))]` → `#21202a`.
- Hub Navbar: `bg-card` → `#22212b` (token used for a different role).
- The Lab pane painted `--background` itself (`#1b1a22`, measured `#1B1A21`).
- `bg-shell-surface` generated no CSS at all: Tailwind had no `--color-shell-surface` mapping, so the Lab chrome and the Lab "App Shell" block silently used a transparent background, and the Hub never read the token.

Fix: the Hub draws page, Sidebar, Rail and Navbar with tokens only (`bg-background`, `bg-surface-sidebar`, `bg-surface-navbar`). No other `color-mix` that changes a semantic surface exists in the Hub (the remaining ones are translucent tints: `primary/10`, `warning/10`, `muted/70`; they are drawn on the card and are listed below). A unit test fails if a `bg-[color-mix` surface returns.

### Effective surface colours (measured)
Measured in the Community Hub frame (Full Preview, 1024 px wide frame, so the Rail is shown): declared custom property, resolved colour, computed `background-color` of the real element and the effective composited colour. None of these surfaces carries alpha, `opacity` or `color-mix` after the fix, so computed = effective (the `main` element is transparent and shows the page canvas).

| Surface | Token | A declared | A computed | B | C | D declared (hsl) | D computed |
|---|---|---|---|---|---|---|---|
| Page canvas (root) | `--background` | `#1b1a22` | `#1b1a22` | `#17171f` | `#17171f` | `#1f1f28` (240 12.68% 13.92%) | `#1f1f28` |
| Sidebar / Rail | `--dss-surface-sidebar` | `var(--shell-surface)` = `#17161d` | `#17161d` | `#201f29` | `#201f29` | `#16161d` (240 13.73% 10%) | `#16161d` |
| Navbar | `--dss-surface-navbar` | `var(--card)` = `#22212b` | `#22212b` | `#23222d` | `#23222d` | `#26252f` (246 12% 16.5%) | `#26252f` |
| Card / Welcome banner | `--card` | `#22212b` | `#22212b` | `#23222d` | `#23222d` | `#2d2c36` (246 10.2% 19.22%) | `#2d2c36` |

Before this package the same Hub (scope Kanagawa, preset A tokens) drew: page canvas `#121117` (declared `--background` `#1b1a22`, derived by `color-mix` 82% with black), Sidebar `#21202a` (derived, 88% card over background), Navbar `#22212b` (card), cards `#22212b`; the Lab pane drew `#1b1a22`. Declared and computed values now agree for all four presets (e2e asserts them for D).

### Tokens
| Token | Role | Fallback if a scope does not set it |
|---|---|---|
| `--dss-surface-sidebar` (Tailwind `bg-surface-sidebar`) | Sidebar and rail | `--shell-surface`, then `--background` |
| `--dss-surface-navbar` (`bg-surface-navbar`) | Top navigation bar | `--card` (what the Hub navbar used) |
| `--shell-surface` | Original single shell surface | unchanged; production shell still reads it |

Only the two theme lines in `globals.css` were added; no production scope or component was changed, so no other module changes. The previously proposed `--dss-surface-toolbar`, `--dss-surface-nested` were **not** added: no component consumes them yet and their values are not approved. Existing tokens already cover Input/Field (`--dss-field`) and Popover/Raised (`--popover`); nested surfaces use `--muted` today.

### Inspector
New pairs: text and muted text on Sidebar and on Navbar; surface separation Sidebar/page, Navbar/page, card/Navbar, Navbar/Sidebar (informative). The legacy `shell-surface` pairs are kept and labelled legacy. Colours are never corrected automatically.

### Known limits
- Dialogs, menus, popovers, selects and sheets of the **component gallery** are still portalled into the Lab document (see Isolation). Overlays inside the Hub frame follow its own palette.
- The frame is a separate document: it reloads when the Lab reloads, and its scroll position is its own.
- Preset D keeps `border`/`dss-card-outline` of A; `--border` equals the new card colour, so a divider drawn with `border` on a card is invisible. Left as is: surfaces are meant to differ by colour, and those values are not approved.
