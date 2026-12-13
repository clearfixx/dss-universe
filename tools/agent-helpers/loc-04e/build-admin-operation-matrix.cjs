/**
 * LOC-04E helper: builds the administrative operation coverage matrix from the
 * code. Reads every @RequireAdminOperation() use in apps/api/src, pairs it with
 * the permission it declares, and looks for test evidence by operation name.
 * Output is Markdown on stdout. Read-only: writes nothing.
 * Run: node tools/agent-helpers/loc-04e/build-admin-operation-matrix.cjs
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '../../..');
const API_SRC = path.join(ROOT, 'apps/api/src');
const TEST_DIRS = [path.join(ROOT, 'apps/api/test'), path.join(ROOT, 'apps/api/src')];
const WEB_E2E = path.join(ROOT, 'apps/web/e2e');
const REGISTRY = path.join(API_SRC, 'core/authorization/enums/permission.registry.ts');

function walk(dir, out = [], includeSpecs = false) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out, includeSpecs);
    else if (/\.ts$/.test(entry.name) && (includeSpecs || !/\.spec\.ts$/.test(entry.name))) out.push(full);
  }
  return out;
}

function permissionMap() {
  const text = fs.readFileSync(REGISTRY, 'utf8');
  const map = {};
  const re = /^\s{2}(\w+): \{\s*\n\s*key: '([^']+)'/gm;
  let m;
  while ((m = re.exec(text))) map[m[1]] = m[2];
  return map;
}

function testCorpus() {
  const files = [];
  for (const dir of TEST_DIRS) {
    if (!fs.existsSync(dir)) continue;
    for (const f of walk(dir, [], true)) files.push({ f, text: fs.readFileSync(f, 'utf8') });
  }
  if (fs.existsSync(WEB_E2E)) {
    for (const f of walk(WEB_E2E, [], true)) files.push({ f, text: fs.readFileSync(f, 'utf8') });
  }
  // the spec files are .e2e-spec.ts (excluded by walk for api/src only); include them explicitly
  for (const dir of TEST_DIRS) {
    if (!fs.existsSync(dir)) continue;
    for (const name of fs.readdirSync(dir)) {
      if (/\.e2e-spec\.ts$/.test(name)) {
        const f = path.join(dir, name);
        files.push({ f, text: fs.readFileSync(f, 'utf8') });
      }
    }
  }
  return files;
}

const perms = permissionMap();
const corpus = testCorpus();
const rows = [];

for (const file of walk(API_SRC)) {
  const text = fs.readFileSync(file, 'utf8');
  const idx = [];
  const re = /@RequireAdminOperation\(\)/g;
  let m;
  while ((m = re.exec(text))) idx.push(m.index);
  for (const start of idx) {
    // the decorator block runs until the method signature
    const tail = text.slice(start);
    const sig = tail.match(/\n\s*(?:async\s+)?(\w+)\s*\(/);
    const name = sig ? sig[1] : '?';
    const block = tail.slice(0, sig ? sig.index : 200);
    const transport = /@Mutation\(/.test(block) ? 'GraphQL' : /@(Post|Put|Patch|Delete)\(/.test(block) ? 'REST' : 'Server';
    const route = (block.match(/@(Post|Put|Patch|Delete)\(([^)]*)\)/) || [])[2];
    const declared = block.match(/@RequirePermissions\(([^)]*)\)/);
    let permission = 'не задано в декораторі (перевірка в сервісі)';
    if (declared) {
      const refs = [...declared[1].matchAll(/Permission\.(\w+)/g)].map((x) => perms[x[1]] || x[1]);
      if (refs.length) permission = refs.join(' + ');
    }
    const label = transport === 'REST' && route !== undefined ? `${name}${route ? ` ${route.replace(/['"]/g, '')}` : ''}` : name;
    const evidence = corpus
      .filter((c) => c.text.includes(name) || (route && c.text.includes(route.replace(/['"]/g, ''))))
      .map((c) => path.relative(ROOT, c.f).replace(/\\/g, '/'))
      .filter((p) => /e2e-spec|\.spec\.|e2e\//.test(p));
    rows.push({
      file: path.relative(API_SRC, file).replace(/\\/g, '/'),
      transport,
      operation: label,
      permission,
      evidence: [...new Set(evidence)],
    });
  }
}

rows.sort((a, b) => a.file.localeCompare(b.file) || a.operation.localeCompare(b.operation));
console.log('| Операція | Транспорт | Модуль | Право | Ролі (допуск) | Елевація | CSRF | Доказ у тестах |');
console.log('| --- | --- | --- | --- | --- | --- | --- | --- |');
for (const r of rows) {
  const ev = r.evidence.length ? r.evidence.map((p) => '`' + p.replace(/^apps\/api\//, '') + '`').join(', ') : '**немає (прогалина)**';
  console.log(`| \`${r.operation}\` | ${r.transport} | ${r.file} | ${r.permission} | admin/owner з AdminCommandDeckAccess | Так | Так | ${ev} |`);
}
console.error(`rows: ${rows.length}, without evidence: ${rows.filter((r) => !r.evidence.length).length}`);
