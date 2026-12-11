import type * as React from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";

import { breadcrumbSlots } from "@dss/design-system";

import { cn } from "@/lib/utils";

export type Crumb = { label: React.ReactNode; href?: string };

/** The last crumb is the current page. The application shell keeps its own breadcrumbs until DF-03. */
export function Breadcrumbs({ items, label = "Breadcrumb", className }: { items: readonly Crumb[]; label?: string; className?: string }) {
  return (
    <nav aria-label={label} data-slot="breadcrumbs" className={cn(className)}>
      <ol className={breadcrumbSlots.list}>
        {items.map((item, index) => {
          const last = index === items.length - 1;
          return (
            <li key={index} className={breadcrumbSlots.item}>
              {last ? <span aria-current="page" className={breadcrumbSlots.page}>{item.label}</span>
                : item.href ? <Link href={item.href} className={breadcrumbSlots.link}>{item.label}</Link>
                : <span className="truncate">{item.label}</span>}
              {last ? null : <ChevronRight aria-hidden="true" className={breadcrumbSlots.separator} />}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
