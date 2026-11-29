"use client";

import type { ComponentProps } from "react";
import { ChevronDownIcon } from "lucide-react";
import { Accordion as Primitive } from "radix-ui";

import { cn } from "@/lib/utils";

export const Accordion = Primitive.Root;

export function AccordionItem({ className, ...props }: ComponentProps<typeof Primitive.Item>) {
  return <Primitive.Item data-slot="accordion-item" className={cn("border-b border-border last:border-b-0", className)} {...props} />;
}

export function AccordionTrigger({ className, children, ...props }: ComponentProps<typeof Primitive.Trigger>) {
  return (
    <Primitive.Header>
      <Primitive.Trigger data-slot="accordion-trigger" className={cn("flex w-full items-center justify-between gap-3 rounded-md py-3 text-left text-sm font-medium hover:text-link focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50 [&[data-state=open]>svg]:rotate-180", className)} {...props}>
        {children}
        <ChevronDownIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground transition-transform" />
      </Primitive.Trigger>
    </Primitive.Header>
  );
}

export function AccordionContent({ className, ...props }: ComponentProps<typeof Primitive.Content>) {
  return <Primitive.Content data-slot="accordion-content" className={cn("pb-3 text-sm text-muted-foreground", className)} {...props} />;
}
