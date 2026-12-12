import { useTranslations } from "next-intl";

export function Badge({ status }: { status: string }) {
  const t = useTranslations("status");
  return <span>{t(`labels.${status}`)}</span>;
}
