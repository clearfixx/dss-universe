// SEC-01: applies the tar 8 call change to an unpacked node-gyp@13.1.0
// (the `pnpm patch` edit directory given as argv[2]). Fails on any mismatch.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const file = join(process.argv[2], "lib", "install.js");
const text = readFileSync(file, "utf8");
const from = `              tar.extract({
                strip: 1,
                cwd: tarExtractDir,
                filter: isValid,
                onwarn
              })
            )`;
const to = `              // tar 8 has no stream-returning extract(): hand it the checksummed stream as input.
              (source) => tar.extract({
                input: source,
                strip: 1,
                cwd: tarExtractDir,
                filter: isValid,
                onwarn
              })
            )`;
if (text.split(from).length !== 2) throw new Error("unexpected install.js");
writeFileSync(file, text.replace(from, () => to));
console.log("node-gyp install.js updated");
