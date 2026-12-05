// DS-SYNC-01: resolves the four forum conflicts of merging main into the
// design branch. Each conflict keeps the behaviour of main, then the lines
// that main brought get the same class substitutions the design branch made.
// Lines already present in the design version (HEAD) are never touched.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

const FILES = [
  "apps/web/src/app/community/moderation/sanctions/page.tsx",
  "apps/web/src/app/community/moderation/trash/page.tsx",
  "apps/web/src/features/forum/forum-reply-composer.tsx",
  "apps/web/src/features/forum/forum-trash-table.tsx",
];

const FIELD =
  "border-input bg-field";
const FOCUS =
  "focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 focus:outline-none";

/** Whole class strings first, then single tokens. */
const PHRASES = [
  [
    "border-white/10 bg-card pr-3 pl-9 text-sm text-white placeholder:text-slate-500 focus:border-violet-400 focus:outline-none",
    `${FIELD} pr-3 pl-9 text-sm text-white placeholder:text-muted-foreground ${FOCUS}`,
  ],
  [
    "border-white/10 bg-card px-3 text-sm text-white focus:border-violet-400 focus:outline-none",
    `${FIELD} px-3 text-sm text-foreground ${FOCUS}`,
  ],
  [
    "bg-primary px-5 text-sm font-semibold text-white hover:bg-violet-500",
    "bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary/90",
  ],
  // The docked reply form: an opaque card surface instead of the raw slate.
  [
    "rounded-xl border border-white/10 bg-slate-950 p-2.5",
    "rounded-card border border-border bg-card p-2.5",
  ],
  [
    "rounded-xl border border-white/[0.07] bg-card",
    "rounded-card border border-border bg-card",
  ],
];

const TOKENS = [
  [/placeholder:text-slate-500/g, "placeholder:text-muted-foreground"],
  [/\btext-slate-(400|500)\b/g, "text-muted-foreground"],
  [/\btext-slate-(200|300)\b/g, "text-foreground"],
  [/\btext-violet-(200|300)\b/g, "text-link"],
  [/\bborder-white\/(\[0\.0[57]\]|10\b|15\b)/g, "border-border"],
  [/\bhover:bg-white\/\[0\.1\]/g, "hover:bg-secondary"],
  [/\bbg-white\/\[0\.0[467]\]/g, "bg-secondary"],
  [/\bafter:bg-violet-500\b/g, "after:bg-primary"],
  [/\baccent-violet-500\b/g, "accent-primary"],
  [/\bhover:border-violet-400(\/60)?(?![\w/])/g, "hover:bg-secondary"],
  [/\brounded-lg\b/g, "rounded-md"],
];

function takeIncoming(text, path) {
  const out = [];
  let state = "common";
  let blocks = 0;
  for (const line of text.split("\n")) {
    if (line.startsWith("<<<<<<< ")) state = "ours";
    else if (state === "ours" && line.startsWith("=======")) state = "theirs";
    else if (state === "theirs" && line.startsWith(">>>>>>> ")) {
      state = "common";
      blocks++;
    } else if (state !== "ours") out.push(line);
  }
  if (state !== "common" || !blocks) throw new Error(`${path}: bad markers`);
  console.log(`${path}: ${blocks} conflict block(s)`);
  return out.join("\n");
}

for (const path of FILES) {
  const raw = readFileSync(path, "utf8");
  const design = new Set(
    execFileSync("git", ["show", `HEAD:${path}`], { encoding: "utf8" })
      .replaceAll("\r\n", "\n")
      .split("\n")
      .map((line) => line.trim()),
  );
  const resolved = takeIncoming(raw.replaceAll("\r\n", "\n"), path)
    .split("\n")
    .map((line) => {
      if (design.has(line.trim())) return line;
      let next = line;
      for (const [from, to] of PHRASES) next = next.replaceAll(from, to);
      for (const [from, to] of TOKENS) next = next.replace(from, to);
      return next;
    })
    .join("\n");
  writeFileSync(
    path,
    raw.includes("\r\n") ? resolved.replaceAll("\n", "\r\n") : resolved,
  );
}
