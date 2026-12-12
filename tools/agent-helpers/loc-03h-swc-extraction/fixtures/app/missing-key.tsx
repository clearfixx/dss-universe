import { useTranslations } from "next-intl";

export function Empty() {
  const t = useTranslations("common");
  const key = "ok";
  return <span>{t()}{t(key)}</span>;
}
