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

function Checkbox({ className, ...props }: ChoiceProps) {
  return <input data-slot="checkbox" type="checkbox" className={cn(choiceVariants({ control: "checkbox" }), className)} {...props} />;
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
