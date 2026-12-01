"use server";

/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Web Settings
 * 📄 File: apps/web/src/features/settings/birthday-actions.ts
 *
 * 🎯 Purpose:
 * Reads and saves the signed-in member's birthday.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { cookies } from "next/headers";

import {
  UpdateBirthdayDocument,
  ViewerBirthdayDocument,
  type BirthdayInput,
} from "@/gql/graphql";
import { getClient } from "@/lib/apollo/rsc-client";

async function authContext() {
  const token = (await cookies()).get("dss_access_token")?.value;
  return token ? { headers: { authorization: `Bearer ${token}` } } : null;
}

export async function loadBirthday() {
  const context = await authContext();
  if (!context) return null;
  try {
    const { data } = await getClient().query({
      query: ViewerBirthdayDocument,
      context,
      fetchPolicy: "no-cache",
    });
    return data?.viewerBirthday ?? null;
  } catch {
    return null;
  }
}

export async function saveBirthday(
  input: BirthdayInput,
): Promise<{ ok: true; visible: boolean } | { ok: false; error: string }> {
  const context = await authContext();
  if (!context) {
    return { ok: false, error: "Сесія закінчилась. Увійдіть знову." };
  }
  try {
    const { data } = await getClient().mutate({
      mutation: UpdateBirthdayDocument,
      variables: { input },
      context,
    });
    return data
      ? { ok: true, visible: data.updateBirthday.visible }
      : { ok: false, error: "Не вдалося зберегти дату." };
  } catch {
    return { ok: false, error: "Не вдалося зберегти дату." };
  }
}
