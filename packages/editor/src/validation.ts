/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: DSS Editor Platform
 * 📄 File: packages/editor/src/validation.ts
 *
 * 🎯 Purpose:
 * Validates untrusted editor JSON against versioned profile allowlists.
 *
 * 🧠 Responsibilities:
 * • reject malformed structure before semantic traversal;
 * • enforce root-zero depth and existing profile node budgets;
 * • preserve canonical valid input and profile-specific semantic rules.
 *
 * 🏗️ Architecture:
 * Shared validation boundary; no transport, persistence or rendering ownership.
 *
 * ⚠️ Important:
 * Recursive semantic checks receive only structurally safe, depth-bounded input.
 * Invalid documents are rejected, never repaired or silently truncated.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */

import {
  DSS_EDITOR_SCHEMA_VERSION,
  EDITOR_CODE_LANGUAGES,
  EDITOR_PROFILES,
  type EditorDocument,
  type EditorMark,
  type EditorNode,
  type EditorProfile,
} from "./document";
import { getEditorProfileDefinition } from "./profiles";

export type EditorValidationError = {
  path: string;
  code: string;
  message: string;
};

export type EditorValidationResult =
  | { valid: true; document: EditorDocument; errors: [] }
  | { valid: false; errors: EditorValidationError[] };

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SAFE_LINK_PROTOCOLS = new Set(["https:", "http:", "mailto:"]);
const FOOTNOTE_ID_PATTERN = /^[a-z0-9](?:[a-z0-9_-]{0,63})$/i;
const MAX_EDITOR_NODE_DEPTH = 64;

export function validateEditorDocument(value: unknown): EditorValidationResult {
  const errors: EditorValidationError[] = [];
  if (!isRecord(value)) {
    return invalid("$", "DOCUMENT_TYPE", "Document must be an object.");
  }
  if (value.schemaVersion !== DSS_EDITOR_SCHEMA_VERSION) {
    errors.push(
      error("schemaVersion", "SCHEMA_VERSION", "Unsupported schema version."),
    );
  }
  if (!isEditorProfile(value.profile)) {
    errors.push(error("profile", "PROFILE", "Unknown editor profile."));
  }
  if (!isRecord(value.content) || value.content.type !== "doc") {
    errors.push(
      error("content", "ROOT_NODE", "Content root must be a doc node."),
    );
  }
  if (errors.length > 0 || !isEditorProfile(value.profile)) {
    return { valid: false, errors };
  }

  const definition = getEditorProfileDefinition(value.profile);
  const structureError = validateDocumentStructure(
    value.content,
    definition.maxNodes,
  );
  if (structureError) return { valid: false, errors: [structureError] };
  const counters = { characters: 0, nodes: 0 };
  validateNode(
    value.content as EditorNode,
    "content",
    definition,
    counters,
    errors,
    null,
  );
  validateDocumentGradeInvariants(value.content as EditorNode, errors);
  if (counters.characters > definition.maxCharacters) {
    errors.push(
      error(
        "content",
        "CHARACTER_LIMIT",
        `Document exceeds the ${definition.maxCharacters} character limit.`,
      ),
    );
  }
  if (counters.nodes > definition.maxNodes) {
    errors.push(
      error(
        "content",
        "NODE_LIMIT",
        `Document exceeds the ${definition.maxNodes} node limit.`,
      ),
    );
  }
  if (errors.length > 0) return { valid: false, errors };
  return { valid: true, document: value as EditorDocument, errors: [] };
}

export function assertEditorDocument(value: unknown): EditorDocument {
  const result = validateEditorDocument(value);
  if (!result.valid) {
    throw new Error(
      result.errors
        .map(({ path, message }) => `${path}: ${message}`)
        .join("; "),
    );
  }
  return result.document;
}

