import * as React from "react";
import { buttonVariants } from "@dss/design-system";
import type { VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";

import { cn } from "@/lib/utils";
import { Spinner } from "./feedback";

type ButtonProps = React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> &
  // `loading` and `asChild` exclude each other: a link or another child element cannot be disabled.
  (
    | {
        asChild?: false;
        /** Work in progress: shows a spinner, announces busy and disables the button. The label stays. */
        loading?: boolean;
      }
    | { asChild: true; loading?: never }
  );

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  loading = false,
  disabled,
  children,
  ...props
}: ButtonProps) {
  const Comp = asChild ? Slot.Root : "button";

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      disabled={asChild ? disabled : disabled || loading}
      aria-busy={(!asChild && loading) || undefined}
      {...props}
    >
      {loading && !asChild ? <><Spinner />{size?.startsWith("icon") ? null : children}</> : children}
    </Comp>
  );
}

export { Button, buttonVariants };
