// One-off: says so when there is nothing to preview yet.
import { readFileSync, writeFileSync } from "node:fs";
const url = new URL("../../../apps/web/src/features/forum/forum-reply-composer.tsx", import.meta.url);
const raw = readFileSync(url, "utf8");
let text = raw.replaceAll("\r\n", "\n");
const from = `              <ForumDocument documentJson={JSON.stringify(document)} />
`;
const to = `              {isBlank(document) ? (
                <p className="py-1 text-sm text-slate-500">
                  Напишіть щось, щоб побачити, як це виглядатиме.
                </p>
              ) : (
                <ForumDocument documentJson={JSON.stringify(document)} />
              )}
`;
if (!text.includes(from)) throw new Error("preview changed");
text = text.replace(from, () => to);
text = text.replace("export function ForumReplyComposer", () => `/** Only empty lines: nothing a preview could show. */
function isBlank(document: EditorDocument): boolean {
  return (document.content.content ?? []).every(
    (node) => node.type === "paragraph" && !node.content?.length,
  );
}

export function ForumReplyComposer`);
writeFileSync(url, raw.includes("\r\n") ? text.replaceAll("\n", "\r\n") : text);
console.log("done");
