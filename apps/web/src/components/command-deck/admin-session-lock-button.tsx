"use client";

import { Lock } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { lockAdminSessionAction } from "@/features/admin-elevation/admin-elevation-actions";
import { announceAdminElevationChange } from "@/features/admin-elevation/admin-elevation-sync";

/** Manual lock from the admin shell. Leaves the main session signed in. */
export function AdminSessionLockButton() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);

  return (
    <button
      type="button"
      aria-label="Заблокувати адміністрування"
      title={failed ? "Не вдалося заблокувати. Спробуйте ще раз." : "Заблокувати адміністрування"}
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const result = await lockAdminSessionAction();
          setFailed(result.status === "error");
          announceAdminElevationChange();
          router.refresh();
        })
      }
      className="flex size-9 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground disabled:opacity-50"
    >
      <Lock className="size-4" aria-hidden="true" />
    </button>
  );
}
