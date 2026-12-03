"use client";

/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Command Deck
 * 📄 File: apps/web/src/features/command-deck/user-edit-form.tsx
 *
 * 🎯 Purpose:
 * Command Deck › Користувачі › account: profile fields (username, names,
 * bio, location, website, technologies, interests), direct ACTIVE /
 * DEACTIVATED status, roles, and the ban / read-only / lift-ban actions.
 *
 * ⚠️ Important:
 * Saves send only changed fields. Banned and deleted accounts are changed
 * through the ban flow only (lift ban), never through the status select.
 * Email, password and sessions live in UserAccountSecurity.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { TooltipProvider } from "@/components/ui/tooltip";

import { field } from "./community-hub-admin-kit";
import {
  LiftBanAction,
  OnlineDot,
  UserSanctionActions,
  type AccountBanRuleView,
} from "./user-admin-controls";
import {
  setUserRoles,
  updateUserAccount,
  type AdminUserEditInput,
} from "./user-admin-actions";

export type EditableUserView = Readonly<{
  id: string;
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
  bio: string | null;
  location: string | null;
  website: string | null;
  technologies: readonly string[];
  interests: readonly string[];
  status: string;
  isOnline: boolean;
  registeredLabel: string;
  lastVisitLabel: string;
}>;

export type RoleOptionView = Readonly<{ id: string; name: string; label: string }>;

const DIRECT_STATUSES = ["ACTIVE", "DEACTIVATED"] as const;
type DirectStatus = (typeof DIRECT_STATUSES)[number];

export const STATUS_LABELS: Record<string, string> = {
  ACTIVE: "Активний",
  DEACTIVATED: "Деактивований",
  BANNED: "Заблокований",
  DELETED: "Видалений",
};

const TEXT_FIELDS = [
  "username",
  "displayName",
  "bio",
  "location",
  "website",
] as const;
type TextField = (typeof TEXT_FIELDS)[number];

/** "a, b ,c" → ["a", "b", "c"]; empty pieces are dropped. */
export function parseList(raw: string): string[] {
  const items = raw
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  return [...new Set(items)];
}

function listsEqual(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((item, index) => item === b[index]);
}

