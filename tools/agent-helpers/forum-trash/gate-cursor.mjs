// One-off: leaves the caret inside a freshly inserted hidden block.
import { readFileSync, writeFileSync } from "node:fs";
const url = new URL("../../../apps/web/src/features/editor/dss-editor.tsx", import.meta.url);
const raw = readFileSync(url, "utf8");
let text = raw.replaceAll("\r\n", "\n");
const from = `        content: [{ type: "paragraph", content: [] }],
      })
      .run();
    setActiveDialog(null);`;
const to = `        content: [{ type: "paragraph", content: [] }],
      })
      .run();
    // The author writes the hidden text next: put the caret inside.
    let inside: number | null = null;
    editor.state.doc.descendants((node, position) => {
      if (node.type.name === "contentGate" && node.attrs.gateId === gateId) {
        inside = position + 2;
      }
    });
    if (inside !== null) editor.commands.focus(inside);
    setActiveDialog(null);`;
if (!text.includes(from)) throw new Error("gate insert changed");
text = text.replace(from, () => to);
writeFileSync(url, raw.includes("\r\n") ? text.replaceAll("\n", "\r\n") : text);
console.log("caret moved");
