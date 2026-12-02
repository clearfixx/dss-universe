// SEC-01: node-gyp 13.1.0 is patched only so that it can run on tar 8.x.
// These tests pin the patch, then drive the real node-gyp installer against a
// local server to prove that checksum, path and error handling still fail closed.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  mkdirSync,
  readdirSync,
  realpathSync,
  rmSync,
} from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const root = fileURLToPath(new URL("../", import.meta.url));
const patchHash =
  "acafad25ef2db9051a781d8d268cbf14d60fb190449701ed0fb3de6b4a065f2b";
const installHash =
  "60ed1f9764fb3b862d4ea6d03859d5de2e1de06b3fc9822756036aeedba9b971";
const gypRoot = realpathSync(
  resolve(root, "packages/storage/node_modules/node-gyp"),
);
const digest = (value) => createHash("sha256").update(value).digest("hex");
const VERSION = "24.22.3";

test("only the reviewed node-gyp patch and tar 8.x are installed", () => {
  assert.equal(
    digest(readFileSync(resolve(root, "patches/node-gyp@13.1.0.patch"))),
    patchHash,
  );
  const pkg = JSON.parse(readFileSync(resolve(gypRoot, "package.json"), "utf8"));
  assert.equal(pkg.version, "13.1.0");
  const installed = readFileSync(resolve(gypRoot, "lib/install.js"), "utf8")
    .replaceAll("\r\n", "\n");
  assert.equal(digest(installed), installHash);
  const floor = (version) => {
    const [major, minor, patch] = version.split(".").map(Number);
    assert.equal(major, 8, `tar ${version} must be 8.x`);
    assert.ok(minor > 0 || patch >= 2, `tar ${version} is below 8.0.2`);
  };
  floor(
    JSON.parse(
      readFileSync(
        createRequire(resolve(gypRoot, "package.json")).resolve("tar/package.json"),
        "utf8",
      ),
    ).version,
  );
  const locked = [
    ...readFileSync(resolve(root, "pnpm-lock.yaml"), "utf8").matchAll(
      /^ {2}tar@(\d[^:\s(]*):/gm,
    ),
  ].map(([, version]) => version);
  assert.ok(locked.length > 0, "tar must stay in the lockfile");
  locked.forEach(floor);
});

/** Minimal ustar writer so unsafe entries can be crafted exactly. */
function entry(name, body, { type = "0", link = "" } = {}) {
  const data = Buffer.from(body);
  const header = Buffer.alloc(512);
  header.write(name, 0, 100);
  header.write("0000644\0", 100);
  header.write("0000000\0", 108);
  header.write("0000000\0", 116);
  header.write(data.length.toString(8).padStart(11, "0") + "\0", 124);
  header.write("00000000000\0", 136);
  header.fill(0x20, 148, 156);
  header.write(type, 156);
  header.write(link, 157, 100);
  header.write("ustar\0" + "00", 257);
  let sum = 0;
  for (const byte of header) sum += byte;
  header.write(sum.toString(8).padStart(6, "0") + "\0 ", 148);
  const padding = Buffer.alloc((512 - (data.length % 512)) % 512);
  return Buffer.concat([header, data, padding]);
}
const archive = (...entries) =>
  gzipSync(Buffer.concat([...entries, Buffer.alloc(1024)]));
const goodEntry = () =>
  entry(`node-v${VERSION}/include/node/node_api.h`, "// header\n");

let server;
let base;
let served;
const sandbox = mkdtempSync(join(tmpdir(), "node-gyp-patch-"));

before(async () => {
  server = createServer((request, response) => {
    const { tarball, wrongSum } = served;
    const url = request.url ?? "";
    let body = null;
    if (url.endsWith("-headers.tar.gz")) body = tarball;
    else if (url.endsWith("node.lib")) body = Buffer.from("lib");
    else if (url.endsWith("SHASUMS256.txt")) {
      const lines = [
        `${wrongSum ? "0".repeat(64) : digest(tarball)}  node-v${VERSION}-headers.tar.gz`,
      ];
      for (const arch of ["x86", "x64", "arm64"]) {
        lines.push(`${digest("lib")}  win-${arch}/node.lib`);
      }
      body = Buffer.from(lines.join("\n") + "\n");
    }
    response.statusCode = body ? 200 : 404;
    response.end(body ?? "");
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => {
  server.close();
  rmSync(sandbox, { recursive: true, force: true });
});

let counter = 0;
async function install(options) {
  served = { wrongSum: false, ...options };
  const devdir = join(sandbox, `dev-${counter++}`);
  const env = { ...process.env, NO_PROXY: "127.0.0.1", no_proxy: "127.0.0.1" };
  for (const key of Object.keys(env)) {
    if (/^npm_config_/i.test(key) || /^https?_proxy$/i.test(key)) delete env[key];
  }
  const child = spawn(
    process.execPath,
    [
      resolve(gypRoot, "bin/node-gyp.js"),
      "install",
      `--devdir=${devdir}`,
      `--target=${VERSION}`,
      `--dist-url=${base}/v${VERSION}`,
    ],
    { env, timeout: 60_000, windowsHide: true },
  );
  let output = "";
  child.stdout.on("data", (chunk) => (output += chunk));
  child.stderr.on("data", (chunk) => (output += chunk));
  const status = await new Promise((done) => child.on("close", done));
  return { devdir, status, output };
}
const escapes = () =>
  readdirSync(sandbox, { recursive: true }).filter((name) =>
    /escape/i.test(String(name)),
  );

test("installs headers from a verified tar 8 stream", async () => {
  const run = await install({ tarball: archive(goodEntry()) });
  assert.equal(run.status, 0, run.output);
  assert.ok(
    existsSync(join(run.devdir, VERSION, "include/node/node_api.h")),
    "header must be extracted",
  );
});

test("rejects an archive whose checksum differs from SHASUMS256.txt", async () => {
  const run = await install({ tarball: archive(goodEntry()), wrongSum: true });
  assert.notEqual(run.status, 0);
  assert.match(run.output, /checksum/i);
  assert.equal(existsSync(join(run.devdir, VERSION, "include")), false);
});

test("rejects path traversal entries without writing outside the target", async () => {
  const run = await install({
    tarball: archive(
      goodEntry(),
      entry(`node-v${VERSION}/../../escape.h`, "evil"),
      entry("/absolute-escape.h", "evil"),
    ),
  });
  assert.notEqual(run.status, 0, run.output);
  assert.deepEqual(escapes(), []);
});

test("does not write through a symbolic link that leaves the target", async () => {
  const outside = join(sandbox, "outside-target");
  mkdirSync(outside);
  await install({
    tarball: archive(
      entry(`node-v${VERSION}/include/link.h`, "", {
        type: "2",
        link: outside,
      }),
      entry(`node-v${VERSION}/include/link.h/planted.h`, "evil"),
      goodEntry(),
    ),
  });
  assert.deepEqual(readdirSync(outside), []);
});

test("fails on a corrupt or empty archive instead of installing nothing", async () => {
  const corrupt = await install({ tarball: archive(goodEntry()).subarray(0, 40) });
  assert.notEqual(corrupt.status, 0);
  const noHeaders = await install({
    tarball: archive(entry(`node-v${VERSION}/README.md`, "x")),
  });
  assert.notEqual(noHeaders.status, 0);
  assert.equal(existsSync(join(noHeaders.devdir, VERSION, "include")), false);
});
