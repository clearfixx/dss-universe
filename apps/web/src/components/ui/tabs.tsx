"use client";

import type { ComponentProps } from "react";
import { Tabs as Primitive } from "radix-ui";

import { cn } from "@/lib/utils";

export const Tabs = Primitive.Root;

export function TabsList({ className, ...props }: ComponentProps<typeof Primitive.List>) {
  return <Primitive.List data-slot="tabs-list" className={cn("flex w-fit max-w-full flex-wrap gap-1 rounded-menu bg-field p-1", className)} {...props} />;
}

export function TabsTrigger({ className, ...props }: ComponentProps<typeof Primitive.Trigger>) {
  return <Primitive.Trigger data-slot="tabs-trigger" className={cn("rounded-md px-3 py-2 text-sm font-medium text-muted-foreground hover:text-foreground data-[state=active]:bg-menu-active data-[state=active]:text-menu-active-foreground focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50", className)} {...props} />;
}

export function TabsContent({ className, ...props }: ComponentProps<typeof Primitive.Content>) {
  return <Primitive.Content data-slot="tabs-content" className={cn("mt-3 focus-visible:outline-2 focus-visible:outline-ring", className)} {...props} />;
}
