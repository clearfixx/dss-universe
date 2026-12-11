import * as React from "react";

import { fieldLayoutSlots, labelVariants } from "@dss/design-system";

import { cn } from "@/lib/utils";
import { Radio } from "./choice-fields";

export type RadioOption = { value: string; label: React.ReactNode; disabled?: boolean };

/** Native radios in a fieldset: arrow keys, form submission and the group name come from the browser. */
export function RadioGroup({ legend, name, options, value, defaultValue, onValueChange, error, disabled, className }: {
  legend: React.ReactNode;
  name: string;
  options: readonly RadioOption[];
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  error?: React.ReactNode;
  disabled?: boolean;
  className?: string;
}) {
  const id = React.useId();
  return (
    <fieldset data-slot="radio-group" disabled={disabled} aria-describedby={error ? `${id}-error` : undefined} className={cn(fieldLayoutSlots.group, className)}>
      <legend className={fieldLayoutSlots.legend}>{legend}</legend>
      {options.map((option) => (
        <label key={option.value} className={cn(labelVariants(), fieldLayoutSlots.option)}>
          <Radio
            name={name}
            value={option.value}
            disabled={option.disabled}
            aria-invalid={error ? true : undefined}
            {...(value === undefined ? { defaultChecked: defaultValue === option.value } : { checked: value === option.value })}
            onChange={() => onValueChange?.(option.value)}
          />
          {option.label}
        </label>
      ))}
      {error ? <p id={`${id}-error`} className={fieldLayoutSlots.error}>{error}</p> : null}
    </fieldset>
  );
}
