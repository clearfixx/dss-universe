// SEC-01 feasibility probe (not part of the build): shows that tar 8 can do
// what node-gyp 13.1.0 asks of tar 7 when it installs Node headers, using the
// tar 8 `input` option instead of a piped stream. Downloads one headers file.
import { createHash } from "node:crypto";
import { mkdtempSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable, Transform } from "node:stream";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const tar = require(process.argv[2]); // path to a tar 8 package directory
const url = `https://nodejs.org/download/release/${process.version}/node-${process.version}-headers.tar.gz`;
const res = await fetch(url);
if (res.status !== 200) throw new Error(`HTTP ${res.status}`);

const digest = createHash("sha256");
const sum = new Transform({
  transform(chunk, _, done) {
    digest.update(chunk);
    done(null, chunk);
  },
});
const cwd = mkdtempSync(join(tmpdir(), "tar8-probe-"));
const warnings = [];
await tar.extract({
  input: Readable.toWeb(Readable.fromWeb(res.body).pipe(sum)),
  strip: 1,
  cwd,
  filter: (path) => !path.includes("..") ,
  onwarn: (code, message) => warnings.push(`${code}: ${message}`),
});
console.log("tar", require(join(process.argv[2], "package.json")).version);
console.log("sha256", digest.digest("hex").slice(0, 16));
console.log("node_api.h", existsSync(join(cwd, "include/node/node_api.h")));
console.log("warnings", warnings.length);
