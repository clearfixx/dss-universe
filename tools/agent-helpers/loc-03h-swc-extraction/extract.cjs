/*
 * LOC-03H: SWC-based key extraction experiment (research only).
 * Parses fixtures with the @swc/core already in the pnpm store (no install
 * script needed) and reports static keys, dynamic keys and missing keys.
 *
 * Run: node tools/agent-helpers/loc-03h-swc-extraction/extract.cjs
 */
const fs = require("node:fs");
const path = require("node:path");
const swc = require(path.resolve(__dirname, "../../../node_modules/.pnpm/@swc+core@1.16.30_@swc+helpers@0.5.23/node_modules/@swc/core"));

const FIXTURES = path.join(__dirname, "fixtures");
const TRANSLATOR_FACTORIES = new Set(["useTranslations", "getTranslations"]);

function listFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? listFiles(full) : [full];
  });
}

function walk(node, visit) {
  if (Array.isArray(node)) return node.forEach((n) => walk(n, visit));
  if (node && typeof node === "object") {
    visit(node);
    for (const value of Object.values(node)) walk(value, visit);
  }
}

function extractFile(file) {
  const code = fs.readFileSync(file, "utf8");
  const ast = swc.parseSync(code, { syntax: "typescript", tsx: true });
  const isClient = /^\s*["']use client["']/m.test(code);
  const translators = new Map(); // variable name -> namespace
  const found = { file: path.relative(FIXTURES, file), runtime: isClient ? "client" : "server", keys: [], dynamic: [], missing: [] };

  // Pass 1: const t = useTranslations("ns") / await getTranslations("ns")
  walk(ast, (node) => {
    if (node.type !== "VariableDeclarator" || !node.init) return;
    let init = node.init;
    if (init.type === "AwaitExpression") init = init.argument;
    if (init.type !== "CallExpression" || init.callee.type !== "Identifier") return;
    if (!TRANSLATOR_FACTORIES.has(init.callee.value)) return;
    const arg = init.arguments[0]?.expression;
    const ns = arg && arg.type === "StringLiteral" ? arg.value : "";
    if (node.id.type === "Identifier") translators.set(node.id.value, ns);
  });

  // Pass 2: calls to a known translator.
  walk(ast, (node) => {
    if (node.type !== "CallExpression" || node.callee.type !== "Identifier") return;
    const name = node.callee.value;
    if (!translators.has(name)) return;
    const ns = translators.get(name);
    const arg = node.arguments[0]?.expression;
    if (!arg) {
      found.missing.push({ namespace: ns, reason: "no key argument" });
    } else if (arg.type === "StringLiteral") {
      found.keys.push(ns ? `${ns}.${arg.value}` : arg.value);
    } else if (arg.type === "TemplateLiteral" && arg.expressions.length > 0) {
      found.dynamic.push({ namespace: ns, reason: "template expression" });
    } else {
      found.missing.push({ namespace: ns, reason: `non-literal key (${arg.type})` });
    }
  });

  found.keys.sort();
  return found;
}

const results = listFiles(FIXTURES).filter((f) => f.endsWith(".tsx")).sort().map(extractFile);
console.log(JSON.stringify(results, null, 2));
