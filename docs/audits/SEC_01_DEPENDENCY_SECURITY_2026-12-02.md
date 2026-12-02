# SEC-01 — Dependency security remediation

> Status: READY FOR REVIEW — hardening on top of pull request 333. Merge only
> after Full CI and owner approval.
>
> Branch: `feature/dependency-security-remediation`, reconciled with `main` b69f33aa.

## Scope and constraints

Dependency security only. After reconciliation with pull request 333 this
package changes no dependency, override, version or lockfile: it adds the
regression tests, digest pins and documentation for the node-gyp patch. No
change to application code, Prisma schema or migrations, API contracts, design
system, CI workflows, Required Merge Gate, GitHub ruleset, security policy or
severity thresholds. No advisory is ignored.

## Baseline (pnpm audit, 2026-12-02, main 1cfd1175)

Totals: critical 0, high 19, moderate 15, low 1. Counts are advisory entries.
The 19 high entries are two distinct packages:

| Package | Installed | Advisory | Fixed in | Path |
| --- | --- | --- | --- | --- |
| ws | 8.21.3, 8.22.0 | GHSA-37g9-w4hg-h9qr | 8.23.0 | `@nestjs/graphql` (also `@nestjs/apollo`), `graphql-ws`; `@apollo/client` in web |
| ws | 7.5.13 | GHSA-37g9-w4hg-h9qr | 7.5.14 | `subscriptions-transport-ws` under `@nestjs/graphql` and `@apollo/client` |
| tar | 7.5.22 | 17 advisories (list below) | 8.0.0; GHSA-7c32-79xj-j3jp 8.0.2; GHSA-ph3c-p786-j4rp 7.5.24 | `@dss/storage` (devDependency) > `node-gyp@13.1.0` > `tar` |

`tar` advisories: GHSA-25mm-r35j-6hgm, GHSA-mhqm-9wj8-w7r4, GHSA-jmj2-9c5q-vw73,
GHSA-hqgx-p3r3-2cfg, GHSA-gvrf-jx37-rjv5, GHSA-6wwr-g865-f46r,
GHSA-4pf9-5fpx-xmr6, GHSA-3wwj-8j6r-q339, GHSA-98v3-7xjr-fg83,
GHSA-wpwg-r92p-fjjh, GHSA-rgjp-p5j7-w36x, GHSA-qv2w-fc3h-pm27,
GHSA-mpg7-vg3p-wc3m, GHSA-ffhw-4r4q-5cwv, GHSA-7c32-79xj-j3jp,
GHSA-72fp-85cc-g945, GHSA-ph3c-p786-j4rp. Patched ranges were read from the
GitHub advisory database and the registry, not copied from the task text.

Classification: `ws` is a runtime dependency of the API (GraphQL subscriptions
transport) and of the web client. `tar` is build-time only: node-gyp uses it to
unpack Node headers while `@dss/storage` builds its native probe. It is not part
of the production runtime image.

## Remediation

While this package was being prepared, pull request 333 reached `main` with
the same fix. The package was reconciled onto it instead of replacing it.

1. `ws@>=7.0.0 <7.5.14 -> 7.5.14` and `ws@>=8.0.0 <8.23.1 -> 8.23.1`
   (selective overrides, patch/minor only) — pull request 333.
2. `tar@>=7.0.0 <8.0.5 -> 8.0.5` — pull request 333. No upstream path exists:
   node-gyp 13.1.0 is the latest release and requires `tar@^7.5.7`. The
   override needed a `minimumReleaseAgeExclude` entry for `tar@8.0.5`; this
   package leaves it in place and documents its removal.
3. `patches/node-gyp@13.1.0.patch` — pull request 333: tar 8 no longer accepts
   a piped stream in `extract()`, which broke header installation. The checksummed
   stream is passed as tar 8's `input`.
4. Added by this package (no dependency, version or policy change): digest pins
   for the patch and the installed file, six regression tests that run the real
   installer against a local server, the removal condition and the temporary
   technical-debt record in `patches/README.md`.

An independent minimal patch written first for this package (a single changed
call site, 6 lines) was dropped in favour of the one already on `main`, because
its native builds on Ubuntu, Windows and macOS had already passed there. The
same six tests passed against both patches.

Upstream: nodejs/node-gyp issue 3395 (tar 8.0.2) has no implementation yet; pull
request 3353 (switch to `modern-tar`) is open.

## Result

`pnpm audit`: critical 0, high 0, moderate 14, low 1 (was 0/19/15/1). The
moderate `tar` advisory also disappears. `pnpm security:check` passes with no
new exception: the existing braces and picomatch exceptions are unchanged and
no `tar` or `ws` exception exists.

## Residual risk

- 14 moderate and 1 low advisories remain, none blocking. They are in
  `hono`, `@hono/node-server` and `ip-address` (via `shadcn` tooling),
  `@vitest/mocker` (test tooling), `glob` and `minimatch` (Nest CLI and Jest;
  fixes need glob 14 and minimatch 11 majors) and `terser` (build). They were
  deliberately not forced: major overrides need their own compatibility review.
  Suggested follow-up package: patch-level updates for the shadcn/vitest group.
- The node-gyp patch is temporary technical debt with an explicit removal
  condition. It pins node-gyp 13.1.0 exactly; a newer node-gyp must be
  reassessed.
- The patch test needs loopback networking and Node 24.

## Validation

Local (Windows 11, Node 24.22.3, pnpm 11.9.0), all passing:

| Check | Result |
| --- | --- |
| `pnpm install --frozen-lockfile` | ok, lockfile reproducible |
| `pnpm architecture:check` | 0 findings, 142 tests |
| `pnpm lint`, `pnpm typecheck`, `pnpm build` | ok (6, 6 and 9 tasks) |
| `pnpm test:security-policy` | 33 of 33 |
| `pnpm security:check` | ok, no new exception; high 0 |
| `pnpm test:dependency-patches` | 27 of 27 (6 new node-gyp tests) |
| `pnpm test:full-policy`, `test:quality-policy`, `test:api-build-entry`, `helpers:verify` | ok |
| API unit | 1751 passed, 106 skipped |
| API end-to-end | 118 suites, 1140 tests passed |
| Web / editor / worker / storage unit | 306 / 68 / 63 (2 skipped) / 56 passed |
| Clean-cache header install through patched node-gyp and tar 8 | ok (Windows) |

Not run locally: `pnpm test:full --coverage` as one command (its parts were run
separately), Playwright, native storage build (no Python on this machine) and
Upload Center regression beyond the API suites. These, native storage on Ubuntu,
Windows and macOS, and Required Merge Gate are verified by GitHub Actions on the
pull request.
