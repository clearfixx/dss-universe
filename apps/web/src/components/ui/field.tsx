import * as React from "react";

import { fieldLayoutSlots, labelVariants } from "@dss/design-system";

import { cn } from "@/lib/utils";

type ControlProps = { id?: string; "aria-describedby"?: string; "aria-invalid"?: React.AriaAttributes["aria-invalid"] };

/**
 * One labelled control with its hint and error. Pass exactly one control as the child; the id, aria-describedby and
 * aria-invalid are wired to it. For a Radix Select pass the SelectTrigger through `render`.
 */
export function Field({ label, hint, error, className, children, render }: {
  label: React.ReactNode;
  hint?: React.ReactNode;
  error?: React.ReactNode;
  className?: string;
  children?: React.ReactElement<ControlProps>;
  render?: (control: ControlProps) => React.ReactNode;
}) {
  const generated = React.useId();
  const id = children?.props.id ?? generated;
  const describedBy = [children?.props["aria-describedby"], hint ? `${id}-hint` : "", error ? `${id}-error` : ""].filter(Boolean).join(" ") || undefined;
  const control: ControlProps = { id, "aria-describedby": describedBy, "aria-invalid": error ? true : children?.props["aria-invalid"] };
  return (
    <div data-slot="field" className={cn(fieldLayoutSlots.root, className)}>
      <label data-slot="label" htmlFor={id} className={labelVariants()}>{label}</label>
      {render ? render(control) : children ? React.cloneElement(children, control) : null}
      {hint ? <p id={`${id}-hint`} data-slot="field-hint" className={fieldLayoutSlots.hint}>{hint}</p> : null}
      {error ? <p id={`${id}-error`} data-slot="field-error" className={fieldLayoutSlots.error}>{error}</p> : null}
    </div>
  );
}
