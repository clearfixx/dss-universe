// SEC-01 one-off: corrects two cases of scripts/node-gyp-patch.test.mjs.
import { readFileSync, writeFileSync } from "node:fs";

const file = new URL("../../../scripts/node-gyp-patch.test.mjs", import.meta.url);
let text = readFileSync(file, "utf8");
const swap = (from, to) => {
  if (!text.includes(from)) throw new Error(`missing: ${from.slice(0, 50)}`);
  text = text.replace(from, () => to);
};
swap(
  `  const tars = readdirSync(store).filter((name) => name.startsWith("tar@"));
  assert.ok(tars.length > 0);
  for (const name of tars) {
    const [major, minor, patch] = name.slice(4).split("_")[0].split(".").map(Number);
    assert.equal(major, 8, \`\${name} must be tar 8.x\`);
    assert.ok(minor > 0 || patch >= 2, \`\${name} is below the 8.0.2 security floor\`);
  }`,
  `  const floor = (version) => {
    const [major, minor, patch] = version.split(".").map(Number);
    assert.equal(major, 8, \`tar \${version} must be 8.x\`);
    assert.ok(minor > 0 || patch >= 2, \`tar \${version} is below 8.0.2\`);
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
      /^ {2}tar@([^:\s(]+):/gm,
    ),
  ].map(([, version]) => version);
  assert.ok(locked.length > 0, "tar must stay in the lockfile");
  locked.forEach(floor);`,
);
swap(
  `import { createHash } from "node:crypto";`,
  `import { createHash } from "node:crypto";
import { createRequire } from "node:module";`,
);
swap(`  readdirSync,\n`, `  mkdirSync,\n  readdirSync,\n`);
swap(`const store = resolve(root, "node_modules/.pnpm");\n`, "");
swap(
  `  const run = await install({
    tarball: archive(
      entry(\`node-v\${VERSION}/include/link\`, "", {
        type: "2",
        link: "../../../../escape-dir",
      }),
      entry(\`node-v\${VERSION}/include/link/escape.h\`, "evil"),
      goodEntry(),
    ),
  });
  assert.deepEqual(escapes(), [], run.output);`,
  `  const outside = join(sandbox, "outside-target");
  mkdirSync(outside);
  await install({
    tarball: archive(
      entry(\`node-v\${VERSION}/include/link.h\`, "", {
        type: "2",
        link: outside,
      }),
      entry(\`node-v\${VERSION}/include/link.h/planted.h\`, "evil"),
      goodEntry(),
    ),
  });
  assert.deepEqual(readdirSync(outside), []);`,
);
writeFileSync(file, text);
console.log("fixed");