function validateDocumentStructure(
  root: unknown,
  maxNodes: number,
): EditorValidationError | undefined {
  type Frame = {
    node: unknown;
    path: string;
    depth: number;
    entered: boolean;
    nextChild: number;
  };
  const frames: Frame[] = [
    { node: root, path: "content", depth: 0, entered: false, nextChild: 0 },
  ];
  let nodes = 0;
  while (frames.length > 0) {
    const frame = frames[frames.length - 1]!;
    const node = frame.node;
    if (!frame.entered) {
      if (frame.depth > MAX_EDITOR_NODE_DEPTH) {
        return error(
          frame.path,
          "DEPTH_LIMIT",
          `Document exceeds the ${MAX_EDITOR_NODE_DEPTH} node depth limit.`,
        );
      }
      if (++nodes > maxNodes) {
        return error(
          "content",
          "NODE_LIMIT",
          `Document exceeds the ${maxNodes} node limit.`,
        );
      }
      if (!isRecord(node) || typeof node.type !== "string") {
        return error(frame.path, "NODE_TYPE", "Node must declare a type.");
      }
      if (node.attrs !== undefined && !isRecord(node.attrs)) {
        return error(
          `${frame.path}.attrs`,
          "ATTRIBUTES_TYPE",
          "Node attributes must be an object.",
        );
      }
      if (node.marks !== undefined) {
        if (!Array.isArray(node.marks)) {
          return error(
            `${frame.path}.marks`,
            "MARKS_TYPE",
            "Node marks must be an array.",
          );
        }
        for (const [index, mark] of node.marks.entries()) {
          if (!isRecord(mark)) {
            return error(
              `${frame.path}.marks[${index}]`,
              "MARK_NOT_ALLOWED",
              "Mark is not allowed.",
            );
          }
          if (mark.attrs !== undefined && !isRecord(mark.attrs)) {
            return error(
              `${frame.path}.marks[${index}].attrs`,
              "MARK_ATTRIBUTES_TYPE",
              "Mark attributes must be an object.",
            );
          }
        }
      }
      if (node.content !== undefined && !Array.isArray(node.content)) {
        return error(
          `${frame.path}.content`,
          "CONTENT_TYPE",
          "Node content must be an array.",
        );
      }
      frame.entered = true;
    }
    // Advance one child at a time: a wide array must not create an unbounded stack.
    const children = (node as Record<string, unknown>).content as
      | unknown[]
      | undefined;
    if (children && frame.nextChild < children.length) {
      const index = frame.nextChild++;
      frames.push({
        node: children[index],
        path: `${frame.path}.content[${index}]`,
        depth: frame.depth + 1,
        entered: false,
        nextChild: 0,
      });
    } else frames.pop();
  }
  return undefined;
}

function validateNode(
  node: EditorNode,
  path: string,
  definition: ReturnType<typeof getEditorProfileDefinition>,
  counters: { characters: number; nodes: number },
  errors: EditorValidationError[],
  parentType: string | null,
): void {
  counters.nodes += 1;
  if (!isRecord(node) || typeof node.type !== "string") {
    errors.push(error(path, "NODE_TYPE", "Node must declare a type."));
    return;
  }
  if (!definition.allowedNodes.includes(node.type)) {
    errors.push(
      error(
        `${path}.type`,
        "NODE_NOT_ALLOWED",
        `Node ${node.type} is not allowed.`,
      ),
    );
    return;
  }
  if (node.type === "text") {
    if (typeof node.text !== "string" || node.text.length === 0) {
      errors.push(
        error(`${path}.text`, "TEXT", "Text nodes require non-empty text."),
      );
    } else {
      counters.characters += node.text.length;
    }
  } else if (node.text !== undefined) {
    errors.push(
      error(
        `${path}.text`,
        "UNEXPECTED_TEXT",
        "Only text nodes may contain text.",
      ),
    );
  }

  validateNodeAttributes(node, path, definition.headingLevels, errors);
  validateFileGate(node, path, definition.profile, errors);
  validateNodePlacement(node, path, parentType, errors);
  for (const [index, mark] of (node.marks ?? []).entries()) {
    validateMark(
      mark,
      `${path}.marks[${index}]`,
      definition.allowedMarks,
      errors,
    );
  }
  if (node.content !== undefined && !Array.isArray(node.content)) {
    errors.push(
      error(
        `${path}.content`,
        "CONTENT_TYPE",
        "Node content must be an array.",
      ),
    );
    return;
  }
  for (const [index, child] of (node.content ?? []).entries()) {
    validateNode(
      child,
      `${path}.content[${index}]`,
      definition,
      counters,
      errors,
      node.type,
    );
  }
}

