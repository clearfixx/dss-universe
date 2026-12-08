/** Deterministic demo data: stable ids, fixed dates, no randomness, no real people. */
export type SmokeItem = Readonly<{ id: string; title: string; summary: string; status: "ready" | "review" | "blocked"; date: string }>;

export const smokeMembers = [
  { id: "m1", name: "Demo Author" },
  { id: "m2", name: "Sample Editor" },
  { id: "m3", name: "Test Reviewer" },
  { id: "m4", name: "Fixture Owner" },
  { id: "m5", name: "Placeholder Guest" },
] as const;

export const smokeItems: readonly SmokeItem[] = [
  { id: "i1", title: "Surface hierarchy check", summary: "Canvas, card and muted surfaces side by side.", status: "ready", date: "2026-01-12" },
  { id: "i2", title: "Overlay stacking", summary: "Dialog, menu, popover and tooltip in this document.", status: "review", date: "2026-01-14" },
  { id: "i3", title: "Responsive layout", summary: "Panels reflow with the real viewport width.", status: "ready", date: "2026-01-18" },
  { id: "i4", title: "Keyboard navigation", summary: "Focus order, Escape and return focus.", status: "blocked", date: "2026-01-21" },
  { id: "i5", title: "Scope switching", summary: "Legacy, v1 and Kanagawa tokens.", status: "review", date: "2026-01-25" },
  { id: "i6", title: "Empty and error states", summary: "Shared feedback components only.", status: "ready", date: "2026-01-29" },
];

export const longItem: SmokeItem = {
  id: "i7",
  title: "A deliberately very long prototype item title that must wrap or truncate without breaking the surrounding layout on a narrow viewport",
  summary:
    "A long description with an unbroken-looking identifier workspace-smoke-long-content-scenario-extra-extra-long-token and enough text to span several lines so that wrapping, truncation and spacing can be reviewed at every viewport width.",
  status: "review",
  date: "2026-02-03",
};
