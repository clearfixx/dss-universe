// SEC-01 one-off: makes the node-gyp patch test spawn node-gyp asynchronously
// (a sync spawn would block the in-process HTTP server it talks to).
import { readFileSync, writeFileSync } from "node:fs";

const file = new URL("../../../scripts/node-gyp-patch.test.mjs", import.meta.url);
let text = readFileSync(file, "utf8");
const steps = [
  ['import { spawnSync } from "node:child_process";', 'import { spawn } from "node:child_process";'],
  ["function install(options) {", "async function install(options) {"],
  [
    `  const result = spawnSync(
    process.execPath,
    [
      resolve(gypRoot, "bin/node-gyp.js"),
      "install",
      \`--devdir=\${devdir}\`,
      \`--target=\${VERSION}\`,
      \`--dist-url=\${base}/v\${VERSION}\`,
    ],
    { encoding: "utf8", env, timeout: 60_000, windowsHide: true },
  );
  return { devdir, status: result.status, output: result.stdout + result.stderr };`,
    `  const child = spawn(
    process.execPath,
    [
      resolve(gypRoot, "bin/node-gyp.js"),
      "install",
      \`--devdir=\${devdir}\`,
      \`--target=\${VERSION}\`,
      \`--dist-url=\${base}/v\${VERSION}\`,
    ],
    { env, timeout: 60_000, windowsHide: true },
  );
  let output = "";
  child.stdout.on("data", (chunk) => (output += chunk));
  child.stderr.on("data", (chunk) => (output += chunk));
  const status = await new Promise((done) => child.on("close", done));
  return { devdir, status, output };`,
  ],
];
for (const [from, to] of steps) {
  if (!text.includes(from)) throw new Error(`missing: ${from.slice(0, 40)}`);
  text = text.replace(from, () => to);
}
text = text.replace(/= install\(/g, "= await install(");
text = text.replaceAll("test(\"installs headers from a verified tar 8 stream\", () =>", "test(\"installs headers from a verified tar 8 stream\", async () =>");
text = text.replace(/(test\("(?:rejects|does not|fails)[^\n]*), \(\) => \{/g, "$1, async () => {");
writeFileSync(file, text);
console.log("updated");
