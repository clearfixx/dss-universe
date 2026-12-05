/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Web Forum
 * 📄 File: apps/web/src/features/forum/forum-profile-roles.tsx
 *
 * 🎯 Purpose:
 * Profile card of a member's forum duties: moderated sections and curated
 * topics (owner 2026-12-03). News and Wiki join later.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import Link from "next/link";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { ForumMemberRolesQuery } from "@/gql/graphql";

export type ForumProfileRolesData = ForumMemberRolesQuery["forumMemberRoles"];

function Duties({
  title,
  items,
}: {
  title: string;
  items: ReadonlyArray<{ id: string; label: string; href: string }>;
}) {
  if (!items.length) return null;
  return (
    <div className="space-y-1">
      <h3 className="text-xs uppercase tracking-wide text-muted-foreground">
        {title}
      </h3>
      <ul className="space-y-1">
        {items.map((item) => (
          <li key={item.id}>
            <Link
              href={item.href}
              className="break-words text-link hover:underline"
            >
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ForumProfileRoles({
  roles,
}: {
  roles: ForumProfileRolesData | undefined;
}) {
  if (!roles || (!roles.sections.length && !roles.topics.length)) return null;
  return (
    <Card className="bg-card">
      <CardHeader>
        <CardTitle>Форум: обов’язки</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        <Duties
          title="Модератор розділів"
          items={roles.sections.map((section) => ({
            id: section.id,
            label: section.category
              ? `Категорія «${section.title}»`
              : section.title,
            href: section.category
              ? `/community?category=${section.id}`
              : `/community/forum/${section.id}`,
          }))}
        />
        <Duties
          title="Куратор тем"
          items={roles.topics.map((topic) => ({
            id: topic.id,
            label: topic.title,
            href: `/community/forum/topics/${topic.id}`,
          }))}
        />
      </CardContent>
    </Card>
  );
}
