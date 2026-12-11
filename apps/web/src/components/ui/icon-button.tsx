import type * as React from "react";

import { Button } from "./button";

type IconSize = "icon" | "icon-xs" | "icon-sm" | "icon-lg";

/** A Button that shows only an icon. The accessible name is required by the type. */
export function IconButton({ size = "icon", variant = "ghost", ...props }: Omit<React.ComponentProps<typeof Button>, "size" | "aria-label" | "asChild"> & { "aria-label": string; size?: IconSize }) {
  return <Button type="button" size={size} variant={variant} {...props} />;
}
