# Prototype specification — Community Hub — Hero & Welcome

Prototype ID: `community-hub-hero`
Module: community-hub
Version: 0.1.0
Status: draft
Approved revision: (empty; set only after the owner's explicit design approval)

Design experiment (DS-Studio-02). Not a production migration; production Community Hub is untouched.

## 1. Purpose
Judge the Community Welcome Banner in a realistic page: App Shell context above and around it, a minimal forum context below it. Identity: DSS Universe, "The community behind great software", Build. Inspire. Grow. The space-station idea is a background metaphor only; no roles, ranks, XP or gamification.

## 2. Screen structure
Navbar (global navigation) → Sidebar (module navigation) → Breadcrumbs + Toolbar (this page's actions) → Welcome Banner → recent discussions, forum categories, compact community information.

## 3. Layout
Banner: one calm surface (`bg-card`), eyebrow, greeting, one-sentence purpose, primary action, secondary text action, one compact helper (online members). The notice is a muted strip inside the banner and does not exist in the DOM when absent or dismissed. Content below uses shared Cards on the page background; hierarchy comes from surfaces, not borders.

## 4. Shared components
Button, Badge, Card (+ header/title/description/content), Dialog, DropdownMenu, Sheet (mobile navigation), Select, Input, Textarea, Avatar, AvatarGroup. Icons: `lucide-react`.
Local composition only (prototype-specific): `app-shell-context.tsx` (Navbar, Sidebar, Breadcrumbs, Toolbar), `welcome-banner.tsx`, `create-topic-dialog.tsx`, `hub-content.tsx`.
Missing primitives: no shared **Breadcrumbs** or **Toolbar** component exists; both are composed locally here from lists/buttons and are candidates for a future shared primitive (not changed in this package).

## 5. Semantic tokens
Only existing roles: background, card, muted, foreground, muted-foreground, primary, secondary, info/warning soft. No new tokens, no hardcoded colors, no glow or gradients.

## 6. Responsive behavior
Checked at 390 / 768 / 1280 / 1440 / full without horizontal overflow (automated). Below `lg` the Sidebar becomes a Sheet opened from the Navbar; below `md` the global links hide; below `xl` search becomes an icon. No CSS transform scaling.

## 7. Interaction behavior
Local React state only. Mobile navigation sheet (Escape closes, focus returns), user and page-action dropdown menus, "Створити тему" opens a demonstration dialog (nothing is created), the notice can be dismissed. Guests see a sign-in explanation instead of the form (fixture state only; Studio access stays protected).

## 8. Scenarios
- `default` — signed-in member, standard greeting, routine notice.
- `announcement` — important notice with action.
- `no-announcement` — no notice, no empty container.
- `guest` — signed-out fixture state.
- `long-content` — long name, titles, categories and notice.
Loading/error states are intentionally absent: a static Hero has no meaningful ones.

## 9. Accessibility
Heading hierarchy (one h1), landmarks (header, nav ×3 with labels, main, region for the notice), `aria-current` on current items, labelled icon buttons, live region for demo feedback, keyboard operation through shared Radix components.

## 10. Functional invariants
No GraphQL/REST/WebSocket/Redis, no production data containers, no persistence, no real personal data, no mutations.

## 11. Protected areas
Production Community Hub, App Shell, Forum, Newsroom, Personal Hub, Upload Center.

## 12. Production handoff
Nothing to hand off until approved. When approved: the Banner's markup and spacing become a presentation component; data and logic stay in production containers.

## 13. Acceptance criteria
Owner's design acceptance in Kanagawa at 1440 and Full width first. Technical tests do not replace it.

## 14. Verification results
See the PR description. Automated: Studio e2e (scope, all viewports without overflow, mobile sheet, dialog, scenarios, long content, reset, no console errors, no mutations). Not verified: Firefox/Safari, touch devices, real Windows High Contrast, pixel comparison, design approval.
