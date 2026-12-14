"use client";

import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  elevateAdminSessionAction,
  type ElevationActionState,
} from "@/features/admin-elevation/admin-elevation-actions";
import {
  elevationErrorMessage,
  lockReasonMessage,
} from "@/features/admin-elevation/admin-elevation-messages";
import { announceAdminElevationChange } from "@/features/admin-elevation/admin-elevation-sync";

const INITIAL: ElevationActionState = { status: "idle" };

/**
 * Password confirmation shown inside the Command Deck shell when the account is
 * eligible but holds no live elevation. The server decides; this component only
 * renders the state and asks the server to re-read after a successful confirm.
 */
export function AdminElevationGate({
  unavailable,
  lockReason,
}: Readonly<{ unavailable: boolean; lockReason: string | null }>) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(
    elevateAdminSessionAction,
    INITIAL,
  );

  useEffect(() => {
    if (state.status !== "done") return;
    announceAdminElevationChange();
    router.refresh();
  }, [state, router]);

  const reason = lockReasonMessage(lockReason);
  const error = state.status === "error" ? elevationErrorMessage(state.code) : null;

  return (
    <section aria-labelledby="admin-gate-title" className="mx-auto max-w-md space-y-4 py-10">
      <h1 id="admin-gate-title" className="text-xl font-semibold text-foreground">
        Адміністрування
      </h1>
      {unavailable ? (
        <p role="status" className="text-sm text-muted-foreground">
          {elevationErrorMessage("SERVICE_UNAVAILABLE")}
        </p>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            {reason ?? "Підтвердіть пароль, щоб відкрити адміністрування."}
          </p>
          <form action={formAction} className="space-y-3">
            <label htmlFor="admin-current-password" className="block text-sm font-medium">
              Поточний пароль
            </label>
            <Input
              id="admin-current-password"
              name="currentPassword"
              type="password"
              autoComplete="current-password"
              required
              maxLength={256}
              disabled={pending}
            />
            {error ? (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            ) : null}
            <Button type="submit" disabled={pending}>
              {pending ? "Перевірка…" : "Відкрити адміністрування"}
            </Button>
          </form>
        </>
      )}
    </section>
  );
}
