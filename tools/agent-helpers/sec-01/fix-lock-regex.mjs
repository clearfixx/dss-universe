// SEC-01 one-off: restores the escaped lockfile regex in the patch test.
import { readFileSync, writeFileSync } from "node:fs";

const file = new URL("../../../scripts/node-gyp-patch.test.mjs", import.meta.url);
const text = readFileSync(file, "utf8");
const from = "/^ {2}tar@(d[^:s(]*):/gm";
if (!text.includes(from)) throw new Error("regex not found");
writeFileSync(file, text.replace(from, () => String.raw`/^ {2}tar@(\d[^:\s(]*):/gm`));
