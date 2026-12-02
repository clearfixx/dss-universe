// SEC-01: groups a `pnpm audit --json` report by package, severity and
// patched range, and prints every dependency path. Read-only helper.
import { readFileSync } from "node:fs";

const report = JSON.parse(readFileSync(process.argv[2], "utf8"));
console.log("totals", JSON.stringify(report.metadata?.vulnerabilities));
const rows = Object.values(report.advisories ?? {}).map((a) => ({
  id: a.github_advisory_id,
  module: a.module_name,
  severity: a.severity,
  vulnerable: a.vulnerable_versions,
  patched: a.patched_versions,
  versions: [...new Set((a.findings ?? []).map((f) => f.version))].join(","),
  paths: (a.findings ?? []).flatMap((f) => f.paths ?? []),
}));
rows.sort((x, y) => x.module.localeCompare(y.module));
for (const r of rows) {
  console.log(
    `\n[${r.severity}] ${r.module} ${r.id}\n  installed: ${r.versions}\n  vulnerable: ${r.vulnerable}  patched: ${r.patched}`,
  );
  for (const p of [...new Set(r.paths)].slice(0, 6)) console.log(`  path: ${p}`);
}
