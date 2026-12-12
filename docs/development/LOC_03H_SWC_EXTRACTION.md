# LOC-03H: SWC key extraction experiment

Status: experiment complete. Automatic extraction is **not** integrated (no
evidence yet that it is needed; architecture decision for LOC-06 belongs to the owner).

Script: `tools/agent-helpers/loc-03h-swc-extraction/extract.cjs`
Fixtures: `tools/agent-helpers/loc-03h-swc-extraction/fixtures/app/`

## Setup

- Stack: Next.js 16, next-intl 4.16.4, pnpm 11, `allowBuilds` has `@swc/core: false`.
- `@swc/core` 1.16.30 is present in the pnpm store as a transitive dependency. It is not a
  direct dependency of `apps/web`.
- The install script is not run. The Windows native binary (`@swc/core-win32-x64-msvc`)
  is present and loads.

## Install script finding

`@swc/core` loads and transforms TSX without its install script
(`transformSync` returned the expected output). The script `postinstall.js` is therefore
not needed for the binary to work on this platform. It was not tested on Linux or macOS
in this experiment.

## Results

Fixtures: a Server Component, a Client Component (`"use client"`), a dynamic key
(template literal) and a missing key (no argument, non-literal identifier).

| Fixture | Runtime | Static keys found | Dynamic | Missing |
|---|---|---|---|---|
| `server-page.tsx` (`getTranslations("news")`) | server | `news.headline.title` | 0 | 0 |
| `client-widget.tsx` (`"use client"`, `useTranslations("forum")`) | client | `forum.reply.count` | 0 | 0 |
| `dynamic-key.tsx` (template key) | server | 0 | 1 | 0 |
| `missing-key.tsx` (no key, identifier key) | server | 0 | 0 | 2 |

- Namespace usage is resolved for both Server and Client Components.
- Dynamic and missing keys are reported and not guessed.
- Two runs produced byte-identical output (reproducible).

## Limits

- The experiment resolves only `const t = useTranslations("ns")` and
  `await getTranslations("ns")` bound to a variable. Calls through other helpers, re-exported
  translators or `t` passed as a prop are not seen.
- Dynamic keys cannot be extracted; they must be declared manually.
- Only `.tsx` fixtures were run; `.ts` files and `next-intl` `useExtracted` were not tested.

## Conclusion for LOC-06

- Standard static extraction works on this stack without `@swc/core`'s install script.
- The current manual bundled catalog is sufficient for the present set of keys.
- Recommended for LOC-06: keep the manual catalog as source of truth; run the extractor
  as a report (missing, dynamic, unused keys) in CI, not as a generator, until the limits
  above are closed.
