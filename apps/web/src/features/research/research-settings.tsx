"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type {
  ResearchAudienceQuery,
  ResearchInteractionSettingsQuery,
  ResearchPageAudience,
} from "@/gql/graphql";

import {
  setResearchAudience,
  setResearchInteraction,
} from "./research-actions";

export function ResearchSettings({
  pageId,
  initial,
  interactionSettings,
}: {
  pageId: string;
  initial: ResearchAudienceQuery;
  interactionSettings:
    | ResearchInteractionSettingsQuery["researchInteractionSettings"]
    | null;
}) {
  const router = useRouter();
  const [visibility, setVisibility] = useState<ResearchPageAudience>(
    initial.researchPageAudience.visibility,
  );
  const [groupKeys, setGroupKeys] = useState(
    initial.researchPageAudience.groupKeys.join(", "),
  );
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const saveAudience = () =>
    startTransition(async () => {
      try {
        const groups =
          visibility === "GROUPS"
            ? groupKeys
                .split(",")
                .map((key) => key.trim())
                .filter(Boolean)
            : [];
        if (visibility === "GROUPS" && groups.length === 0)
          throw new Error("Вкажіть хоча б одну групу.");
        await setResearchAudience(pageId, visibility, groups);
        setMessage("Доступ оновлено.");
        router.refresh();
      } catch (error) {
        setMessage(
          error instanceof Error ? error.message : "Доступ не змінено.",
        );
      }
    });
  const toggle = (setting: "COMMENTS" | "RATING", enabled: boolean) =>
    startTransition(async () => {
      try {
        await setResearchInteraction(pageId, setting, enabled);
        setMessage("Параметри взаємодій оновлено.");
        router.refresh();
      } catch (error) {
        setMessage(
          error instanceof Error ? error.message : "Параметри не змінено.",
        );
      }
    });
  return (
    <section
      aria-label="Доступ і взаємодії"
      className="space-y-5 rounded-2xl border border-white/10 p-5"
    >
      <h2 className="text-lg font-semibold">Доступ і взаємодії</h2>
      <div className="flex flex-wrap items-end gap-3">
        <label className="space-y-2 text-sm">
          Аудиторія
          <select
            className="block h-10 rounded-md border border-white/20 bg-slate-950 px-3"
            value={visibility}
            onChange={(event) =>
              setVisibility(event.target.value as ResearchPageAudience)
            }
          >
            <option value="PUBLIC">Усі</option>
            <option value="MEMBERS">Учасники</option>
            <option value="GROUPS">Групи</option>
          </select>
        </label>
        {visibility === "GROUPS" ? (
          <label className="space-y-2 text-sm">
            Ключі груп через кому
            <Input
              value={groupKeys}
              onChange={(event) => setGroupKeys(event.target.value)}
            />
          </label>
        ) : null}
        <Button disabled={pending} onClick={saveAudience}>
          Зберегти доступ
        </Button>
      </div>
      {interactionSettings ? (
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            disabled={pending}
            onClick={() =>
              toggle("COMMENTS", !interactionSettings.allowComments)
            }
          >
            Коментарі:{" "}
            {interactionSettings.allowComments ? "увімкнені" : "вимкнені"}
          </Button>
          <Button
            variant="outline"
            disabled={pending}
            onClick={() => toggle("RATING", !interactionSettings.allowRating)}
          >
            Оцінки: {interactionSettings.allowRating ? "увімкнені" : "вимкнені"}
          </Button>
        </div>
      ) : null}
      {message ? (
        <p role="status" className="text-sm text-amber-200">
          {message}
        </p>
      ) : null}
    </section>
  );
}
