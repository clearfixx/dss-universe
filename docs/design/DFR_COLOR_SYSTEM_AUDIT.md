# DSS Universe — Design Fidelity Recovery: color system audit

Status: DFR-01 targeted source audit; implementation and visual acceptance pending.
Baseline: e5ede3a (integrated main and sidebar), storage hygiene merge a2cb889.
Scope: source inspection, not computed browser CSS or exhaustive TSX inventory.

## Findings

- globals.css defines incompatible legacy :root and opt-in [data-dss-design="v1"] palettes. Legacy background/card/shell #0B0F1A/#121726/#0E1320; v1 #0B0F14/#1A2332/#111827. Legacy radius 14px vs scoped 4px; Geist vs Inter/Inter Tight. Body still paints radial gradients. Unlayered legacy border rule also differs from scoped layered rule.
- RootLayout and AppProviders do not activate a single global design theme. DesignScope is a local React context boundary that also propagates to supported Radix portals. Do not delete the portal contract prematurely.
- config/design-system.ts exports a separate background/card/primary/secondary palette (#050816/#111827/#22D3EE/#7C3AED) and radius scale. Actual consumers still require inventory before removal.
- Newsroom news-editor-workspace.tsx has an unscoped outer card, scoped fields and right-hand panels, and independent DssEditor CSS. This directly explains visible discontinuity. Layout and media picker improvements belong to later module fidelity, not a blind token replacement.
- dss-editor.module.css and editor-ai-dialog, editor-content-gate-dialog, editor-draft-recovery, editor-resource-dialog CSS modules contain literal colors, independent radii and shadows/gradients. Migrate styling separately, preserving serialization, media insertion, access controls, toolbar behavior and editor workflow.
- Community Hub and Command Deck community settings/admin kit have literal Tailwind slate/violet/white/status utilities. Shared Button, Card, Input and Sidebar already largely use semantic tokens; reuse rather than rewrite.
- Auth Gateway and Universe Arrival contain dedicated visual styling. Auth has separate acceptance; branded arrival is excluded from ordinary application UI migration.
- MediaLibrary uses shared Card/Button/Input/Badge and literal utility overrides. It is not synonymous with the approved Upload Center. Identify actual Upload Center entry points and embedded editor/media dependencies before global activation; capture baseline and compare real screenshots/behavior. No redesign.
- DESIGN_SYSTEM.md and MOCKUP_CATALOG.md contain older navigation and glow guidance. Owner's newer two-zone sidebar and matte/no-glow decisions supersede those descriptions for working UI.

## Owner-approved provisional radius scale (2026-11-28)

Balanced: 3px compact details/tags; 6px controls/menus/popovers/tooltips; 10px cards/widgets/dialogs; 14px large containers; full for avatars. Subject to visual polishing. This supersedes 2/4/8/12 in the planning contract only; production CSS remains unchanged. Retain 4px spacing grid, Inter/Inter Tight, Lucide, matte surfaces.

## Proposed migration sequence

1. DFR-01A: complete inventory of TSX color utilities, design-system.ts consumers, portal paths and protected Upload Center dependencies. Classify semantic/status/brand/content colors rather than blanket replacement.
2. DFR-02A Palette Lab: compare equal-layout Mission Control concepts with real widget anatomy, using Balanced radii; sample values are illustrative only. No production activation.
3. DFR-02B: owner approves palette and hierarchy; verify text, focus, controls, semantic states and contrast. Canvas/surface/inset/overlay roles, not necessarily four different colors.
4. DFR-03A/B: one authoritative semantic token contract; migrate actual shared primitives; preserve public props, native forms, focus, keyboard and portal behavior.
5. DFR-03C: controlled cascade activation, remove obsolete legacy sources only after consumers migrate; no global switch until protected Upload Center checks and visual review. Keep branded scenes isolated.
6. DFR-03D: incremental guard against new unapproved hardcoded UI colors; allow legitimate brand assets, syntax/content colors and approved exceptions.
7. DFR-04: Shell polish, retaining two-zone navigation; DFR-05: Mission Control informational widgets using real accessible data, no navigation grid or widget builder; DFR-06: module fidelity; DFR-07: responsive visual acceptance.

No footer, Theme Engine, DSS Intelligence implementation or backend rewrite in this package. Main remains unchanged; PR #253 draft. Green CI is not visual acceptance.

## Open evidence

Full source inventory, computed CSS/portal checks, actual Upload Center baseline/dependency map, and original mockup image comparisons still outstanding. Do not mark DFR-01 exhaustive or approve a palette from this report.

## UI Kit — Tonal Hierarchy (owner-approved working direction)

Use the neutral-text Claude reference as conceptual surface hierarchy only, not as an implementation layout. Kanagawa preview: shell #17161D, canvas #1B1A22, card #22212B, field/secondary #292832, overlay #2C2B37, hover/selected #34313F, decorative border #2D2C36, field/outline border #36343F. Keep existing foreground, accent, status colors and Balanced radii. Choice outlines retain #78768A for small control recognition. Focus and invalid states remain distinct. Quiet default field boundaries are provisional: their contrast is intentionally lower than 3:1 and cannot be claimed WCAG AA compliant where the boundary is the sole identification cue. Verify in context and revise before global activation. No global scope or module layout changes; UI Kit acceptance precedes module design.
