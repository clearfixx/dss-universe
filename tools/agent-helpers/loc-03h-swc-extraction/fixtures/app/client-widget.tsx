"use client";
import { useTranslations } from "next-intl";

export function ClientWidget({ count }: { count: number }) {
  const t = useTranslations("forum");
  return <p>{t("reply.count", { count })}</p>;
}