const DOCUMENT_GRADE_PARENTS: Record<string, readonly string[]> = {
  table: ["doc", "contentGate", "listItem", "taskItem", "footnoteDefinition"],
  tableRow: ["table"],
  tableHeader: ["tableRow"],
  tableCell: ["tableRow"],
  taskList: [
    "doc",
    "contentGate",
    "listItem",
    "taskItem",
    "footnoteDefinition",
  ],
  taskItem: ["taskList"],
  footnoteReference: ["paragraph", "heading"],
  footnoteDefinition: ["doc", "contentGate"],
  tableOfContents: ["doc", "contentGate"],
  spoiler: ["doc", "contentGate"],
};

/** Profiles whose delivery redacts each attached file independently. */
const FILE_GATE_PROFILES: readonly string[] = [
  "WIKI",
  "FORUM_TOPIC",
  "FORUM_REPLY",
  "NEWS",
];

/** The viewer's copy of a file it may not open: the gate and nothing else. */
function isLockedAttachment(node: EditorNode): boolean {
  return (
    typeof node.attrs?.gateId === "string" &&
    node.attrs.mediaId === undefined &&
    node.attrs.label === undefined
  );
}

function validateFileGate(
  node: EditorNode,
  path: string,
  profile: string,
  errors: EditorValidationError[],
): void {
  // The editor writes null for a file without conditions.
  const gateId = node.attrs?.gateId;
  if (node.type !== "attachment" || gateId === undefined || gateId === null)
    return;
  if (!FILE_GATE_PROFILES.includes(profile)) {
    errors.push(
      error(
        `${path}.attrs.gateId`,
        "FILE_GATE_PROFILE",
        "This content does not support hidden files.",
      ),
    );
    return;
  }
  requireUuidAttr(node, path, "gateId", errors);
}

function validateNodePlacement(
  node: EditorNode,
  path: string,
  parentType: string | null,
  errors: EditorValidationError[],
): void {
  const allowedParents = DOCUMENT_GRADE_PARENTS[node.type];
  if (allowedParents && (!parentType || !allowedParents.includes(parentType))) {
    errors.push(
      error(
        path,
        "NODE_PLACEMENT",
        `${node.type} is not allowed inside ${parentType ?? "the document root"}.`,
      ),
    );
  }
  if (
    [
      "table",
      "tableRow",
      "tableHeader",
      "tableCell",
      "taskList",
      "taskItem",
      "footnoteDefinition",
    ].includes(node.type) &&
    (!node.content || node.content.length === 0)
  ) {
    errors.push(
      error(path, "NODE_CONTENT", `${node.type} requires structured content.`),
    );
  }
}

