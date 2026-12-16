import { describe, expect, it } from "vitest";

import {
  acceptServerState,
  buildSaveInput,
  createRequestGuard,
  stateAfterFailure,
  type EditorDraft,
} from "./localization-translation-editor-model";

const BASE_EXISTING: EditorDraft = {
  locale: "de",
  value: "Neu",
  base: {
    keyGenerationId: "key-1",
    sourceVersion: 3,
    translationGenerationId: "tr-1",
    translationVersion: 2,
  },
};

describe("translation save precondition", () => {
  it("sends the full snapshot for an existing translation", () => {
    expect(buildSaveInput(BASE_EXISTING)).toMatchObject({
      expectedKeyGenerationId: "key-1",
      expectedSourceVersion: 3,
      expectedGenerationId: "tr-1",
      expectedVersion: 2,
    });
  });

  it("sends no translation token when creating a translation", () => {
    const input = buildSaveInput({
      ...BASE_EXISTING,
      base: { ...BASE_EXISTING.base, translationGenerationId: null, translationVersion: null },
    });
    expect(input.expectedGenerationId).toBeNull();
    expect(input.expectedVersion).toBeNull();
    expect(input.expectedSourceVersion).toBe(3);
  });
});

describe("conflict handling keeps the editor's work", () => {
  it("keeps the local draft on every conflict", () => {
    const state = stateAfterFailure({ kind: "conflict", reason: "STALE_VERSION", currentVersion: 5 }, "Mein Text");
    expect(state).toMatchObject({ phase: "conflict", localDraft: "Mein Text", serverVersion: 5 });
  });

  it("requires a source review after SOURCE_CHANGED", () => {
    const state = stateAfterFailure({ kind: "conflict", reason: "SOURCE_CHANGED", currentSourceVersion: 4 }, "x");
    expect(state).toMatchObject({ phase: "conflict", needsSourceReview: true, serverSourceVersion: 4 });
  });

  it("keeps the draft on a non-conflict failure too", () => {
    const state = stateAfterFailure({ kind: "validation" }, "bad {");
    expect(state).toEqual({ phase: "failed", failure: { kind: "validation" }, localDraft: "bad {" });
  });

  it("never adopts the server token without an explicit decision", () => {
    const conflict = stateAfterFailure({ kind: "conflict", reason: "STALE_VERSION" }, "x");
    if (conflict.phase !== "conflict") throw new Error("expected conflict");
    const accepted = acceptServerState(conflict, {
      keyGenerationId: "key-1",
      sourceVersion: 3,
      translationGenerationId: "tr-1",
      translationVersion: 7,
    }, { sourceReviewed: false });
    expect(accepted.base.translationVersion).toBe(7);
    expect(accepted.canSave).toBe(true);
  });

  it("blocks re-saving after SOURCE_CHANGED until the new source is reviewed", () => {
    const conflict = stateAfterFailure({ kind: "conflict", reason: "SOURCE_CHANGED", currentSourceVersion: 4 }, "x");
    if (conflict.phase !== "conflict") throw new Error("expected conflict");
    const server = {
      keyGenerationId: "key-1",
      sourceVersion: 4,
      translationGenerationId: "tr-1",
      translationVersion: 2,
    };
    expect(acceptServerState(conflict, server, { sourceReviewed: false }).canSave).toBe(false);
    expect(acceptServerState(conflict, server, { sourceReviewed: true }).canSave).toBe(true);
  });
});

describe("stale asynchronous responses", () => {
  it("ignores a response from a request that was superseded", () => {
    const guard = createRequestGuard();
    const first = guard.begin();
    const second = guard.begin();
    expect(guard.isCurrent(first)).toBe(false);
    expect(guard.isCurrent(second)).toBe(true);
  });
});
