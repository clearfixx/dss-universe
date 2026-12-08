"use client";

/** Supporting fixtures below the Hero so the transition into the page can be judged. Not a forum redesign. */
import { MessageSquare } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

import { communityStats, type HubCategory, type HubDiscussion } from "./fixtures";

export function CategoryList({ categories }: { categories: readonly HubCategory[] }) {
  return (
    <Card>
      <CardHeader><CardTitle>Розділи</CardTitle><CardDescription>Оберіть тему обговорення</CardDescription></CardHeader>
      <CardContent>
        <ul className="divide-y divide-transparent space-y-1">
          {categories.map((category) => (
            <li key={category.id} className="flex items-start justify-between gap-4 rounded-lg p-3 hover:bg-muted">
              <div className="min-w-0">
                <p className="font-medium wrap-anywhere">{category.name}</p>
                <p className="text-sm text-muted-foreground wrap-anywhere">{category.description}</p>
              </div>
              <p className="shrink-0 text-sm text-muted-foreground tabular-nums">{category.topics.toLocaleString("uk-UA")} тем</p>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

export function RecentDiscussions({ discussions }: { discussions: readonly HubDiscussion[] }) {
  return (
    <Card>
      <CardHeader><CardTitle>Актуальні обговорення</CardTitle></CardHeader>
      <CardContent>
        <ul className="space-y-1">
          {discussions.map((item) => (
            <li key={item.id} className="flex flex-col gap-2 rounded-lg p-3 hover:bg-muted sm:flex-row sm:items-center sm:justify-between" data-testid="hub-discussion">
              <div className="min-w-0 space-y-1">
                <p className="font-medium wrap-anywhere">{item.title}</p>
                <p className="text-sm text-muted-foreground wrap-anywhere">{item.author} · {item.when}</p>
              </div>
              <div className="flex shrink-0 items-center gap-3">
                <Badge variant="secondary" className="max-w-40 justify-start"><span className="truncate">{item.category}</span></Badge>
                <span className="flex items-center gap-1 text-sm text-muted-foreground tabular-nums"><MessageSquare aria-hidden className="size-4" />{item.replies}</span>
              </div>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

export function CommunityInfo() {
  return (
    <Card className="h-fit">
      <CardHeader><CardTitle>Про спільноту</CardTitle><CardDescription>Build. Inspire. Grow.</CardDescription></CardHeader>
      <CardContent>
        <dl className="grid grid-cols-3 gap-2 text-center lg:grid-cols-1 lg:text-left">
          {communityStats.map((stat) => (
            <div key={stat.label} className="flex flex-col gap-0.5 lg:flex-row lg:items-baseline lg:justify-between">
              <dt className="text-xs text-muted-foreground">{stat.label}</dt>
              <dd className="font-medium tabular-nums">{stat.value}</dd>
            </div>
          ))}
        </dl>
      </CardContent>
    </Card>
  );
}
