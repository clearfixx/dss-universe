# DSS Universe — LOC-03: Localization Runtime Integration (specification)

Status: specification of record for LOC-03. Saved from the owner's package
after LOC-02 review. Work on this package has not started beyond what is noted
in the traceability matrix.

## 0. Completion of LOC-02

The owner approved the results of the independent review of PR #379 and
decisions REG-01 to REG-08. Reviewed HEAD: `938969056ca78e623605ff343e5cd5d5824965c4`.
Full CI and Required Merge Gate were confirmed independently by ChatGPT.

Before LOC-03 starts:

1. Record the approved decisions in the documentation.
2. Add the residual LOC-02 requirements and their transfer to the traceability matrix.
3. If HEAD has changed, check Full CI and Required Merge Gate again.
4. Squash-merge PR #379 into `main`.
5. Synchronize the local copy with `origin/main`.
6. Check the LOC-02 integration on `main`.
7. Update AGENT-CHAT.md.
8. Create branch `feat/localization-runtime-integration` from the current `main`.

Permission to merge PR #379 is granted. It does not extend to any later PR.

### 1. Approved decisions

- REG-01: physical deletion of languages stays blocked.
- REG-02: no FK from News or Research to the localization registry. Localization Interface and Content Language have different responsibilities.
- REG-03: Admin Session Boundary is a separate system-wide package.
- REG-04: the real locale-aware formatting experiment moves to the start of LOC-03.
- REG-05: SWC extraction must be verified in LOC-03 before other languages are activated.
- REG-06: optimistic concurrency is required before productive administrative editing.
- REG-07: the current owner-only permissions matrix is accepted.
- REG-08: regional fallback through the base language is researched in LOC-03. The final policy needs owner approval.

Deferred requirements must not be marked as implemented.

### 2. Sources to read first

- `docs/development/LOCALIZATION_COMMAND_DECK_SPEC.md`
- `docs/development/LOCALIZATION_WEB_CATALOG_FOUNDATION.md`
- `docs/development/LOCALIZATION_REGISTRY_API.md`
- `docs/development/LOCALIZATION_LOC02_TRACEABILITY.md`
- `docs/development/LOC_02J_FALLBACK_EXPERIMENT.md`
- `docs/development/COMMAND_DECK_OWNER_DECISIONS.md`

Coordination chat: `AGENT-CHAT.md` on branch `coordination/codex-claude`.

### 3. LOC-03A — Locale-aware formatting experiment

The LOC-02J experiment checked ICU string selection and validation. It did not
test real formatting. This is confirmed by the independent review and is the
first task of LOC-03.

Expected behaviour:

- Active interface locale: `en`.
- A valid English translation is formatted by the `en` rules.
- The Ukrainian fallback is formatted by the `uk` rules.
- A missing translation does not change the active interface locale.
- The HTML `lang` attribute stays the active locale.

Use real next-intl translators, not only the ICU parser or string selection.

Check:

- Ukrainian plural: 0, 1, 2, 3, 5, 11, 21, 22, 25.
- English plural.
- Selectordinal.
- Nested plural and select.
- Number formatting.
- Date and time formatting.
- Named arguments.
- Server Components.
- Client Components.
- SSR.
- Hydration.

Use a correct Ukrainian test ICU catalog with the categories one, few, many and other.

Investigate the minimal extension of the catalog contract that stores the actual locale of each message.
Do not write a custom ICU engine. Compare the possible implementations and choose the simplest one that gives correct runtime behaviour.

### 4. LOC-03B — Fallback policy

Investigate two variants.

Variant A: requested locale → Ukrainian. Example: `en-US → uk`.

Variant B: requested locale → active base language → Ukrainian. Example: `en-US → en → uk`.
The intermediate language is used only if it is active and its catalog is available.

For both variants:

- deterministic;
- ICU check;
- reject stale translations;
- reject invalid translations;
- no cycles;
- message formatted in its actual language.

A published valid Ukrainian value takes priority over the bundled Ukrainian source (LOC-08).

Until the owner approves regional fallback, it is not activated as production policy.
For further integration use the approved direct fallback to `uk`.
Document the comparison.

