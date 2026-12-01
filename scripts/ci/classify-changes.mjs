// Conservative first-stage policy. Input is the complete base-to-head diff.
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";

export function classifyChanges(paths, { draft = false } = {}) {
  if (!draft || !Array.isArray(paths) || paths.length === 0) return "full";
  const frontend = /^(apps\/web\/src\/|packages\/design-system\/src\/)/;
  const docs = /^docs\/[^\0]+\.md$/;
  const safe = (path) =>
    typeof path === "string" &&
    !path.includes("\\") &&
    !path.includes("\0") &&
    !path.split("/").some((part) => part === "." || part === ".." || !part);
  if (!paths.every(safe)) return "full";
  if (paths.every((path) => docs.test(path))) return "docs";
  if (paths.every((path) => docs.test(path) ||
      (frontend.test(path) && !/(^|\/)(gql|graphql)(\/|\.|$)/i.test(path) &&
        /\.(tsx?|css)$/.test(path)))) return "frontend";
  return "full";
}

export function classifyGitDiff(base, head, draft) {
  if (!/^[a-f0-9]{40}$/.test(base ?? "") ||
      !/^[a-f0-9]{40}$/.test(head ?? "")) return "full";
  try {
    const output = execFileSync("git", [
      "diff", "--no-renames", "--name-only", "-z", base + "..." + head, "--",
    ], { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
    return classifyChanges(output.split("\0").filter(Boolean), { draft });
  } catch {
    return "full";
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(classifyGitDiff(process.argv[2], process.argv[3], process.argv[4] === "true"));
}
