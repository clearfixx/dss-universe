import type {
  ConflictReason,
  LocalizationFailure,
  TranslationView,
} from "./localization-center-model";

/**
 * Translation editor state (LOC-04G G4). Pure: no network, no React.
 *
 * The base is the snapshot the editor actually saw. It is replaced only by an
 * explicit editor decision (acceptServerState), never by a silent re-read.
 */
export type EditorBase = {
  keyGenerationId: string;
  sourceVersion: number;
  /** Null when no translation exists yet for this locale. */
  translationGenerationId: string | null;
  translationVersion: number | null;
};

export type EditorDraft = {
  locale: string;
  value: string;
  base: EditorBase;
};

export type ConflictEditorState = {
  phase: "conflict";
  reason: ConflictReason;
  /** The unsaved local text is kept: the editor never discards it. */
  localDraft: string;
  serverVersion: number | null;
  serverGenerationId: string | null;
  serverSourceVersion: number | null;
  /** SOURCE_CHANGED: saving again needs a confirmed review of the new source. */
  needsSourceReview: boolean;
};

export type EditorState =
  | { phase: "idle" }
  | { phase: "saving" }
  | { phase: "saved"; translation: TranslationView }
  | ConflictEditorState
  | { phase: "failed"; failure: LocalizationFailure; localDraft: string };

export function isDirty(value: string, savedValue: string): boolean {
  return value !== savedValue;
}

/** Builds the save precondition from the base the editor holds. */
export function buildSaveInput(draft: EditorDraft) {
  const hasExisting =
    draft.base.translationGenerationId !== null && draft.base.translationVersion !== null;
  return {
    key: "",
    locale: draft.locale,
    value: draft.value,
    expectedKeyGenerationId: draft.base.keyGenerationId,
    expectedSourceVersion: draft.base.sourceVersion,
    expectedGenerationId: hasExisting ? draft.base.translationGenerationId : null,
    expectedVersion: hasExisting ? draft.base.translationVersion : null,
  };
}

/**
 * Maps a failed save into an editor state. The local draft always survives.
 * Non-conflict failures keep the draft so the editor can retry or copy it.
 */
export function stateAfterFailure(
  failure: LocalizationFailure,
  localDraft: string,
): EditorState {
  if (failure.kind !== "conflict") return { phase: "failed", failure, localDraft };
  return {
    phase: "conflict",
    reason: failure.reason,
    localDraft,
    serverVersion: failure.currentVersion ?? null,
    serverGenerationId: failure.currentGenerationId ?? null,
    serverSourceVersion: failure.currentSourceVersion ?? null,
    needsSourceReview: failure.reason === "SOURCE_CHANGED",
  };
}

/** The server's current state, as the editor will compare it with its draft. */
export type ServerSnapshot = {
  keyGenerationId: string;
  sourceVersion: number;
  translationGenerationId: string | null;
  translationVersion: number | null;
};

/**
 * Editor decision: adopt the server state as the new base. Only an explicit
 * user action may call this. For SOURCE_CHANGED the caller must also pass
 * sourceReviewed = true, or the old translation stays unconfirmed.
 */
export function acceptServerState(
  state: ConflictEditorState,
  server: ServerSnapshot,
  options: { sourceReviewed: boolean },
): { base: EditorBase; canSave: boolean } {
  const base: EditorBase = {
    keyGenerationId: server.keyGenerationId,
    sourceVersion: server.sourceVersion,
    translationGenerationId: server.translationGenerationId,
    translationVersion: server.translationVersion,
  };
  const reviewOk = !state.needsSourceReview || options.sourceReviewed;
  return { base, canSave: reviewOk };
}

/**
 * Request guard for asynchronous editor actions. A response is applied only if
 * its request is still the latest one, so switching keys or filters cannot let
 * an older response overwrite the current editor.
 */
export function createRequestGuard() {
  let latest = 0;
  return {
    begin(): number {
      latest += 1;
      return latest;
    },
    isCurrent(id: number): boolean {
      return id === latest;
    },
  };
}