### 5. LOC-03C — Localization API integration

Replace the stub in `apps/web/src/i18n/catalog-source.ts` with real integration
with the Localization Registry API. Use existing GraphQL conventions and the current API client.

Public contracts:

- `localizationActiveLocales`
- `localizationCatalog(locale)`
- catalog version

Do not create a parallel REST API without architectural need.

The web app must receive:

- active locales;
- canonical locale code;
- published values;
- catalog version;
- information needed to determine the actual locale of each message.

Do not send to the client:

- translation history;
- administrative metadata;
- internal fingerprints;
- permissions;
- values of disabled languages.

Keep defence in depth: the web app re-validates received data against the shared localization contract.

### 6. LOC-03D — Availability and error handling

The Localization API must not become a critical dependency that takes the whole site down.

Check the scenarios:

- API unavailable;
- timeout;
- GraphQL error;
- malformed response;
- empty catalog;
- unknown locale;
- disabled locale;
- partly invalid messages;
- missing cache.

Priorities:

1. Current valid catalog.
2. Allowed cached catalog per the freshness policy.
3. Ukrainian bundled fallback.

Do not use the cached catalog of a disabled language after its deactivation is confirmed.
Do not let stale or malformed messages break a page.
Do not log full translation texts.
Use the current logging system and infrastructure error handling.

### 7. LOC-03E — Catalog cache and invalidation

Implement centralized caching according to the DSS Universe architecture.
Analyse existing Next.js server-side caching and API caching mechanisms.
Do not introduce Redis or a new caching layer just for this module if existing mechanisms are sufficient.

Requirements:

- cache per locale;
- consistency of catalog version and messages;
- bounded TTL;
- controlled invalidation;
- bounded use of stale cache when the API is temporarily unavailable;
- protection against cache stampede;
- no leakage between locales;
- public catalog does not depend on the user session;
- correct behaviour with parallel requests.

A change to a valid translation must become available without rebuilding or redeploying the web app.
Do not promise instant invalidation if only a TTL is implemented.
Document the real propagation time, cache keys and invalidation policy.
Check behaviour with several web instances.

### 8. LOC-03F — Locale-aware runtime integration

After a successful LOC-03A, integrate the recommended implementation into the production runtime.
Keep next-intl as the main localization mechanism.

Check:

- root layout;
- request configuration;
- Server Components;
- Client Components;
- `NextIntlClientProvider`;
- SSR and hydration consistency;
- navigation;
- cookie-based locale selection.

Do not change the URL architecture of DSS Universe.
Do not add locale prefixes to routes.
The cookie `dss_locale` remains the locale selection mechanism.
Dynamic SSR and UTC remain approved decisions.

Define and document the difference between:

- active interface locale;
- resolved message locale;
- number and date formatting locale;
- user time zone.

Do not implement personal time zones in this package.

### 9. LOC-03G — Locale selection contract

Implement a server-side mechanism for changing the interface locale.

Requirements:

- canonicalize the language code;
- check that the language is active;
- set the locale cookie safely;
- reject arbitrary and invalid values;
- update SSR correctly after a change;
- keep the current route;
- no redirect loops;
- no hydration mismatch;
- no flicker between old and new locale.

Check for guest and authenticated users.
If the user's chosen language is deactivated, the application falls back to Ukrainian.
Do not add a global Language Switcher to the production Navbar without an approved UI.
For integration tests, an isolated test component or fixture may be used.
Prepare the contract that the future Language Switcher will use.

### 10. LOC-03H — SWC extraction verification

Close the open LOC-10 requirement with a real technical experiment.
Check that automatic key extraction works in the current stack:

- Next.js 16;
- next-intl;
- pnpm;
- current `allowBuilds` policy;
- prohibition of the install script for `@swc/core`.

Do not change the production security policy without owner approval.

Check:

- static keys;
- namespace usage;
- Server Components;
- Client Components;
- dynamic keys;
- incorrect or missing keys;
- reproducibility of the result.

Prepare a conclusion:

- whether standard extraction works;
- whether `@swc/core` needs its install script;
- the existing limitations;
- whether the current manual bundled catalog is sufficient;
- the mechanism recommended for LOC-06.

