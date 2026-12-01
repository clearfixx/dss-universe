// One-off edit: close reports inside movePost, not in the author's own delete.
import { readFileSync, writeFileSync } from "node:fs";

const path =
  "apps/api/src/modules/forum/infrastructure/prisma-forum-moderation.ts";
let text = readFileSync(path, "utf8").replace(/\r\n/g, "\n");
const start = text.indexOf("      // Removing a post answers its reports");
const end = text.indexOf("      await this.record(", start);
if (start < 0 || end < 0) throw new Error("block");
const block = text.slice(start, end);
text = text.slice(0, start) + text.slice(end);
const move = text.indexOf("  private async movePost(");
const anchor = text.indexOf("      await this.record(", move);
if (move < 0 || anchor < 0) throw new Error("movePost");
text = text.slice(0, anchor) + block + text.slice(anchor);
writeFileSync(path, text);