function validateDocumentGradeInvariants(
  root: EditorNode,
  errors: EditorValidationError[],
): void {
  const references = new Map<string, number>();
  const definitions = new Map<string, number>();
  let tableOfContentsCount = 0;
  const visit = (node: EditorNode): void => {
    if (node.type === "footnoteReference") {
      increment(references, stringAttr(node, "noteId"));
    }
    if (node.type === "footnoteDefinition") {
      increment(definitions, stringAttr(node, "noteId"));
    }
    if (node.type === "tableOfContents") tableOfContentsCount += 1;
    for (const child of node.content ?? []) visit(child);
  };
  visit(root);

  for (const noteId of new Set([...references.keys(), ...definitions.keys()])) {
    if (references.get(noteId) !== 1 || definitions.get(noteId) !== 1) {
      errors.push(
        error(
          "content",
          "FOOTNOTE_PAIR",
          `Footnote ${noteId} requires exactly one reference and one definition.`,
        ),
      );
    }
  }
  if (tableOfContentsCount > 1) {
    errors.push(
      error(
        "content",
        "TABLE_OF_CONTENTS_LIMIT",
        "A document may contain only one table of contents.",
      ),
    );
  }
}

function increment(values: Map<string, number>, key: string): void {
  values.set(key, (values.get(key) ?? 0) + 1);
}

function validateNodeAttributes(
  node: EditorNode,
  path: string,
  headingLevels: readonly number[],
  errors: EditorValidationError[],
): void {
  if (node.type === "paragraph" || node.type === "heading") {
    const textAlign = node.attrs?.textAlign;
    if (
      textAlign !== undefined &&
      textAlign !== "left" &&
      textAlign !== "center"
    ) {
      errors.push(
        error(
          `${path}.attrs.textAlign`,
          "TEXT_ALIGNMENT",
          "Text alignment must be left or center.",
        ),
      );
    }
  }
  if (
    node.type === "heading" &&
    !headingLevels.includes(numberAttr(node, "level"))
  ) {
    errors.push(
      error(
        `${path}.attrs.level`,
        "HEADING_LEVEL",
        "Heading level is not allowed.",
      ),
    );
  }
  if (
    node.type === "codeBlock" &&
    !EDITOR_CODE_LANGUAGES.includes(
      stringAttr(node, "language") as (typeof EDITOR_CODE_LANGUAGES)[number],
    )
  ) {
    errors.push(
      error(
        `${path}.attrs.language`,
        "CODE_LANGUAGE",
        "Code language is invalid.",
      ),
    );
  }
  if (node.type === "mention") {
    requireUuidAttr(node, path, "userId", errors);
    requireBoundedStringAttr(node, path, "username", 1, 32, errors);
  }
  if (node.type === "mediaReference") {
    requireUuidAttr(node, path, "mediaId", errors);
    optionalBoundedStringAttr(node, path, "alt", 500, errors);
    optionalBoundedStringAttr(node, path, "caption", 1000, errors);
  }
  if (node.type === "attachment" && !isLockedAttachment(node)) {
    requireUuidAttr(node, path, "mediaId", errors);
    requireBoundedStringAttr(node, path, "label", 1, 255, errors);
  }
  if (node.type === "contentGate") {
    requireUuidAttr(node, path, "gateId", errors);
  }
  if (node.type === "spoiler") {
    requireBoundedStringAttr(node, path, "summary", 1, 120, errors);
  }
  if (node.type === "taskItem") {
    const checked = node.attrs?.checked;
    if (typeof checked !== "boolean") {
      errors.push(
        error(
          `${path}.attrs.checked`,
          "TASK_CHECKED",
          "Task checked state must be a boolean.",
        ),
      );
    }
  }
  if (node.type === "footnoteReference" || node.type === "footnoteDefinition") {
    const noteId = stringAttr(node, "noteId");
    if (!FOOTNOTE_ID_PATTERN.test(noteId)) {
      errors.push(
        error(
          `${path}.attrs.noteId`,
          "FOOTNOTE_ID",
          "Footnote ID must contain 1 to 64 safe characters.",
        ),
      );
    }
  }
}

