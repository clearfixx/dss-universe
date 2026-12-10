"use client";

import * as React from "react";

import { choiceVariants, fieldVariants, labelVariants } from "@dss/design-system";

import { cn } from "@/lib/utils";

/** Native form controls retain browser keyboard, validation and submission behavior. */
function Label({ className, ...props }: React.ComponentProps<"label">) {
  return <label data-slot="label" className={cn(labelVariants(), className)} {...props} />;
}

function NativeSelect({ className, ...props }: React.ComponentProps<"select">) {
  return (
    <select
      data-slot="native-select"
      className={cn(fieldVariants({ control: "nativeSelect" }), className)}
      {...props}
    />
  );
}

type ChoiceProps = Omit<React.ComponentProps<"input">, "type">;

/**
 * `indeterminate` is a DOM property that the browser clears on every click, so the prop is
 * written back after each render and after each change. Passed, it controls the mixed state.
 */
function Checkbox({ className, indeterminate, ref, onChange, ...props }: ChoiceProps & { indeterminate?: boolean }) {
  const node = React.useRef<HTMLInputElement | null>(null);
  React.useLayoutEffect(() => {
    if (node.current && indeterminate !== undefined) node.current.indeterminate = indeterminate;
  });
  const attach = React.useCallback((element: HTMLInputElement | null) => {
    node.current = element;
    if (typeof ref === "function") return ref(element);
    if (ref) ref.current = element;
  }, [ref]);
  const change = (event: React.ChangeEvent<HTMLInputElement>) => {
    onChange?.(event);
    // No render follows when the parent keeps its state.
    if (indeterminate !== undefined) event.target.indeterminate = indeterminate;
  };
  return <input data-slot="checkbox" type="checkbox" ref={attach} onChange={change} className={cn(choiceVariants({ control: "checkbox" }), className)} {...props} />;
}

function Radio({ className, ...props }: ChoiceProps) {
  return <input data-slot="radio" type="radio" className={cn(choiceVariants({ control: "radio" }), className)} {...props} />;
}

function Switch({ className, ...props }: ChoiceProps) {
  return (
    <input
      data-slot="switch"
      type="checkbox"
      role="switch"
      className={cn(choiceVariants({ control: "switch" }), className)}
      {...props}
    />
  );
}

export { Label, NativeSelect, Checkbox, Radio, Switch };
