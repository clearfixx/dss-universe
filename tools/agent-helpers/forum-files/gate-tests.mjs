// One-off edit: e2e coverage for per-file gates. Run from the root.
import { readFileSync, writeFileSync } from "node:fs";

const path = "apps/api/test/forum-media.e2e-spec.ts";
let text = readFileSync(path, "utf8").replace(/\r\n/g, "\n");
const anchor =
  "  it('rejects files that are not ready or belong privately";
if (!text.includes(anchor)) throw new Error("anchor");
const block = `  it('hides a gated file’s id and name from viewers who may not open it', async () => {
    const delivery = new EditorContentDeliveryService(
      new EditorService(
        new EditorHtmlRenderer({ highlight: () => Promise.resolve('') }),
      ),
      {
        evaluate: (gateId, viewerId) =>
          Promise.resolve({
            gateId,
            allowed: viewerId === 'insider',
            bypassed: false,
            unmet: viewerId === 'insider' ? [] : ['REPUTATION'],
            notice: 'fixture',
          }),
      },
    );
    const gateId = randomUUID();
    const mediaId = randomUUID();
    const empty = createEmptyEditorDocument('FORUM_REPLY');
    const raw = JSON.stringify({
      ...empty,
      content: {
        type: 'doc',
        content: [
          {
            type: 'attachment',
            attrs: { mediaId, label: 'secret-plan.zip', gateId },
          },
        ],
      },
    });
    const denied = await delivery.project(raw, 'outsider');
    expect(denied.documentJson).not.toContain(mediaId);
    expect(denied.documentJson).not.toContain('secret-plan');
    expect(denied.document.content.content).toEqual([
      { type: 'attachment', attrs: { gateId, unmet: ['REPUTATION'] } },
    ]);
    expect(collectEditorMediaIds(denied.document)).toEqual([]);
    // The redacted copy stays a valid document for later projections.
    await expect(
      delivery.project(denied.documentJson, 'outsider'),
    ).resolves.toBeDefined();
    const allowed = await delivery.project(raw, 'insider');
    expect(collectEditorMediaIds(allowed.document)).toEqual([mediaId]);
    // The name never reaches search, excerpts or edit history.
    const document = JSON.parse(raw) as EditorDocument;
    expect(projectEditorPlainText(document)).toBe('');
    expect(projectEditorPublicSearch(document)).toEqual({
      searchText: '',
      hasContentGates: true,
    });
    // Other content types do not redact files, so they refuse file gates.
    expect(
      validateEditorDocument({ ...document, profile: 'NEWS' }).valid,
    ).toBe(false);
  });

`;
text = text.replace(anchor, block + anchor);
text = text.replace(
  "import { createEmptyEditorDocument, type EditorDocument } from '@dss/editor';",
  `import {
  collectEditorMediaIds,
  createEmptyEditorDocument,
  projectEditorPlainText,
  projectEditorPublicSearch,
  validateEditorDocument,
  type EditorDocument,
} from '@dss/editor';
import { EditorContentDeliveryService } from '@api/modules/editor/application/services/editor-content-delivery.service';
import { EditorHtmlRenderer } from '@api/modules/editor/application/services/editor-html-renderer';
import { EditorService } from '@api/modules/editor/application/services/editor.service';`,
);
writeFileSync(path, text);
