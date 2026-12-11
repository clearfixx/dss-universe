"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

import { rollbackResearchPage } from "./research-actions";

export function ResearchRollback({
  pageId,
  revisionId,
  generation,
}: {
  pageId: string;
  revisionId: string;
  generation: number;
}) {
  const router = useRouter();
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const rollback = () =>
    startTransition(async () => {
      try {
        if (!reason.trim()) throw new Error("Вкажіть причину відкату.");
        if (
          !window.confirm(
            "Повернути цю ревізію? Дія створить новий запис в історії.",
          )
        )
          return;
        const receipt = await rollbackResearchPage({
          pageId,
          revisionId,
          expectedPublicationGeneration: generation,
          reason: reason.trim(),
        });
        if (!receipt) throw new Error("Не вдалося відкотити сторінку.");
        router.refresh();
        setMessage("Створено новий запис історії відкату.");
      } catch (error) {
        setMessage(
          error instanceof Error ? error.message : "Відкат недоступний.",
        );
      }
    });
  return (
    <div className="space-y-2 rounded-xl border border-amber-400/25 p-4">
      <label className="block space-y-1 text-sm">
        Причина відкату
        <Input
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
      </label>
      <Button variant="outline" disabled={pending} onClick={rollback}>
        Повернути цю ревізію
      </Button>
      <p role="status" className="text-sm text-amber-200">
        {message}
      </p>
    </div>
  );
}
