import { getTranslations } from "next-intl/server";

export default async function ServerPage() {
  const t = await getTranslations("news");
  return <h1>{t("headline.title")}</h1>;
}
