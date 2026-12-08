"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@dss/design-system";

import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState, EmptyStateDescription, EmptyStateTitle } from "@/components/ui/feedback";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/choice-fields";
import { PROTOTYPE_MODULES, PROTOTYPE_STATUSES, type PrototypeMetadata, type PrototypeModule, type PrototypeStatus } from "@/features/design-prototypes/types";
import { cn } from "@/lib/utils";

const STATUS_BADGE = { draft: "outline", review: "warning", approved: "success", archived: "secondary" } as const;
const label = (value: string) => value.replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase());

export function filterPrototypes(items: readonly PrototypeMetadata[], query: string, module: PrototypeModule | "all", status: PrototypeStatus | "all") {
  const needle = query.trim().toLowerCase();
  return items.filter(
    (item) =>
      (module === "all" || item.module === module) &&
      (status === "all" || item.status === status) &&
      (!needle || item.title.toLowerCase().includes(needle)),
  );
}

export function PrototypeCatalog({ prototypes }: { prototypes: readonly PrototypeMetadata[] }) {
  const [query, setQuery] = useState("");
  const [module, setModule] = useState<PrototypeModule | "all">("all");
  const [status, setStatus] = useState<PrototypeStatus | "all">("all");
  const visible = useMemo(() => filterPrototypes(prototypes, query, module, status), [prototypes, query, module, status]);

  return (
    <section aria-labelledby="prototype-catalog-title" className="space-y-4">
      <div>
        <h1 id="prototype-catalog-title" className="text-xl font-semibold">Screen prototypes</h1>
        <p className="text-sm text-muted-foreground">Interactive prototypes built from the shared components. Status is metadata kept in the repository.</p>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input aria-label="Search prototypes by name" placeholder="Search by name" value={query} onChange={(event) => setQuery(event.target.value)} className="sm:max-w-xs" />
        <NativeSelect aria-label="Filter by module" value={module} onChange={(event) => setModule(event.target.value as PrototypeModule | "all")} className="sm:w-48">
          <option value="all">All modules</option>
          {PROTOTYPE_MODULES.map((value) => <option key={value} value={value}>{label(value)}</option>)}
        </NativeSelect>
        <NativeSelect aria-label="Filter by status" value={status} onChange={(event) => setStatus(event.target.value as PrototypeStatus | "all")} className="sm:w-40">
          <option value="all">All statuses</option>
          {PROTOTYPE_STATUSES.map((value) => <option key={value} value={value}>{label(value)}</option>)}
        </NativeSelect>
      </div>
      {visible.length === 0 ? (
        <EmptyState>
          <EmptyStateTitle>No prototypes found</EmptyStateTitle>
          <EmptyStateDescription>Change the search or the filters.</EmptyStateDescription>
        </EmptyState>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {visible.map((item) => (
            <li key={item.id}>
              <Card className="h-full">
                <CardHeader>
                  <div className="flex items-start justify-between gap-2">
                    <CardTitle>{item.title}</CardTitle>
                    <Badge variant={STATUS_BADGE[item.status]}>{label(item.status)}</Badge>
                  </div>
                  <CardDescription>{item.description}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-1 text-sm text-muted-foreground">
                  <p>Module: {label(item.module)} · Version {item.version}</p>
                  <p>Scenarios: {item.scenarios.map((scenario) => scenario.label).join(", ")}</p>
                </CardContent>
                <CardFooter>
                  <Link href={`/command-deck/design/prototypes/${item.id}`} className={cn(buttonVariants({ variant: "outline" }))} aria-label={`Open ${item.title}`}>Open preview</Link>
                </CardFooter>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
