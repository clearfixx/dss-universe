import * as React from "react";

import { fieldVariants } from "@dss/design-system";

import { cn } from "@/lib/utils";

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(fieldVariants({ control: "textarea" }), className)}
      {...props}
    />
  );
}

export { Textarea };