Do not integrate automatic extraction without evidence that it works and without owner approval of the architecture decision.

### 11. Activation gate

In LOC-03 do not activate other languages in production.
Do not add demo languages to the production seed.
Server-side blocking of non-Ukrainian languages stays in force until independent acceptance of LOC-09 and LOC-10.
For full multi-language runtime testing use a separate test database, fixtures or a controlled test DI override.
Do not create a production environment flag to bypass the block.

Prepare a separate list of criteria after which languages can safely be allowed.

### 12. Performance

Compare main and LOC-03 under identical conditions.
Measure:

- cold catalog load;
- warm catalog load;
- number of API requests;
- size of serialized messages;
- impact on SSR;
- number of repeated requests during navigation;
- behaviour under concurrent requests;
- behaviour when the API is unavailable.

Do not add numeric performance claims without measurements.
Investigate later loading of catalogs per namespace, but do not complicate the current implementation prematurely.
Do not create significant regressions in the rendering architecture.

### 13. Scope

Allowed within LOC-03:

- localization runtime;
- `apps/web/src/i18n/`;
- shared localization package;
- minimal changes to the Localization API for the runtime contract;
- cache integration;
- locale cookie contract;
- isolated experiments;
- tests and documentation.

Not implemented in LOC-03:

- Command Deck Localization UI;
- bulk editing;
- CSV import and export;
- AI translation;
- translation of authored content;
- mass migration of interface texts;
- personal time zones;
- Admin Session Boundary;
- physical deletion of languages;
- FK to content modules;
- redesign of Navbar, Sidebar or App Shell;
- changes to the Design System and Design Studio.

Do not interfere with other agents' parallel tasks.

### 14. Testing and acceptance

Add unit, integration and browser E2E tests.

Verify in particular:

- correct locale-aware formatting;
- plural and selectordinal;
- SSR and hydration;
- server and client consistency;
- published Ukrainian override;
- invalid translation fallback;
- stale translation fallback;
- API unavailability;
- timeout recovery;
- cache isolation;
- catalog version consistency;
- cache invalidation;
- concurrent requests;
- locale cookie validation;
- disabled language handling;
- production activation gate;
- guest and authenticated user;
- regressions in News, Authentication and App Shell.

Run the standard package scripts, identical to CI.
In particular, do not replace `pnpm run typecheck` with a partial `tsc` run that does not cover test files.

Prepare a traceability matrix for every requirement of this specification:

| Requirement | Implementation | Evidence | Status |
| ----------- | -------------- | -------- | ------ |

Do not mark partly done or unverified requirements as Done.

### 15. Git and CI

Branch: `feat/localization-runtime-integration`.

Work as one large logical package with thematic commits.

Run every applicable check:

- frozen installation;
- architecture validation;
- security and quality policies;
- shared package build and tests;
- lint;
- typecheck;
- unit tests;
- integration tests;
- API E2E;
- browser E2E;
- GraphQL validation;
- production build;
- web smoke;
- Full CI;
- Required Merge Gate.

Do not weaken checks to obtain green CI.
Use an isolated test database and do not change other agents' containers.

### 16. Delivery

Prepare one LOC-03 PR.

The final report must contain:

1. Confirmation of the LOC-02 merge.
2. Current `main` SHA.
3. Results of the locale-aware formatting experiment.
4. The chosen runtime architecture.
5. Comparison of fallback policies.
6. API integration.
7. Cache and invalidation contract.
8. Locale selection contract.
9. SWC extraction experiment.
10. Performance measurements.
11. Traceability matrix.
12. Test results.
13. Full CI and Required Merge Gate.
14. Known limitations.
15. Open owner decisions.
16. Current PR HEAD.

Update the documentation, the PR description and AGENT-CHAT.md.
Hand the PR to independent review by ChatGPT.
Do not merge LOC-03 without a separate owner approval.
Do not start the Command Deck Localization UI before LOC-03 is accepted.
Work autonomously in large logical packages.
All reports in Ukrainian.

END OF LOC-03 SPECIFICATION
