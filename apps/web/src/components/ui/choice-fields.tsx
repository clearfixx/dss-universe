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

/** `indeterminate` is a DOM property, not an attribute: it is set on the element and cleared by the next click. */
function Checkbox({ className, indeterminate, ref, ...props }: ChoiceProps & { indeterminate?: boolean }) {
  const attach = React.useCallback((node: HTMLInputElement | null) => {
    if (node && indeterminate !== undefined) node.indeterminate = indeterminate;
    if (typeof ref === "function") return ref(node);
    if (ref) ref.current = node;
  }, [indeterminate, ref]);
  return <input data-slot="checkbox" type="checkbox" ref={attach} className={cn(choiceVariants({ control: "checkbox" }), className)} {...props} />;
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
