# Prototype specification — Community Hub · Overview (Revision 03)

Prototype ID: `community-hub-hero` (title "Community Hub — Hero & Welcome")
Module: community-hub
Version: 0.2.0
Status: draft
Approved revision: (empty; set only after the owner's explicit visual acceptance)

Design study (DS-Studio-02, Revision 03). Not a production migration: production Community Hub, App Shell, Forum, Moderation Center and Upload Center are untouched. Sources of truth: owner-approved `DSS_Community_Hub_Preview_03.html` (composition and interaction reference, replaces Preview 02), `DSS_COMMUNITY_HUB_V2_AUDIT.md` (requirements CH-01..04, CH-21, CH-22) and the Design System / Design Studio documents. The HTML was only syntax-checked by its author, so it is not treated as browser-validated; every breakpoint below was checked in a real browser.

## Community Hub Design Contract — Revision 03
1. **Identity.** DSS Universe · Community Hub · "Build. Inspire. Grow." The space-station idea is a background metaphor; no member tiers, ranks, XP or gamification.
2. **Surfaces.** Matte Kanagawa hierarchy: page `background`, shell and cards `card`, quiet inner blocks `muted`; borders only on cards and the hero (`card-outline`), accents are functional (`primary`, `link`, `success`/`warning`/`info` soft). No glow, gloss, 3D or gradients. The decorative orbit in the banner is part of the approved composition and uses `border` and a 10 % `primary` fill.
3. **Shell responsibilities.** Navbar = global modules; Sidebar = module navigation from one configuration; Toolbar = actions of this page; Breadcrumbs = place in the hierarchy. Nothing is duplicated between them.
4. **Breakpoints (preview-only arbitrary values; global breakpoints unchanged).** ≥1440 full Sidebar · 1024–1439 collapsed icon rail · 768–1023 Sidebar in a Sheet · ≤767 vertical composition with full-width banner actions. Module links collapse into a "Модулі" dropdown below 1190; search becomes an icon below 768.
5. **Presence.** One deterministic snapshot (`presence-model.ts`) feeds both "Хто онлайн" and "Пульс спільноти". Fixture 123 users / 234 guests / 357 total, 34,5 % / 65,5 %. A future production integration must reuse one query/subscription for both widgets.
6. **Data.** Fixtures only; no GraphQL/REST/WebSocket/Redis, no persistence, no real personal data, no mutations.

## Screen structure
Navbar → (Sidebar | Breadcrumbs + Toolbar → Welcome Banner → forum sections → [recent activity with filters · moderation queue · subscriptions] + [active discussions · help needed · pinned topics · Who online · ranking] → Community Pulse → Footer).

## Mapping to DS components
Button, Card (header/title/action/content), Tabs (activity filters), Dialog (composer, details, topic, online list), DropdownMenu (module, "Більше", bookmarks, notifications, Personal Hub, page actions), Sheet (tablet/mobile Sidebar), Select, Input, Textarea, Avatar, AvatarGroup (+N derived from real data; shared contract shows `99+` above 99), icons from `lucide-react`, brand mark `/brand/dss-logo-mark.svg` (static asset).
Local composition only: `app-shell-context.tsx`, `shell-config.ts`, `welcome-banner.tsx`, `hub-content.tsx`, `online-widgets.tsx`, `create-topic-dialog.tsx`, `presence-model.ts`, `fixtures.ts`.

## Mapping to requirements
- CH-01 Home: decomposed into presentation blocks over fixtures; production containers untouched.
- CH-02 Categories/sections: category cards with subsections, topics, replies, last reply (maps to ForumSectionList; production keeps it).
- CH-03 Topic/activity cards: shared row pattern with title, author, time, replies (maps to ForumTopicRow).
- CH-04 Moderation queue: four queues including auto-hidden; allowed zero queues (`empty-queue`) show "Усі черги порожні." and a calm zero state (maps to ForumModQueue).
- CH-21 Welcome Banner: new presentation component with conditional announcement (details dialog, dismissal, no empty container).
- CH-22 Responsive: 1920 / 1440 / 1280 / 1024 / 768 / 390 plus edges 1439 / 1023 / 767, no horizontal overflow (automated for all of them).
Remaining requirements stay open for later integration (ForumPostFiles, ForumDocument and server contracts are out of scope).

## Scenarios
`default` (Admin, announcement) · `member` (no moderation queue) · `guest` (no create action, no moderation or subscriptions; fixture state only, Studio access stays protected) · `no-announcement` · `empty-queue` · `long-content` (long name, titles, 1 284 503 replies) · `online-empty` (0/0) · `members-only` · `guests-only` · `no-birthdays`. Reset is the Studio's Reset.

## Interactions
Module switch (including from "Більше": the dropdown button shows the active module, `aria-current`), module-specific Sidebar, section tree, hub Sidebar targets (scroll or demonstration dialogs), search filtering activity (Ctrl/Cmd+K focuses it; not covered by automated tests), activity tabs, topic/category/announcement/online dialogs, demonstration composer (the new topic exists only locally), announcement dismissal, Community Pulse expansion. Escape closes overlays; focus returns to the opening control.

## Deviations from the HTML reference (for the owner)
1. Icons are `lucide-react` / the DSS brand mark instead of the HTML's symbols and glyphs (requested).
2. Guests see "Увійти" in place of the Personal Hub button (the HTML shows an admin avatar to guests); notifications, Quick Add and bookmarks stay hidden for guests.
3. Mobile search is an icon that opens a search row; the HTML hides search below 768.
4. Community Pulse tiles, icon squares, the 7-avatar row and the "Привітати" action follow the owner's widget screenshots; counters use the HTML labels ("Загалом онлайн", "Користувачі", "Гості").
5. AvatarGroup shows `99+` where the HTML shows `+119` (shared component contract); the accessible label keeps the exact number.
6. Navbar module buttons use tighter padding below 1440 so a long user name fits at 1280.
7. The collapsed (1024–1439) Sidebar is a separate rail instance (icons with names in `aria-label`/`title`); the tree and footer exist only in the full Sidebar and the Sheet.
8. "Академія" and "Downloads" are illustrative: no such routes exist in the production registry (`components/shell/shell-navigation.ts`), which also names modules differently (Спільнота, Адмінпанель, Новини, Учасники, Медіатека). Role-group names in the Pulse legend (Commander, Guardian, Contributor, Member) are illustrative and must be reconciled with the real role model.

9. Review pass after the first independent review (HEAD da2e3f65): the right-hand stack was taller than the left one, leaving up to 210 px empty before Community Pulse. Cards are now distributed by role without adding any content: Admin keeps the approved order but "Потрібна допомога" sits at the end of the left column (empty space 210 → 90 px at 1440); Member and Guest see fewer blocks, so "Рейтинг учасників" moves to the left column (Member 54 px, Guest 162 px). One line in `prototype.tsx` (`columns`) restores the HTML distribution if the owner prefers it.
10. Readability: all text is at least 12 px (it was 10–11 px for stat labels, legends, ratio labels, category meta, sidebar group titles); the only exceptions are the initials inside the shared AvatarGroup/Avatar. Below 420 px the Pulse tiles stack and category figures move under the description; checked down to 320 px.
11. Sidebar section tree: child items are indented to the parent label, smaller and muted, with no extra borders; an expanded parent is emphasised by weight and a rotated chevron only, so it no longer looks like the current page.

## Gaps in the design system
No shared **Breadcrumbs**, **Toolbar**, **Sidebar/NavRail**, two-segment **Ratio bar** or **Stat tile** primitive; all are composed locally and are candidates for shared primitives. Not changed in this package.

## Integration gates (before any production work)
1. Visual acceptance by the owner (Kanagawa, 1440 and Full width first); only then `approvedRevision`.
2. Reconcile module names, routes and permissions with the production registry and server-side guards.
3. Reconcile Pulse groups with the real role model.
4. One presence data source for both widgets (no duplicate queries or subscriptions); "Дивитись усіх" must link to the real online page.
5. Keep ForumSectionList, ForumTopicRow, ForumPostFiles, ForumDocument, ForumModQueue and their server contracts.

## Accessibility
One h1; landmarks (header, labelled navs, aside, main, footer, region for the notice); `aria-current` for the active module/item; `aria-expanded` on the tree, the Pulse list and menus; labelled icon buttons; a two-segment bar with a text equivalent (`role="img"` label plus a screen-reader summary); focus return after Escape.

## Verification results
Automated (Playwright, real Chromium, Kanagawa): all five Studio viewports and the edge widths 1920/1440/1439/1280/1024/1023/768/767/390/360/320 without horizontal overflow (incl. long content), module switch with active state, composer, online dialog and focus return, Pulse expansion, announcement dismissal, mobile Sheet with Escape and focus return, all ten scenarios and permissions, Reset, no console errors, no mutations. Not verified: Firefox/Safari, touch devices, real Windows High Contrast, pixel comparison, keyboard-only walk of every control (Radix primitives covered), design approval.

## Design Fidelity Fix 02

- **Shell scroll model.** The prototype root is one viewport tall (`h-dvh`, `overflow-hidden`); Navbar is in flow (its height is the only positioning source), the Sidebar/NavRail and `main` are independent scroll containers (`overflow-y-auto`), `main` is the containing block for absolute decorations. No `sticky top-[72px]`, no compensation offsets. Regression: `design-studio.spec.ts` "keeps Sidebar fixed under Navbar" (1920–320).
- **Rows.** `ItemRow` has uniform padding for every row (the former `first:pt-0` is removed); spacing before the list is owned by the container. Regression: "list rows share one geometry".
- **Colour hierarchy (local, token-derived).** Measured vs HTML Preview 03: page `#17171f` (Studio `#1b1a22`), sidebar `#201f29` (Studio equal to card), card `#23222d`, header `#22212c`. The prototype now darkens its page surface and sets the Sidebar one step below the card via `color-mix` of existing tokens. Global Kanagawa/DF tokens are unchanged.
- **Typography/icons.** Both use Inter (installed locally); Studio headings use Inter Tight 600 vs Inter 700 in the HTML; base size 14px in both for UI text. Icon stroke 2px/16px (lucide default) vs 1.6px/18px in the HTML: Sidebar icons now follow the HTML. `-webkit-font-smoothing: antialiased` is a global Tailwind default and has no effect on Windows Chrome; nothing was forced. DPR was 1 in both measurements; no transform/zoom is applied by the viewer. The residual perceived sharpness difference could not be attributed to one cause and needs the owner's side-by-side check.

## Surface tokens (Color Lab Rendering Fidelity)
The prototype no longer derives its surfaces with local `color-mix`: the page canvas is `--background`, the Sidebar and Rail are `bg-surface-sidebar` (`--dss-surface-sidebar`, falling back to `--shell-surface`), the Navbar is `bg-surface-navbar` (`--dss-surface-navbar`, falling back to `--card`), and cards are `--card`. In the Kanagawa scope this lightens the page canvas from the previous derived `#121117` to `#1b1a22` and darkens the Sidebar from `#21202a` to `#17161d`; the Navbar is unchanged (`#22212b`). Composition, sizes and typography are unchanged. The scroll areas declare `color-scheme: dark` and a thin `--muted` scrollbar thumb. Details: `docs/design/prototypes/COLOR_LAB.md`.
