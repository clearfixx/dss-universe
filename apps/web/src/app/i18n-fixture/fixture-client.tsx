"use client";

import { useActionState, useState } from "react";

import { useDssTranslations } from "@/i18n/dss-intl-provider";
import { setLocale } from "@/i18n/locale-action";
import type { LocaleChoiceResult } from "@/i18n/locale-choice";

export function CountProbe() {
  const t = useDssTranslations("news");
  const [count, setCount] = useState(3);
  return (
    <section>
      <input
        aria-label="count"
        data-testid="count-input"
        type="number"
        value={count}
        onChange={(event) => setCount(Number(event.target.value))}
      />
      <p data-testid="client-count">{t("count", { count })}</p>
    </section>
  );
}

export function LocaleForm() {
  const [result, action] = useActionState<LocaleChoiceResult | null, FormData>(
    setLocale,
    null,
  );
  return (
    <form action={action}>
      <button type="submit" name="locale" value="en" data-testid="choose-en">
        English
      </button>
      <button type="submit" name="locale" value="uk" data-testid="choose-uk">
        Українська
      </button>
      <button type="submit" name="locale" value="de" data-testid="choose-de">
        Deutsch
      </button>
      <input type="hidden" name="returnTo" value="/i18n-fixture" />
      <p data-testid="locale-result">
        {result === null
          ? ""
          : result.ok
            ? `ok:${result.locale}`
            : `error:${result.reason}`}
      </p>
    </form>
  );
}
