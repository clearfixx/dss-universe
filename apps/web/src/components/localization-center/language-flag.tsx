import { Globe } from "lucide-react";

/**
 * Explicit locale → static SVG flag. Any other locale gets a neutral globe, so
 * no flag is ever guessed from a language code. The language name is always
 * printed next to the flag by the caller.
 */
const FLAG_ASSETS: Readonly<Record<string, string>> = {
  uk: "/localization/flags/uk.svg",
  en: "/localization/flags/en.svg",
  de: "/localization/flags/de.svg",
  fr: "/localization/flags/fr.svg",
  es: "/localization/flags/es.svg",
  pl: "/localization/flags/pl.svg",
  it: "/localization/flags/it.svg",
};

export function flagAssetFor(code: string): string | null {
  return FLAG_ASSETS[code.toLowerCase()] ?? null;
}

export function LanguageFlag({ code }: { code: string }) {
  const asset = flagAssetFor(code);
  const box = "h-4 w-6 shrink-0 overflow-hidden rounded-[2px] ring-1 ring-border";
  if (asset) {
    return (
      <span
        aria-hidden="true"
        className={`${box} bg-cover bg-center`}
        style={{ backgroundImage: `url(${asset})` }}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className={`${box} flex items-center justify-center bg-muted text-muted-foreground`}
    >
      <Globe className="h-3 w-3" />
    </span>
  );
}
