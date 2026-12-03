"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

import { decideResearchRevision } from "./research-actions";

export function ResearchReviewActions({
  pageId,
  revisionId,
}: {
  pageId: string;
  revisionId: string;
}) {
  const router = useRouter();
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const decide = (action: "publish" | "changes" | "reject") =>
    startTransition(async () => {
      try {
        if (action !== "publish" && !reason.trim())
          throw new Error("Вкажіть причину рішення.");
        const receipt = await decideResearchRevision(action, {
          pageId,
          revisionId,
          reason: reason.trim() || undefined,
        });
        if (!receipt) throw new Error("Рішення не збережено.");
        router.push("/research/review");
        router.refresh();
      } catch (error) {
        setMessage(error instanceof Error ? error.message : "Дія недоступна.");
      }
    });
  return (
    <section
      aria-label="Рішення рецензента"
      className="space-y-4 rounded-2xl border border-white/10 p-5"
    >
      <h2 className="text-lg font-semibold">Рішення рецензента</h2>
      <label className="block space-y-2 text-sm">
        Причина для запиту змін або відхилення
        <Textarea
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          rows={3}
        />
      </label>
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => decide("publish")} disabled={pending}>
          Опублікувати
        </Button>
        <Button
          onClick={() => decide("changes")}
          disabled={pending}
          variant="outline"
        >
          Попросити зміни
        </Button>
        <Button
          onClick={() => decide("reject")}
          disabled={pending}
          variant="outline"
        >
          Відхилити
        </Button>
      </div>
      <p role="status" className="text-sm text-rose-300">
        {message}
      </p>
    </section>
  );
}
