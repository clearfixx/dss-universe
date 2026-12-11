# Kanagawa Violet Elevation v1.0

The final colour concept of the Kanagawa design scope (`[data-dss-design="kanagawa"]` in `apps/web/src/app/globals.css`). The colour search is closed: further colour changes only for confirmed accessibility, consistency or functional defects.

The legacy (`:root`) and `v1` scopes are unchanged. Everything already wrapped in `<DesignScope revision="kanagawa">` (Community pages, application shell chrome, Command Deck) uses this palette.

## Surface hierarchy
Darkest to lightest: **Sidebar → Page → Navbar → Card**, then raised surfaces.

| Role | Token | Value |
|---|---|---|
| Sidebar, rail, shell side panels | `--dss-surface-sidebar` (`bg-surface-sidebar`) | `hsl(240deg 13.73% 10%)` = `#16161d` |
| Page canvas | `--background` | `hsl(240deg 12.68% 13.92%)` = `#1f1f28` |
| Navbar | `--dss-surface-navbar` (`bg-surface-navbar`) | `hsl(246deg 12% 16.5%)` = `#26252f` |
| Card, content panel | `--card` | `hsl(246deg 10.2% 19.22%)` = `#2d2c36` |
| Input, Textarea, Select | `--dss-field` | `#26252f` |
| Popover, menu, dialog | `--popover` | `#34333f` |
| Hover rows, tiles, tab lists | `--muted` | `#353441` |
| Selected row, active menu item | `--dss-menu-active` | `#3e3c4c` |
| Active Navbar / Sidebar item | `--dss-nav-active` (`bg-nav-active`) | `#24232e` |
| `--shell-surface` (legacy consumers) | alias of the Sidebar surface | |

**Rule: no local colour overrides of base surfaces.** A component never darkens, lightens, `color-mix`es or adds opacity to Sidebar, Page, Navbar or Card. It picks the token of the role. Translucent tints of semantic colours on top of a surface (for example `bg-warning/10`) are allowed.

## Typography colours (font: Inter, unchanged)
| Use | Token | Value |
|---|---|---|
| Text, card text, popover text, active navigation text | `--foreground` (`--card-foreground`, `--popover-foreground` reference it) | `#dcd7ba` |
| Secondary text, inactive navigation | `--muted-foreground` | `#aea8bf` |
| Metadata (counts, dates) | `--dss-text-metadata` (`text-metadata`) | `#9591a5` |

Mapping of the approved names: "sidebar foreground" is `--muted-foreground`, "sidebar accent foreground" is `--foreground` — no duplicate tokens.

Deviations from the approved list, both for accessibility:
- **Metadata:** `#858198` gives 3.67:1 on a card (below AA for normal text). `#9591a5` is the nearest lighter shade of the same hue that passes on card (4.51), page (5.35), navbar and sidebar. On a hovered (`--muted`) row it is below 4.5; use `--muted-foreground` for essential text there.
- **`--accent-foreground`** stays dark. In DSS `--accent` is the bright violet fill, and `#dcd7ba` on it is 1.59:1. The approved light accent text is what active items already use (`--foreground` on `--dss-nav-active` / `--dss-menu-active`).

## Buttons
- **Primary:** `#957fb8` with `#16161d` (5.15:1); hover lightens to `--accent`. Geometry unchanged.
- **Secondary** (`variant="secondary"`): transparent, text `#c8c093`, 1 px border `#514d60`, no shadow; hover and expanded add a 10 % tint of the text colour. Tokens `--dss-button-secondary-{bg,fg,border}`.
- **Outline** keeps the field look (`--dss-field` + `--input`): it has another meaning and is not restyled as secondary.

## Borders, overlays, scrollbars
`--border` `#3a3946` (decorative dividers, card outline), `--input` `#4a4857` (form control border). Overlays use `--popover`. Scrollbars are thin, thumb `--dss-scrollbar` `#45434f`, transparent track.

## States
Hover: `--muted` (nav rows: half-strength `--dss-nav-active`). Selected: `--dss-menu-active`. Focus-visible: 2 px `--ring` outline, offset 2 px. Disabled: `--muted` surface, muted text, 65 % opacity. Invalid: `--destructive` border.

## Semantic colours
Unchanged: `success`, `warning`, `destructive`, `info` (`--brand-cyan`) and their `-soft` text tones. Use them only for status meaning, never as decoration or as a surface replacement; soft tones are for text and icons.

## Known limits
- The border of form controls (`--input` on card) is about 1.5:1, below the 3:1 non-text guideline for identifying a control (also true before this version). Raising it would change the look noticeably.
- Components that hard-code colours outside the tokens keep them.
