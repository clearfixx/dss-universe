import * as React from "react";
import { buttonVariants } from "@dss/design-system";
import type { VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";

import { cn } from "@/lib/utils";
import { Spinner } from "./feedback";

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  loading = false,
  disabled,
  children,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
    /** Work in progress: shows a spinner, announces busy and blocks activation. The label stays. */
    loading?: boolean;
  }) {
  const Comp = asChild ? Slot.Root : "button";

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      disabled={asChild ? disabled : disabled || loading}
      aria-busy={loading || undefined}
      aria-disabled={asChild && loading ? true : undefined}
      {...props}
    >
      {/* Slot needs exactly one child, so a link styled as a button gets no spinner. */}
      {loading && !asChild ? <><Spinner />{size?.startsWith("icon") ? null : children}</> : children}
    </Comp>
  );
}

export { Button, buttonVariants };
