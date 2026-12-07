"use client";

import type { ComponentProps } from "react";
import { ChevronDownIcon } from "lucide-react";
import { Accordion as Primitive } from "radix-ui";

import { accordionSlots } from "@dss/design-system";

import { cn } from "@/lib/utils";

export const Accordion = Primitive.Root;

export function AccordionItem({ className, ...props }: ComponentProps<typeof Primitive.Item>) {
  return <Primitive.Item data-slot="accordion-item" className={cn(accordionSlots.item, className)} {...props} />;
}

export function AccordionTrigger({ className, children, ...props }: ComponentProps<typeof Primitive.Trigger>) {
  return (
    <Primitive.Header>
      <Primitive.Trigger data-slot="accordion-trigger" className={cn(accordionSlots.trigger, className)} {...props}>
        {children}
        <ChevronDownIcon aria-hidden="true" className={accordionSlots.indicator} />
      </Primitive.Trigger>
    </Primitive.Header>
  );
}

export function AccordionContent({ className, ...props }: ComponentProps<typeof Primitive.Content>) {
  return <Primitive.Content data-slot="accordion-content" className={cn(accordionSlots.content, className)} {...props} />;
}
