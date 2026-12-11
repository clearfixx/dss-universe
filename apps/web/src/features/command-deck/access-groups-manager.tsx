"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

import {
  createAccessGroup,
  grantAccessMembership,
  revokeAccessMembership,
  setAccessGroupGuardian,
} from "./access-groups-actions";
import type {
  AccessGroupView,
  AccessMembershipView,
} from "./access-groups-data";

const PATH = "/command-deck/access-groups";
const GUARDIAN = "KNOWLEDGE_FORGE_GUARDIAN";

export function AccessGroupsManager({
  groups,
  selected,
  memberships,
  after,
  membersAfter,
  now,
}: {
  groups: readonly AccessGroupView[];
  selected: AccessGroupView | null;
  memberships: readonly AccessMembershipView[];
  after?: string;
  membersAfter?: string;
  now: string;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [key, setKey] = useState("");
  const [name, setName] = useState("");
  const [newGuardian, setNewGuardian] = useState(false);
  const [guardian, setGuardian] = useState(
    selected?.capabilities.includes(GUARDIAN) ?? false,
  );
  const [subjectId, setSubjectId] = useState("");
  const [validUntil, setValidUntil] = useState("");
  const [reasons, setReasons] = useState<Record<string, string>>({});

  function run(
    action: () => Promise<{ ok: boolean; error?: string }>,
    success: string,
    onSuccess?: () => void,
  ) {
    setError(null);
    setSaved(null);
    start(async () => {
      const result = await action();
      if (!result.ok) {
        setError(result.error ?? "Дію відхилено.");
        return;
      }
      onSuccess?.();
      setSaved(success);
      router.refresh();
    });
  }

  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSaved(null);
    start(async () => {
      const result = await createAccessGroup({
        key,
        displayName: name,
        guardian: newGuardian,
      });
      if (!result.ok) return setError(result.error);
      setKey("");
      setName("");
      setNewGuardian(false);
      router.push(`${PATH}?group=${encodeURIComponent(result.data.id)}`);
      router.refresh();
    });
  }

  function grant(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    run(
      () =>
        grantAccessMembership({ groupId: selected.id, subjectId, validUntil }),
      "Учасника додано до групи.",
      () => {
        setSubjectId("");
        setValidUntil("");
      },
    );
  }

  const nextGroup = groups.length === 50 ? groups.at(-1)?.id : null;
  const nextMember = memberships.length === 50 ? memberships.at(-1)?.id : null;

  return (
    <div className="space-y-7">
      <header>
        <h1 className="text-2xl font-semibold">Групи доступу</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Guardian дає рецензію та захист статей Research Lab. Він не дає права
          модерації сайту.
        </p>
      </header>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      {saved ? (
        <p role="status" className="text-sm text-success">
          {saved}
        </p>
      ) : null}

      <section className="rounded-card border border-border bg-card p-5">
        <h2 className="font-semibold">Створити групу</h2>
        <form onSubmit={create} className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-sm">
            <span>Ключ</span>
            <Input
              value={key}
              onChange={(event) => setKey(event.target.value)}
              required
              maxLength={64}
              pattern="[a-z][a-z0-9-]*"
            />
          </label>
          <label className="space-y-1 text-sm">
            <span>Назва</span>
            <Input
              value={name}
              onChange={(event) => setName(event.target.value)}
              required
              maxLength={96}
            />
          </label>
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input
              type="checkbox"
              checked={newGuardian}
              onChange={(event) => setNewGuardian(event.target.checked)}
            />
            Надати групі Guardian capability Research Lab
          </label>
          <Button
            type="submit"
            disabled={pending}
            className="sm:col-span-2 sm:justify-self-start"
          >
            Створити
          </Button>
        </form>
      </section>

      <section className="rounded-card border border-border bg-card p-5">
        <h2 className="font-semibold">Групи</h2>
        <ul className="mt-3 space-y-2">
          {groups.map((group) => (
            <li key={group.id}>
              <Link
                href={`${PATH}?${new URLSearchParams({ ...(after ? { after } : {}), group: group.id })}`}
                aria-current={selected?.id === group.id ? "page" : undefined}
                className="block rounded-md border border-border px-3 py-2 text-sm text-link hover:bg-secondary"
              >
                {group.displayName} · {group.key}
                {group.capabilities.includes(GUARDIAN) ? " · Guardian" : ""}
                {!group.enabled ? " · вимкнено" : ""}
              </Link>
            </li>
          ))}
        </ul>
        {after ? (
          <Link
            className="mt-3 mr-4 inline-block text-sm text-link hover:underline"
            href={PATH}
          >
            До початку списку
          </Link>
        ) : null}
        {nextGroup ? (
          <Link
            className="mt-3 inline-block text-sm text-link hover:underline"
            href={`${PATH}?after=${encodeURIComponent(nextGroup)}`}
          >
            Наступні групи
          </Link>
        ) : null}
      </section>

      {selected ? (
        <section className="space-y-5 rounded-card border border-border bg-card p-5">
          <h2 className="font-semibold">{selected.displayName}</h2>
          {selected.kind === "CUSTOM" ? (
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={guardian}
                  onChange={(event) => setGuardian(event.target.checked)}
                />
                Guardian capability
              </label>
              <Button
                type="button"
                variant="outline"
                disabled={
                  pending ||
                  guardian === selected.capabilities.includes(GUARDIAN)
                }
                onClick={() =>
                  run(
                    () => setAccessGroupGuardian(selected.id, guardian),
                    "Capability оновлено.",
                  )
                }
              >
                Зберегти право
              </Button>
            </div>
          ) : null}
          <form onSubmit={grant} className="grid gap-3 sm:grid-cols-3">
            <label className="space-y-1 text-sm sm:col-span-2">
              <span>ID користувача</span>
              <Input
                value={subjectId}
                onChange={(event) => setSubjectId(event.target.value)}
                required
                placeholder="UUID"
              />
            </label>
            <label className="space-y-1 text-sm">
              <span>Діє до (необов’язково)</span>
              <Input
                type="date"
                value={validUntil}
                onChange={(event) => setValidUntil(event.target.value)}
              />
            </label>
            <Button
              type="submit"
              disabled={pending || !selected.enabled}
              className="sm:col-span-3 sm:justify-self-start"
            >
              Додати учасника
            </Button>
          </form>
          <h3 className="font-medium">Членство</h3>
          <ul className="space-y-3">
            {memberships.map((membership) => (
              <li
                key={membership.id}
                className="rounded-md border border-border p-3 text-sm"
              >
                <p className="font-medium">
                  <Link
                    href={`/command-deck/users/${encodeURIComponent(membership.subjectId)}`}
                    className="text-link hover:underline"
                  >
                    {membership.subjectId}
                  </Link>
                </p>
                <p className="text-muted-foreground">
                  {membership.revokedAt
                    ? "Відкликано"
                    : Date.parse(membership.validFrom) > Date.parse(now)
                      ? "Заплановано"
                      : membership.validUntil &&
                          Date.parse(membership.validUntil) <= Date.parse(now)
                        ? "Строк минув"
                        : "Чинне"}
                  {membership.validUntil
                    ? ` · до ${membership.validUntil.slice(0, 10)}`
                    : ""}
                </p>
                {!membership.revokedAt ? (
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Input
                      aria-label={`Причина відкликання ${membership.subjectId}`}
                      value={reasons[membership.id] ?? ""}
                      onChange={(event) =>
                        setReasons((current) => ({
                          ...current,
                          [membership.id]: event.target.value,
                        }))
                      }
                      maxLength={500}
                      placeholder="Причина відкликання"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      disabled={
                        pending || !(reasons[membership.id] ?? "").trim()
                      }
                      onClick={() =>
                        run(
                          () =>
                            revokeAccessMembership(
                              membership.id,
                              reasons[membership.id] ?? "",
                            ),
                          "Членство відкликано.",
                        )
                      }
                    >
                      Відкликати
                    </Button>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
          {nextMember ? (
            <Link
              className="text-sm text-link hover:underline"
              href={`${PATH}?${new URLSearchParams({ group: selected.id, ...(after ? { after } : {}), membersAfter: nextMember })}`}
            >
              Наступні записи
            </Link>
          ) : null}
          {membersAfter ? (
            <Link
              className="text-sm text-link hover:underline"
              href={`${PATH}?group=${encodeURIComponent(selected.id)}`}
            >
              До початку списку
            </Link>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