export function UserEditForm({
  user,
  roles,
  currentRoleIds,
  rules,
  activeBanId,
}: {
  user: EditableUserView;
  roles: readonly RoleOptionView[];
  currentRoleIds: readonly string[];
  rules: readonly AccountBanRuleView[];
  activeBanId: string | null;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  const initialText: Record<TextField, string> = {
    username: user.username,
    displayName: user.displayName ?? "",
    bio: user.bio ?? "",
    location: user.location ?? "",
    website: user.website ?? "",
  };
  const [values, setValues] = useState<Record<TextField, string>>(initialText);
  const [technologies, setTechnologies] = useState(user.technologies.join(", "));
  const [interests, setInterests] = useState(user.interests.join(", "));
  const [status, setStatus] = useState<string>(user.status);
  const [roleIds, setRoleIds] = useState<string[]>([...currentRoleIds]);

  const lockedStatus = user.status === "BANNED" || user.status === "DELETED";
  const roleChanged = useMemo(
    () =>
      roleIds.length !== currentRoleIds.length ||
      roleIds.some((id) => !currentRoleIds.includes(id)),
    [roleIds, currentRoleIds],
  );

  function profileChanges(): AdminUserEditInput {
    const patch: Record<string, string | string[]> = {};
    for (const name of TEXT_FIELDS) {
      const next = values[name].trim();
      const before = initialText[name].trim();
      if (next !== before) patch[name] = next;
    }
    const nextTech = parseList(technologies);
    if (!listsEqual(nextTech, user.technologies)) patch.technologies = nextTech;
    const nextInterests = parseList(interests);
    if (!listsEqual(nextInterests, user.interests)) patch.interests = nextInterests;

    const result = patch as AdminUserEditInput;
    if (!lockedStatus && status !== user.status) {
      return { ...result, status: status as DirectStatus };
    }
    return result;
  }

  function saveProfile() {
    const input = profileChanges();
    if (Object.keys(input).length === 0) return;
    setError(null);
    setSaved(null);
    start(async () => {
      const result = await updateUserAccount(user.id, input);
      if (!result.ok) {
        setError(result.error.message);
        return;
      }
      setSaved("Профіль збережено.");
      router.refresh();
    });
  }

  function saveRoles() {
    setError(null);
    setSaved(null);
    start(async () => {
      const result = await setUserRoles(user.id, roleIds, currentRoleIds);
      if (!result.ok) {
        setError(result.error.message);
        return;
      }
      setSaved("Ролі збережено.");
      router.refresh();
    });
  }

  const profileDirty = Object.keys(profileChanges()).length > 0;

  return (
    <TooltipProvider delayDuration={200}>
      <div className="space-y-6">
        <section className="flex flex-wrap items-center gap-4 rounded-card border border-border bg-card p-4">
          <div className="min-w-0">
            <h1 className="flex items-center gap-2 text-2xl font-bold">
              {user.displayName ?? user.username}
              <OnlineDot online={user.isOnline} />
            </h1>
            <p className="text-sm text-muted-foreground">@{user.username}</p>
          </div>
          <dl className="ml-auto grid grid-cols-2 gap-x-6 gap-y-1 text-sm">
            <dt className="text-muted-foreground">Реєстрація</dt>
            <dd>{user.registeredLabel}</dd>
            <dt className="text-muted-foreground">Останній візит</dt>
            <dd>{user.lastVisitLabel}</dd>
            <dt className="text-muted-foreground">Статус</dt>
            <dd>{STATUS_LABELS[user.status] ?? user.status}</dd>
          </dl>
        </section>

        <section className="space-y-4 rounded-card border border-border bg-card p-4">
          <h2 className="font-semibold">Профіль</h2>
          <div className="grid gap-4 md:grid-cols-2">
            <label className="block space-y-1 text-sm">
              <span>Логін (username)</span>
              <input
                className={field}
                maxLength={32}
                value={values.username}
                onChange={(event) =>
                  setValues({ ...values, username: event.target.value })
                }
              />
            </label>
            <label className="block space-y-1 text-sm">
              <span>Імʼя</span>
              <input
                className={field}
                maxLength={80}
                value={values.displayName}
                onChange={(event) =>
                  setValues({ ...values, displayName: event.target.value })
                }
              />
            </label>
            <label className="block space-y-1 text-sm">
              <span>Локація</span>
              <input
                className={field}
                maxLength={120}
                value={values.location}
                onChange={(event) =>
                  setValues({ ...values, location: event.target.value })
                }
              />
            </label>
            <label className="block space-y-1 text-sm">
              <span>Сайт</span>
              <input
                className={field}
                maxLength={255}
                value={values.website}
                onChange={(event) =>
                  setValues({ ...values, website: event.target.value })
                }
              />
            </label>
            <label className="block space-y-1 text-sm md:col-span-2">
              <span>Про себе</span>
              <textarea
                className={`${field} h-auto min-h-24 py-2`}
                maxLength={500}
                value={values.bio}
                onChange={(event) =>
                  setValues({ ...values, bio: event.target.value })
                }
              />
            </label>
            <label className="block space-y-1 text-sm">
              <span>Технології (через кому)</span>
              <input
                className={field}
                value={technologies}
                onChange={(event) => setTechnologies(event.target.value)}
              />
            </label>
            <label className="block space-y-1 text-sm">
              <span>Інтереси (через кому)</span>
              <input
                className={field}
                value={interests}
                onChange={(event) => setInterests(event.target.value)}
              />
            </label>
            <label className="block space-y-1 text-sm md:col-span-2">
              <span>Статус облікового запису</span>
              <select
                className={field}
                value={status}
                disabled={lockedStatus}
                onChange={(event) => setStatus(event.target.value)}
              >
                {lockedStatus ? (
                  <option value={user.status}>
                    {STATUS_LABELS[user.status] ?? user.status}
                  </option>
                ) : (
                  DIRECT_STATUSES.map((value) => (
                    <option key={value} value={value}>
                      {STATUS_LABELS[value]}
                    </option>
                  ))
                )}
              </select>
              {lockedStatus ? (
                <span className="text-xs text-muted-foreground">
                  Змінюється через зняття бану, а не напряму.
                </span>
              ) : null}
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={pending || !profileDirty}
              onClick={() => {
                setValues(initialText);
                setTechnologies(user.technologies.join(", "));
                setInterests(user.interests.join(", "));
                setStatus(user.status);
              }}
            >
              Скасувати
            </Button>
            <Button type="button" disabled={pending || !profileDirty} onClick={saveProfile}>
              Зберегти
            </Button>
          </div>
        </section>

        <section className="space-y-4 rounded-card border border-border bg-card p-4">
          <h2 className="font-semibold">Ролі та групи</h2>
          <div className="grid gap-2 sm:grid-cols-2">
            {roles.map((role) => (
              <label key={role.id} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={roleIds.includes(role.id)}
                  onChange={(event) =>
                    setRoleIds(
                      event.target.checked
                        ? [...roleIds, role.id]
                        : roleIds.filter((id) => id !== role.id),
                    )
                  }
                />
                <span>{role.label}</span>
              </label>
            ))}
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={pending || !roleChanged}
              onClick={() => setRoleIds([...currentRoleIds])}
            >
              Скасувати
            </Button>
            <Button type="button" disabled={pending || !roleChanged} onClick={saveRoles}>
              Зберегти ролі
            </Button>
          </div>
        </section>

        <section className="space-y-4 rounded-card border border-border bg-card p-4">
          <h2 className="font-semibold">Санкції</h2>
          <div className="flex flex-wrap items-center gap-2">
            {user.status === "BANNED" && activeBanId ? (
              <LiftBanAction banId={activeBanId} />
            ) : (
              <UserSanctionActions
                userId={user.id}
                username={user.username}
                rules={rules}
              />
            )}
          </div>
        </section>

        {error ? (
          <p role="alert" className="text-sm text-rose-300">
            {error}
          </p>
        ) : null}
        {saved ? (
          <p role="status" className="text-sm text-emerald-300">
            {saved}
          </p>
        ) : null}
      </div>
    </TooltipProvider>
  );
}
