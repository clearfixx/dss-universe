// Safe lifecycle for TEMPORARY dev routes used by the DS residual-check scripts.
//
// Guarantees:
//  - install() refuses (changing nothing) when any target directory already exists;
//  - directories are created with a non-recursive mkdir (atomic EEXIST, so a directory that appears between the
//    check and the creation is never adopted) and files are copied with COPYFILE_EXCL (never overwrite);
//  - every directory/file is tracked the moment THIS run creates it;
//  - cleanup() removes only tracked files and tracked directories that are empty; foreign files are left untouched
//    and reported; cleanup never throws, so it cannot hide a primary error.
import { copyFileSync as nodeCopyFile, constants, existsSync, mkdirSync, rmdirSync, unlinkSync } from "node:fs";
import { join } from "node:path";

/** @param {string} appDir @param {[string, string][]} routes [[dirName, sourcePageFile], ...] @param {{copyFile?: typeof nodeCopyFile, mkdir?: typeof mkdirSync}} [io] test seams */
export function createTempRoutes(appDir, routes, io = {}) {
  const copyFile = io.copyFile ?? nodeCopyFile;
  const makeDir = io.mkdir ?? mkdirSync;
  /** @type {string[]} */ const dirs = [];
  /** @type {string[]} */ const files = [];

  return {
    install() {
      const taken = routes.map(([name]) => join(appDir, name)).filter((dir) => existsSync(dir));
      if (taken.length > 0) {
        throw new Error(`Refusing to run: temporary route directories already exist, nothing was changed: ${taken.join(", ")}. Remove or rename them yourself if they are not needed.`);
      }
      for (const [name, source] of routes) {
        const dir = join(appDir, name);
        makeDir(dir); // not recursive: throws EEXIST instead of adopting a directory that appeared meanwhile
        dirs.push(dir);
        const target = join(dir, "page.tsx");
        copyFile(source, target, constants.COPYFILE_EXCL);
        files.push(target);
      }
    },
    /** @returns {{removed: string[], kept: string[], errors: string[]}} */
    cleanup() {
      const report = { removed: [], kept: [], errors: [] };
      for (const file of files.splice(0).reverse()) {
        try { unlinkSync(file); report.removed.push(file); } catch (error) {
          if (error?.code !== "ENOENT") report.errors.push(`${file}: ${error.message}`);
        }
      }
      for (const dir of dirs.splice(0).reverse()) {
        try { rmdirSync(dir); report.removed.push(dir); } catch (error) {
          if (error?.code === "ENOENT") continue;
          if (error?.code === "ENOTEMPTY" || error?.code === "EEXIST") report.kept.push(dir);
          else report.errors.push(`${dir}: ${error.message}`);
        }
      }
      return report;
    },
  };
}

/**
 * Whole lifecycle under one try/finally: install -> launch -> run -> close -> cleanup.
 * The primary error is rethrown unchanged; close/cleanup problems are reported via `report` and only turn into a
 * failing exit code when nothing else failed.
 * @param {ReturnType<typeof createTempRoutes>} temp
 * @param {{launch: () => Promise<{close: () => Promise<void>}>, run: (browser: any) => Promise<void>, report?: (line: string) => void}} steps
 */
export async function withTempRoutes(temp, { launch, run, report = (line) => console.error(`[temp-routes] ${line}`) }) {
  let browser;
  let failed = false;
  try {
    temp.install();
    browser = await launch();
    await run(browser);
  } catch (error) {
    failed = true;
    throw error;
  } finally {
    const secondary = [];
    try { await browser?.close(); } catch (error) { secondary.push(`browser close: ${error.message}`); }
    const result = temp.cleanup();
    for (const kept of result.kept) secondary.push(`left in place (contains files this run did not create): ${kept}`);
    secondary.push(...result.errors);
    secondary.forEach(report);
    if (secondary.length > 0 && !failed) process.exitCode = 1;
  }
}
