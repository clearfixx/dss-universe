import assert from "node:assert/strict";
import { test } from "node:test";
import { classifyChanges, classifyGitDiff } from "./classify-changes.mjs";

const draft = { draft: true };
test("draft frontend changes and design recipes select frontend", () => {
  assert.equal(classifyChanges(["apps/web/src/components/ui/button.tsx",
    "packages/design-system/src/recipes/button.ts", "docs/design/notes.md"], draft), "frontend");
});
test("documentation-only draft selects docs", () => {
  assert.equal(classifyChanges(["docs/architecture/notes.md"], draft), "docs");
});
test("non-draft always selects full", () => {
  assert.equal(classifyChanges(["apps/web/src/app/globals.css"]), "full");
});
test("global, backend, generated contracts and unknown paths fail closed", () => {
  for (const path of ["pnpm-lock.yaml", "apps/web/package.json", "turbo.json",
    ".github/workflows/ci.yml", "apps/api/src/main.ts", "apps/worker/src/main.ts",
    "packages/storage/src/index.ts", "packages/types/src/index.ts",
    "apps/web/src/gql/graphql.ts", "apps/web/src/graphql.ts", "unknown.txt",
    "apps/web/src/../package.ts", "apps/web/src/config.json"]) {
    assert.equal(classifyChanges(["apps/web/src/app/globals.css", path], draft), "full", path);
  }
});
test("empty, malformed and unavailable diffs fail closed", () => {
  for (const paths of [[], null, [null], ["apps/web/src//a.ts"]]) {
    assert.equal(classifyChanges(paths, draft), "full");
  }
  assert.equal(classifyGitDiff("invalid", "invalid", true), "full");
});