function validateMark(
  mark: EditorMark,
  path: string,
  allowedMarks: readonly string[],
  errors: EditorValidationError[],
): void {
  if (
    !isRecord(mark) ||
    typeof mark.type !== "string" ||
    !allowedMarks.includes(mark.type)
  ) {
    errors.push(error(path, "MARK_NOT_ALLOWED", "Mark is not allowed."));
    return;
  }
  if (mark.type === "textStyle") {
    validateTextStyle(mark, path, errors);
  }
  if (mark.type === "link") {
    const href = mark.attrs?.href;
    if (typeof href !== "string" || !isSafeHref(href)) {
      errors.push(
        error(
          `${path}.attrs.href`,
          "LINK_URL",
          "Link URL is unsafe or invalid.",
        ),
      );
    }
  }
}

/** Font sizes the News editor offers; anything else is rejected. */
export const EDITOR_FONT_SIZES = [
  "12px",
  "14px",
  "16px",
  "18px",
  "20px",
  "24px",
  "32px",
] as const;

function validateTextStyle(
  mark: EditorMark,
  path: string,
  errors: EditorValidationError[],
): void {
  const color = mark.attrs?.color;
  if (
    color !== undefined &&
    color !== null &&
    !(typeof color === "string" && /^#[0-9a-f]{6}$/i.test(color))
  ) {
    errors.push(
      error(
        `${path}.attrs.color`,
        "TEXT_COLOR",
        "Text color must be a hex color.",
      ),
    );
  }
  const fontSize = mark.attrs?.fontSize;
  if (
    fontSize !== undefined &&
    fontSize !== null &&
    !(
      typeof fontSize === "string" &&
      (EDITOR_FONT_SIZES as readonly string[]).includes(fontSize)
    )
  ) {
    errors.push(
      error(`${path}.attrs.fontSize`, "FONT_SIZE", "Font size is not allowed."),
    );
  }
}

function isSafeHref(href: string): boolean {
  try {
    const url = new URL(href, "https://dss.local");
    return href.startsWith("/") || SAFE_LINK_PROTOCOLS.has(url.protocol);
  } catch {
    return false;
  }
}

function requireUuidAttr(
  node: EditorNode,
  path: string,
  key: string,
  errors: EditorValidationError[],
): void {
  if (!UUID_PATTERN.test(stringAttr(node, key))) {
    errors.push(
      error(`${path}.attrs.${key}`, "UUID", `${key} must be a UUID.`),
    );
  }
}

function requireBoundedStringAttr(
  node: EditorNode,
  path: string,
  key: string,
  min: number,
  max: number,
  errors: EditorValidationError[],
): void {
  const value = stringAttr(node, key);
  if (value.length < min || value.length > max) {
    errors.push(
      error(
        `${path}.attrs.${key}`,
        "STRING_LENGTH",
        `${key} must contain ${min} to ${max} characters.`,
      ),
    );
  }
}

function optionalBoundedStringAttr(
  node: EditorNode,
  path: string,
  key: string,
  max: number,
  errors: EditorValidationError[],
): void {
  const value = node.attrs?.[key];
  if (
    value !== undefined &&
    (typeof value !== "string" || value.length > max)
  ) {
    errors.push(
      error(
        `${path}.attrs.${key}`,
        "STRING_LENGTH",
        `${key} must contain at most ${max} characters.`,
      ),
    );
  }
}

function stringAttr(node: EditorNode, key: string): string {
  const value = node.attrs?.[key];
  return typeof value === "string" ? value : "";
}

function numberAttr(node: EditorNode, key: string): number {
  const value = node.attrs?.[key];
  return typeof value === "number" ? value : Number.NaN;
}

function isEditorProfile(value: unknown): value is EditorProfile {
  return (
    typeof value === "string" &&
    EDITOR_PROFILES.includes(value as EditorProfile)
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function error(
  path: string,
  code: string,
  message: string,
): EditorValidationError {
  return { path, code, message };
}

function invalid(
  path: string,
  code: string,
  message: string,
): EditorValidationResult {
  return { valid: false, errors: [error(path, code, message)] };
}

/** Validation is Mission Control: unknown payloads do not get docking clearance. */
