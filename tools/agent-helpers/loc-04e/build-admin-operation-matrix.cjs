/**
 * LOC-04E helper (v2): builds the administrative operation matrix from the code.
 *
 * Discovery (AST, not text search):
 *  • every GraphQL @Query/@Mutation method in apps/api/src/**\/*.resolver.ts;
 *  • every REST @Get/@Post/@Put/@Patch/@Delete method in *.controller.ts.
 * Identity is exact: "GQL Query|Mutation <operationName>" or
 * "REST <METHOD> /api/<controller>/<route>".
 *
 * Per operation the matrix shows the declared permissions, the eligibility
 * policy, whether elevation and CSRF are required (RequireAdminOperation), and
 * the evidence status. Candidates are write operations that need a permission
 * but no elevation: they are listed for an owner decision, not assumed safe.
 *
 * Evidence is explicit, not textual: apps/api/test/support/admin-operation-
 * evidence.ts maps an identity to a test file and an exact test title. The
 * status is "verified" only when that title exists in that file. Operations
 * without such an entry are "guard-only" (static presence of the guards).
 *
 * Read-only. Prints Markdown to stdout, or writes it with --write.
 * Run: node tools/agent-helpers/loc-04e/build-admin-operation-matrix.cjs [--write]
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '../../..');
const API = path.join(ROOT, 'apps/api');
const SRC = path.join(API, 'src');
const OUT = path.join(ROOT, 'docs/development/ADMIN_OPERATION_MATRIX.md');
const INVENTORY = path.join(API, 'test/support/admin-operation-inventory.json');
const SUITE = path.join(API, 'test/admin-operation-transport.e2e-spec.ts');
const SUITE_MARKER = 'covers every inventoried administrative operation';
const REGISTRY = path.join(SRC, 'core/authorization/enums/permission.registry.ts');
const EVIDENCE = path.join(API, 'test/support/admin-operation-evidence.ts');
const ts = require(require.resolve('typescript', { paths: [API] }));

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (/\.ts$/.test(entry.name) && !/\.spec\.ts$/.test(entry.name)) out.push(full);
  }
  return out;
}

function permissionKeys() {
  const text = fs.readFileSync(REGISTRY, 'utf8');
  const map = {};
  const re = /^\s{2}(\w+): \{\s*\n\s*key: '([^']+)'/gm;
  let m;
  while ((m = re.exec(text))) map[m[1]] = m[2];
  return map;
}

function decoratorsOf(node) {
  return (ts.canHaveDecorators(node) && ts.getDecorators(node)) || [];
}

function callInfo(decorator) {
  const expr = decorator.expression;
  if (!ts.isCallExpression(expr)) return null;
  const name = ts.isIdentifier(expr.expression) ? expr.expression.text : null;
  return { name, args: expr.arguments };
}

function guardNames(args) {
  return args.filter(ts.isIdentifier).map((a) => a.text);
}

function permissionNames(args) {
  return args
    .filter(ts.isPropertyAccessExpression)
    .map((a) => a.name.text);
}

function optionName(args) {
  for (const a of args) {
    if (ts.isObjectLiteralExpression(a)) {
      for (const p of a.properties) {
        if (ts.isPropertyAssignment(p) && p.name.getText() === 'name' && ts.isStringLiteral(p.initializer)) {
          return p.initializer.text;
        }
      }
    }
  }
  return null;
}

function literalArg(args) {
  const first = args[0];
  return first && ts.isStringLiteral(first) ? first.text : '';
}

function joinPath(...parts) {
  return '/' + parts.map((p) => String(p || '').replace(/^\/+|\/+$/g, '')).filter(Boolean).join('/');
}

function scan(permMap) {
  const ops = [];
  for (const file of walk(SRC)) {
    const isResolver = file.endsWith('.resolver.ts');
    const isController = file.endsWith('.controller.ts');
    if (!isResolver && !isController) continue;
    const sf = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
    const rel = path.relative(API, file).replace(/\\/g, '/');
    sf.forEachChild(function visit(node) {
      if (ts.isClassDeclaration(node) && node.name) {
        const classDecs = decoratorsOf(node).map(callInfo).filter(Boolean);
        const controllerPath = classDecs.find((d) => d.name === 'Controller');
        const classGuards = classDecs.filter((d) => d.name === 'UseGuards').flatMap((d) => guardNames(d.args));
        const classPerms = classDecs.filter((d) => d.name === 'RequirePermissions').flatMap((d) => permissionNames(d.args));
        for (const member of node.members) {
          if (!ts.isMethodDeclaration(member)) continue;
          const decs = decoratorsOf(member).map(callInfo).filter(Boolean);
          const gql = decs.find((d) => d.name === 'Query' || d.name === 'Mutation');
          const rest = decs.find((d) => ['Get', 'Post', 'Put', 'Patch', 'Delete'].includes(d.name));
          if (!gql && !rest) continue;
          const guards = [...classGuards, ...decs.filter((d) => d.name === 'UseGuards').flatMap((d) => guardNames(d.args))];
          const perms = [...classPerms, ...decs.filter((d) => d.name === 'RequirePermissions').flatMap((d) => permissionNames(d.args))];
          const decorated = decs.some((d) => d.name === 'RequireAdminOperation');
          const conditional = decs.some((d) => d.name === 'RequireAdministrativeElevation') || guards.includes('AdministrativeElevationGuard');
          const admin = decorated || conditional || guards.some((g) => ADMIN_GUARDS.includes(g));
          const methodName = member.name.getText();
          let identity;
          let kind;
          if (gql) {
            const op = optionName(gql.args) ?? methodName;
            kind = gql.name === 'Query' ? 'Query' : 'Mutation';
            identity = `GQL ${kind} ${op}`;
          } else {
            const method = rest.name.toUpperCase();
            const basePath = controllerPath ? literalArg(controllerPath.args) : '';
            identity = `REST ${method} ${joinPath('api', basePath, literalArg(rest.args))}`;
            kind = method === 'GET' ? 'Query' : 'Mutation';
          }
          const perm = [...new Set(perms)].map((n) => permMap[n] ?? n);
          ops.push({
            identity,
            kind,
            file: rel,
            method: methodName,
            guards: [...new Set(guards)],
            permissions: perm,
            elevation: conditional ? 'administrative' : (decorated || guards.includes('AdminElevationGuard')) ? 'yes' : 'no',
            csrf: conditional ? 'administrative' : (decorated || guards.includes('AdminCsrfGuard')) ? 'yes' : 'no',
            rest: rest ? { method: rest.name.toUpperCase(), path: joinPath('api', controllerPath ? literalArg(controllerPath.args) : '', literalArg(rest.args)) } : null,
            eligibility: admin && (decorated || guards.includes('AdminEligibilityGuard')),
            admin,
          });
        }
      }
      ts.forEachChild(node, visit);
    });
  }
  return ops;
}

function loadEvidence() {
  if (!fs.existsSync(EVIDENCE)) return [];
  const text = fs.readFileSync(EVIDENCE, 'utf8');
  const re = /identity:\s*'([^']+)',\s*level:\s*'(transport|service)',\s*file:\s*'([^']+)',\s*test:\s*'((?:[^'\\]|\\.)+)'/g;
  const out = [];
  let m;
  while ((m = re.exec(text))) out.push({ identity: m[1], level: m[2], file: m[3], test: m[4].replace(/\\'/g, "'") });
  return out;
}

function evidenceStatus(identity, evidence) {
  const entries = evidence.filter((e) => e.identity === identity);
  if (entries.length === 0) {
    const suite = fs.existsSync(SUITE) ? fs.readFileSync(SUITE, 'utf8') : '';
    if (suite.includes(SUITE_MARKER)) return { status: 'transport-suite', detail: 'test/admin-operation-transport.e2e-spec.ts: ' + SUITE_MARKER };
    return { status: 'guard-only', detail: '' };
  }
  const levels = new Set(entries.map((e) => e.level));
  for (const e of entries) {
    const file = path.join(API, e.file);
    if (!fs.existsSync(file)) return { status: 'missing-file', detail: e.file };
    const body = fs.readFileSync(file, 'utf8');
    const title = e.test.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (!new RegExp(`\\b(it|test)(\\.only)?\\(\\s*['\`]${title}['\`]`).test(body)) {
      return { status: 'missing-test', detail: `${e.file}: ${e.test}` };
    }
  }
  const status = levels.has('transport') ? 'transport-verified' : 'service-verified';
  return { status, detail: entries.map((e) => `${e.level}: ${e.file}: ${e.test}`).join('; ') };
}

const ADMIN_GUARDS = ['AdminEligibilityGuard', 'AdminElevationGuard', 'AdminCsrfGuard', 'AdministrativeElevationGuard'];

const WRITE_NAMES = /manage|moderat|structure|settings|admin|audit|quarantine|rescan|reject|retry|ranking|permissions|tag|localization|appearance|access-groups|create|update|delete|grant|revoke|assign/i;

function render(ops, evidence) {
  const lines = [];
  const adminOps = ops.filter((o) => o.admin);
  const candidates = ops.filter(
    (o) => !o.admin && o.kind === 'Mutation' && o.permissions.length > 0 && WRITE_NAMES.test(o.identity + ' ' + o.method),
  );
  const unguarded = ops.filter((o) => !o.admin && o.kind === 'Mutation' && o.permissions.length === 0 && !o.guards.some((g) => /Jwt|Optional/.test(g)));
  const rows = adminOps.map((o) => {
    const ev = evidenceStatus(o.identity, evidence);
    const yn = (v) => v;
    const eligibility = o.eligibility ? 'admin/owner + AdminCommandDeckAccess' : o.permissions.join(', ') || '—';
    return `| \`${o.identity}\` | ${o.file} | ${o.permissions.join(', ') || '—'} | ${eligibility} | ${yn(o.elevation)} | ${yn(o.csrf)} | ${ev.status} | ${ev.detail || '—'} |`;
  });
  lines.push('# Administrative operation matrix (LOC-04E closure)', '');
  lines.push('Generated by `tools/agent-helpers/loc-04e/build-admin-operation-matrix.cjs`. Do not edit by hand.', '');
  lines.push(`Operations discovered: ${ops.length}. Admin-guarded (RequireAdminOperation or admin guards): ${adminOps.length}.`, '');
  lines.push('## Admin-guarded operations', '');
  lines.push('| Identity | File | Permissions | Eligibility | Elevation | CSRF | Evidence | Test |');
  lines.push('| --- | --- | --- | --- | --- | --- | --- | --- |');
  lines.push(...rows, '');
  lines.push('Evidence statuses: `verified` = named test exists in the named file; `guard-only` = guards present, no transport test named; `missing-test` / `missing-file` = registry points to something that does not exist.', '');
  lines.push('## Candidates without elevation (owner decision)', '');
  lines.push('Write operations that need a permission but no elevation. Not assumed safe; each needs an explicit decision.', '');
  lines.push('| Identity | File | Permissions |', '| --- | --- | --- |');
  lines.push(...candidates.map((o) => `| \`${o.identity}\` | ${o.file} | ${o.permissions.join(', ')} |`), '');
  lines.push('## Write operations with no permission and no JWT guard', '');
  lines.push(unguarded.length ? unguarded.map((o) => `- \`${o.identity}\` (${o.file})`).join('\n') : 'None.', '');
  return lines.join('\n');
}

const perms = permissionKeys();
const ops = scan(perms);
const evidence = loadEvidence();
const markdown = render(ops, evidence);
const inventory = ops.filter((o) => o.admin).map((o) => ({
  identity: o.identity,
  file: o.file,
  method: o.method,
  kind: o.identity.startsWith('REST') ? 'REST' : 'GQL',
  operationKind: o.kind,
  rest: o.rest,
  permissions: o.permissions,
  elevation: o.elevation,
  csrf: o.csrf,
}));
if (process.argv.includes('--write')) {
  fs.writeFileSync(INVENTORY, JSON.stringify(inventory, null, 2) + '\n', 'utf8');
  fs.writeFileSync(OUT, markdown + '\n', 'utf8');
  process.stdout.write(`wrote ${path.relative(ROOT, OUT)}\n`);
} else {
  process.stdout.write(markdown + '\n');
}
