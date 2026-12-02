// SEC-01: rewrites the two pinned digests in scripts/node-gyp-patch.test.mjs
// from the installed patch and node-gyp file (argv[2], argv[3]).
import { readFileSync, writeFileSync } from "node:fs";

const file = new URL("../../../scripts/node-gyp-patch.test.mjs", import.meta.url);
let text = readFileSync(file, "utf8");
const pin = (name, value) => {
  const pattern = new RegExp(String.raw`(const ${name} =\s*\n\s*")[0-9a-f]{64}(")`);
  if (!pattern.test(text)) throw new Error(`missing ${name}`);
  text = text.replace(pattern, `$1${value}$2`);
};
pin("patchHash", process.argv[2]);
pin("installHash", process.argv[3]);
writeFileSync(file, text);
