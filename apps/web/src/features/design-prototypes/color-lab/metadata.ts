import type { PrototypeMetadata } from "../types";

export const colorLabMetadata: PrototypeMetadata = {
  id: "color-lab",
  title: "DSS Color Lab",
  description:
    "Experimental palette workbench: edit design tokens, compare palettes, inspect WCAG contrast on real DSS components. Palettes live only in this browser (local storage); nothing here changes production or global tokens.",
  module: "other",
  version: "0.1.0",
  status: "draft",
  scenarios: [
    { id: "workbench", label: "Workbench", description: "Token Editor, Live Preview and Inspector" },
    { id: "compare", label: "Compare", description: "Two palettes side by side with a difference table" },
    { id: "states", label: "Interactive states", description: "Forced hover, active, selected, focus, disabled, loading, error, success" },
  ],
  viewports: ["mobile", "tablet", "laptop", "desktop", "full"],
  specPath: "docs/design/prototypes/COLOR_LAB.md",
};
