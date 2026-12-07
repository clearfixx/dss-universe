/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: DSS Editor Frontend
 * 📄 File: apps/web/src/features/editor/dss-editor.tsx
 *
 * 🎯 Purpose:
 * Provides the reusable SSR-safe Tiptap surface and custom DSS toolbar.
 *
 * 🧠 Responsibilities:
 * • resolves product profiles into permission-aware toolbar groups;
 * • executes local formatting commands through the headless editor engine;
 * • delegates DSS dialogs such as Media, AI and Content Gate to host modules;
 * • serializes versioned canonical JSON for forms and GraphQL workflows.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */

"use client";

import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import {
  AlignCenter,
  AlignLeft,
  AtSign,
  Bold,
  Braces,
  Code,
  FileImage,
  Heading2,
  Italic,
  Link2,
  List,
  ListOrdered,
  ListTree,
  ListTodo,
  LockKeyhole,
  NotebookText,
  CaseSensitive,
  EyeOff,
  Paperclip,
  Palette,
  Pilcrow,
  Smile,
  Quote,
  Redo2,
  Sparkles,
  Strikethrough,
  Table2,
  Undo2,
  Video,
  type LucideIcon,
} from "lucide-react";
import type {
  EditorDocument,
  EditorNode,
  EditorPermission,
  EditorProfile,
  EditorToolId,
} from "@dss/editor";
import {
  createEmptyEditorDocument,
  DSS_EDITOR_SCHEMA_VERSION,
  repairEditorDocument,
  EDITOR_CODE_LANGUAGES,
  EDITOR_FONT_SIZES,
  EDITOR_TOOL_DEFINITIONS,
  getEditorProfileDefinition,
  resolveEditorProfile,
} from "@dss/editor";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";

import { createEditorExtensions } from "./editor-extensions";
import { EditorLinkDialog } from "./editor-link-dialog";
import { sanitizePastedHtml } from "./editor-paste";
import { LINK_REL, linkHrefFromInput, sanitizeNewsLinks } from "./editor-links";
import { isolateSelectedLines, wrapSelectionInCodeBlock } from "./editor-lines";
import { EditorAiDialog, type EditorAiSelection } from "./editor-ai-dialog";
import { EditorContentGateDialog } from "./editor-content-gate-dialog";
import { editorAttachedFiles, EditorFileGates } from "./editor-file-gates";
import {
  EditorMediaDialog,
  EditorMentionDialog,
  type EditorMediaSelection,
  type EditorMentionSelection,
} from "./editor-resource-dialog";
import { EditorUploadQueue } from "./editor-upload-queue";
import { useEditorUploads } from "./use-editor-uploads";
import styles from "./dss-editor.module.css";

type DialogToolId = Extract<
  EditorToolId,
  | "link"
  | "mention"
  | "image"
  | "video"
  | "attachment"
  | "contentGate"
  | "aiAssist"
>;

export type DssEditorActionRequest = {
  profile: EditorProfile;
  toolId: DialogToolId;
};

type DssEditorProps = {
  profile: EditorProfile;
  permissions?: readonly EditorPermission[];
  initialDocument?: EditorDocument;
  name?: string;
  editable?: boolean;
  ariaLabel?: string;
  /** Narrows the toolbar to these tools; the profile still decides what is possible. */
  tools?: readonly EditorToolId[];
  /**
   * One-line form that grows while writing: tools sit beside the text and the
   * technical footer is left out. Shows `placeholder` while empty.
   */
  compact?: boolean;
  placeholder?: string;
  onDocumentChange?: (document: EditorDocument) => void;
  /** True while a file is still on its way into the document. */
  onUploadingChange?: (uploading: boolean) => void;
  /** Blocks to append; a new `key` appends again. */
  insertion?: { key: number; blocks: EditorNode[] } | null;
  onRequestAction?: (request: DssEditorActionRequest) => void;
};

const NO_EDITOR_PERMISSIONS: readonly EditorPermission[] = [];
const INTERNAL_DIALOG_TOOLS = new Set<DialogToolId>([
  "mention",
  "image",
  "video",
  "attachment",
  "contentGate",
  "aiAssist",
]);

/** Block tools: they must touch the selected lines, not the whole paragraph. */
const LINE_TOOLS = new Set<EditorToolId>([
  "alignLeft",
  "alignCenter",
  "heading",
  "bulletList",
  "orderedList",
  "blockquote",
  "codeBlock",
]);

/** Emoji offered in the News toolbar; inserted as ordinary text. */
const EMOJI_CHOICES = [
  "🙂",
  "😀",
  "😂",
  "😍",
  "👍",
  "👏",
  "🔥",
  "🎉",
  "❤️",
  "😮",
  "😢",
  "🤔",
];

const TOOL_PRESENTATION: Record<
  EditorToolId,
  { label: string; icon: LucideIcon }
> = {
  bold: { label: "Bold", icon: Bold },
  italic: { label: "Italic", icon: Italic },
  strike: { label: "Strike", icon: Strikethrough },
  inlineCode: { label: "Inline code", icon: Code },
  alignLeft: { label: "Align left", icon: AlignLeft },
  alignCenter: { label: "Align center", icon: AlignCenter },
  link: { label: "Insert link", icon: Link2 },
  heading: { label: "Heading", icon: Heading2 },
  bulletList: { label: "Bullet list", icon: List },
  orderedList: { label: "Ordered list", icon: ListOrdered },
  blockquote: { label: "Quote", icon: Quote },
  codeBlock: { label: "Code block", icon: Braces },
  mention: { label: "Mention user", icon: AtSign },
  image: { label: "Вставити зображення", icon: FileImage },
  video: { label: "Вставити відео", icon: Video },
  attachment: { label: "Прикріпити файл", icon: Paperclip },
  contentGate: { label: "Прихований вміст", icon: LockKeyhole },
  aiAssist: { label: "DSS AI Core", icon: Sparkles },
  table: { label: "Insert table", icon: Table2 },
  taskList: { label: "Insert task list", icon: ListTodo },
  footnote: { label: "Insert footnote", icon: NotebookText },
  tableOfContents: { label: "Insert table of contents", icon: ListTree },
  textColor: { label: "Колір тексту", icon: Palette },
  fontSize: { label: "Розмір тексту", icon: CaseSensitive },
  paragraph: { label: "Абзац або заголовок", icon: Pilcrow },
  emoji: { label: "Емодзі", icon: Smile },
  spoiler: { label: "Сполер", icon: EyeOff },
  undo: { label: "Undo", icon: Undo2 },
  redo: { label: "Redo", icon: Redo2 },
};

export function DssEditor({
  profile,
  permissions = NO_EDITOR_PERMISSIONS,
  initialDocument,
  name = "documentJson",
  editable = true,
  ariaLabel = "DSS Editor",
  tools,
  compact = false,
  placeholder,
  onDocumentChange,
  insertion = null,
  onRequestAction,
  onUploadingChange,
}: DssEditorProps) {
  const [activeDialog, setActiveDialog] = useState<DialogToolId | null>(null);
  // The attached file the conditions dialog is open for.
  const [gatedFile, setGatedFile] = useState<number | null>(null);
  const [activeAiSource, setActiveAiSource] = useState("");
  const definition = getEditorProfileDefinition(profile);
  const fullToolbar = useMemo(
    () => resolveEditorProfile(profile, permissions),
    [permissions, profile],
  );
  const resolved = useMemo(() => {
    if (!tools) return fullToolbar;
    const allowed = new Set<EditorToolId>(tools);
    return {
      ...fullToolbar,
      toolbar: fullToolbar.toolbar
        .map((group) => ({
          ...group,
          tools: group.tools.filter((tool) => allowed.has(tool)),
        }))
        .filter((group) => group.tools.length > 0),
    };
  }, [fullToolbar, tools]);
  // Stored documents may predate today's rules: repair them before editing.
  const document = useMemo(
    () =>
      repairEditorDocument(
        initialDocument ?? createEmptyEditorDocument(profile),
      ),
    [initialDocument, profile],
  );
  const extensions = useMemo(() => createEditorExtensions(profile), [profile]);
  const editor = useEditor({
    extensions,
    content: document.content,
    editable,
    immediatelyRender: false,
    editorProps: {
      transformPastedHTML: (html: string) =>
        profile === "NEWS" ? sanitizePastedHtml(html) : html,
    },
    onUpdate: ({ editor: current }) => {
      if (profile === "NEWS") {
        // Cleans links and raw URLs in a later turn, outside this update.
        queueMicrotask(() => {
          if (!current.isDestroyed) sanitizeNewsLinks(current);
        });
      }
      onDocumentChange?.({
        schemaVersion: DSS_EDITOR_SCHEMA_VERSION,
        profile,
        content: current.getJSON() as EditorDocument["content"],
      });
    },
  });
  const [dragging, setDragging] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const uploads = useEditorUploads(
    (uploaded) => {
      if (!editor || editor.isDestroyed) return;
      // Appended at the end without moving the cursor: the author keeps typing.
      // Before a trailing empty line, so several files leave no gaps between them.
      const { doc } = editor.state;
      const last = doc.lastChild;
      const trailing =
        last?.type.name === "paragraph" && last.content.size === 0
          ? last.nodeSize
          : 0;
      editor.commands.insertContentAt(
        doc.content.size - trailing,
        mediaNode(uploaded.mode, uploaded.mediaId, uploaded.label),
        { updateSelection: false },
      );
    },
    onUploadingChange,
    profile === "NEWS" ? "news-attachment" : "attachment",
  );
  const takesFiles =
    editable &&
    !onRequestAction &&
    resolved.toolbar.some((group) => group.tools.includes("attachment"));
  /** Dropped and pasted files are attached; the picture button places inline. */
  const addFiles = (files: File[]): void => {
    uploads.add(files, activeDialog === "image" ? "image" : "attachment");
    if (activeDialog === "image" || activeDialog === "attachment") {
      setActiveDialog(null);
    }
  };
  const carriesFiles = (event: React.DragEvent): boolean =>
    takesFiles && Array.from(event.dataTransfer.types).includes("Files");
  const inserted = useRef(0);
  useEffect(() => {
    if (!editor || !insertion || inserted.current === insertion.key) return;
    inserted.current = insertion.key;
    // A quote is followed by an empty line to answer on.
    const blocks =
      insertion.blocks.at(-1)?.type === "blockquote"
        ? [...insertion.blocks, { type: "paragraph" }]
        : insertion.blocks;
    const { doc } = editor.state;
    const blank =
      doc.childCount === 1 &&
      doc.firstChild?.type.name === "paragraph" &&
      doc.firstChild.content.size === 0;
    // An empty last line is filled instead of leaving a gap above the blocks.
    const last = doc.lastChild;
    const trailing =
      last?.type.name === "paragraph" && last.content.size === 0
        ? last.nodeSize
        : 0;
    editor
      .chain()
      .insertContentAt(
        blank
          ? { from: 0, to: doc.content.size }
          : { from: doc.content.size - trailing, to: doc.content.size },
        blocks,
      )
      .focus("end", { scrollIntoView: false })
      .run();
  }, [editor, insertion]);
  const selectedState = useEditorState({
    editor,
    selector: ({ editor: current }) => ({
      json: current?.getJSON() ?? document.content,
      characters: current?.getText().length ?? 0,
      bold: current?.isActive("bold") ?? false,
      italic: current?.isActive("italic") ?? false,
      strike: current?.isActive("strike") ?? false,
      inlineCode: current?.isActive("code") ?? false,
      alignCenter: current?.isActive({ textAlign: "center" }) ?? false,
      heading: current?.isActive("heading", { level: 2 }) ?? false,
      bulletList: current?.isActive("bulletList") ?? false,
      orderedList: current?.isActive("orderedList") ?? false,
      blockquote: current?.isActive("blockquote") ?? false,
      codeBlock: current?.isActive("codeBlock") ?? false,
      table: current?.isActive("table") ?? false,
      taskList: current?.isActive("taskList") ?? false,
      footnote: current?.isActive("footnoteReference") ?? false,
      tableOfContents: current?.isActive("tableOfContents") ?? false,
      headingLevel: current?.isActive("heading", { level: 2 })
        ? 2
        : current?.isActive("heading", { level: 3 })
          ? 3
          : current?.isActive("heading", { level: 4 })
            ? 4
            : 0,
      textColor: String(current?.getAttributes("textStyle").color ?? ""),
      fontSize: String(current?.getAttributes("textStyle").fontSize ?? ""),
      canUndo: current?.can().undo() ?? false,
      canRedo: current?.can().redo() ?? false,
    }),
  });
  const state = selectedState ?? {
    json: document.content,
    characters: 0,
    bold: false,
    italic: false,
    strike: false,
    inlineCode: false,
    alignCenter: false,
    heading: false,
    bulletList: false,
    orderedList: false,
    blockquote: false,
    codeBlock: false,
    table: false,
    taskList: false,
    footnote: false,
    tableOfContents: false,
    headingLevel: 0,
    textColor: "",
    fontSize: "",
    canUndo: false,
    canRedo: false,
  };
  const canonical: EditorDocument = {
    schemaVersion: DSS_EDITOR_SCHEMA_VERSION,
    profile,
    content: state.json as EditorDocument["content"],
  };

  const isActive = (toolId: EditorToolId): boolean => {
    if (toolId === "alignLeft") return !state.alignCenter;
    if (toolId === "alignCenter") return state.alignCenter;
    if (
      toolId in state &&
      typeof state[toolId as keyof typeof state] === "boolean"
    ) {
      return state[toolId as keyof typeof state] as boolean;
    }
    return false;
  };
  const isDisabled = (toolId: EditorToolId): boolean => {
    if (!editor) return true;
    if (toolId === "undo") return !state.canUndo;
    if (toolId === "redo") return !state.canRedo;
    return (
      EDITOR_TOOL_DEFINITIONS[toolId].action === "DIALOG" &&
      !onRequestAction &&
      !isInternalDialog(toolId)
    );
  };
  /** News links use a built-in dialog; other profiles hand links to their host. */
  const isInternalDialog = (toolId: EditorToolId): boolean =>
    INTERNAL_DIALOG_TOOLS.has(toolId as DialogToolId) ||
    (toolId === "link" && profile === "NEWS");
  const applyLink = (input: string): string | null => {
    if (!editor) return "Редактор недоступний.";
    const href = linkHrefFromInput(input);
    if (!href)
      return "Вкажіть повну адресу з https:// або внутрішній шлях, що починається з /.";
    const rel = LINK_REL;
    const { empty } = editor.state.selection;
    if (empty) {
      editor
        .chain()
        .focus()
        .insertContent({
          type: "text",
          text: input.trim(),
          marks: [{ type: "link", attrs: { href, rel } }],
        })
        .run();
    } else {
      editor
        .chain()
        .focus()
        .extendMarkRange("link")
        .setLink({ href, rel })
        .run();
    }
    setActiveDialog(null);
    return null;
  };
  const requestDialog = (toolId: EditorToolId): void => {
    if (EDITOR_TOOL_DEFINITIONS[toolId].action !== "DIALOG") return;
    const dialogTool = toolId as DialogToolId;
    if (onRequestAction) {
      onRequestAction({ profile, toolId: dialogTool });
      return;
    }
    if (isInternalDialog(toolId)) {
      if (dialogTool === "aiAssist" && editor) {
        const { from, to } = editor.state.selection;
        setActiveAiSource(editor.state.doc.textBetween(from, to, "\n"));
      }
      setActiveDialog(dialogTool);
    }
  };
  const insertMedia = (selection: EditorMediaSelection): void => {
    if (!editor || !activeDialog) return;
    const content = mediaNode(
      activeDialog === "attachment" ? "attachment" : "image",
      selection.id,
      selection.label,
    );
    editor.chain().focus().insertContent(content).run();
    setActiveDialog(null);
  };
  const insertMention = (selection: EditorMentionSelection): void => {
    if (!editor) return;
    editor
      .chain()
      .focus()
      .insertContent([
        {
          type: "mention",
          attrs: { userId: selection.id, username: selection.username },
        },
        { type: "text", text: " " },
      ])
      .run();
    setActiveDialog(null);
  };
  /** Sets or clears the conditions of the n-th attached file. */
  const setFileGate = (index: number, gateId: string | null): void => {
    if (!editor) return;
    let seen = 0;
    const { tr, doc } = editor.state;
    doc.descendants((node, position) => {
      if (node.type.name !== "attachment") return;
      if (seen++ === index) {
        tr.setNodeMarkup(position, undefined, { ...node.attrs, gateId });
      }
    });
    editor.view.dispatch(tr);
  };
  /** Deletes the n-th attached file from the text. */
  const removeFile = (index: number): void => {
    if (!editor) return;
    let seen = 0;
    const { tr, doc } = editor.state;
    let target: { from: number; to: number } | null = null;
    doc.descendants((node, position) => {
      if (node.type.name !== "attachment") return;
      if (seen++ === index)
        target = { from: position, to: position + node.nodeSize };
    });
    if (!target) return;
    const { from, to } = target as { from: number; to: number };
    tr.delete(from, to);
    editor.view.dispatch(tr);
  };
  const insertContentGate = (gateId: string): void => {
    if (!editor) return;
    if (gatedFile !== null) {
      setFileGate(gatedFile, gateId);
      setGatedFile(null);
      setActiveDialog(null);
      return;
    }
    editor
      .chain()
      .focus()
      .insertContent({
        type: "contentGate",
        attrs: { gateId },
        content: [{ type: "paragraph", content: [] }],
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
    setActiveDialog(null);
  };
  const applyAiSuggestion = (selection: EditorAiSelection): void => {
    if (!editor) return;
    if (selection.command === "GenerateCode") {
      const language = EDITOR_CODE_LANGUAGES.includes(
        selection.language as (typeof EDITOR_CODE_LANGUAGES)[number],
      )
        ? selection.language
        : "plaintext";
      editor
        .chain()
        .focus()
        .insertContent({
          type: "codeBlock",
          attrs: { language },
          content: [{ type: "text", text: selection.generatedText }],
        })
        .run();
    } else {
      editor
        .chain()
        .focus()
        .insertContent({ type: "text", text: selection.generatedText })
        .run();
    }
    setActiveAiSource("");
    setActiveDialog(null);
  };
  const applyTextColor = (color: string): void => {
    editor?.chain().focus().setColor(color).run();
  };
  const applyFontSize = (size: string): void => {
    editor
      ?.chain()
      .focus()
      .setMark("textStyle", { fontSize: size || null })
      .run();
  };
  const applyParagraph = (level: string): void => {
    if (!editor) return;
    const chain = editor.chain().focus();
    if (level === "0") chain.setParagraph().run();
    else chain.setHeading({ level: Number(level) as 2 | 3 | 4 }).run();
  };
  const insertEmoji = (emoji: string): void => {
    editor?.chain().focus().insertContent(emoji).run();
    setEmojiOpen(false);
  };
  const runTool = (toolId: EditorToolId): void => {
    if (!editor) return;
    if (LINE_TOOLS.has(toolId) && !state.codeBlock) {
      if (toolId === "codeBlock") {
        wrapSelectionInCodeBlock(editor);
        return;
      }
      isolateSelectedLines(editor, {
        everyLine: toolId === "bulletList" || toolId === "orderedList",
      });
    }
    const chain = editor.chain().focus();
    switch (toolId) {
      case "bold":
        chain.toggleBold().run();
        break;
      case "italic":
        chain.toggleItalic().run();
        break;
      case "strike":
        chain.toggleStrike().run();
        break;
      case "inlineCode":
        chain.toggleCode().run();
        break;
      case "alignLeft":
        chain.setTextAlign("left").run();
        break;
      case "alignCenter":
        chain.setTextAlign("center").run();
        break;
      case "heading":
        chain.toggleHeading({ level: 2 }).run();
        break;
      case "bulletList":
        chain.toggleBulletList().run();
        break;
      case "orderedList":
        chain.toggleOrderedList().run();
        break;
      case "blockquote":
        chain.toggleBlockquote().run();
        break;
      case "codeBlock":
        chain.toggleCodeBlock().run();
        break;
      case "table":
        chain
          .insertContent({
            type: "table",
            content: [
              {
                type: "tableRow",
                content: [
                  tableCell("tableHeader", "Heading"),
                  tableCell("tableHeader", "Heading"),
                ],
              },
              {
                type: "tableRow",
                content: [
                  tableCell("tableCell", "Cell"),
                  tableCell("tableCell", "Cell"),
                ],
              },
            ],
          })
          .run();
        break;
      case "taskList":
        chain
          .insertContent({
            type: "taskList",
            content: [
              {
                type: "taskItem",
                attrs: { checked: false },
                content: [{ type: "paragraph", content: [] }],
              },
            ],
          })
          .run();
        break;
      case "footnote": {
        const noteId = nextFootnoteId(state.json as EditorDocument["content"]);
        chain
          .insertContent([
            { type: "footnoteReference", attrs: { noteId } },
            {
              type: "footnoteDefinition",
              attrs: { noteId },
              content: [{ type: "paragraph", content: [] }],
            },
          ])
          .run();
        break;
      }
      case "spoiler":
        chain
          .insertContent({
            type: "spoiler",
            attrs: { summary: "Сполер" },
            content: [
              {
                type: "paragraph",
                content: [{ type: "text", text: "Прихований текст" }],
              },
            ],
          })
          .run();
        break;
      case "tableOfContents":
        chain.insertContent({ type: "tableOfContents" }).run();
        break;
      case "undo":
        chain.undo().run();
        break;
      case "redo":
        chain.redo().run();
        break;
      default:
        requestDialog(toolId);
    }
  };

  return (
    <section
      className={compact ? `${styles.shell} ${styles.compact}` : styles.shell}
      aria-label={ariaLabel}
      data-empty={(compact && (editor?.isEmpty ?? true)) || undefined}
      style={
        placeholder
          ? ({
              "--dss-placeholder": JSON.stringify(placeholder),
            } as React.CSSProperties)
          : undefined
      }
      data-dragging={dragging || undefined}
      // Capture phase: files never reach the text engine's own handlers.
      onDragOverCapture={(event) => {
        if (!carriesFiles(event)) return;
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setDragging(false);
        }
      }}
      onDropCapture={(event) => {
        setDragging(false);
        if (!carriesFiles(event)) return;
        event.preventDefault();
        event.stopPropagation();
        addFiles(Array.from(event.dataTransfer.files));
      }}
      onPasteCapture={(event) => {
        const files = Array.from(event.clipboardData.files);
        // Office apps copy text together with a picture of it: keep the text.
        if (
          !takesFiles ||
          !files.length ||
          event.clipboardData.getData("text/plain")
        ) {
          return;
        }
        event.preventDefault();
        event.stopPropagation();
        addFiles(files);
      }}
    >
      {editable ? (
        <div
          className={styles.toolbar}
          role="toolbar"
          aria-label="Editor tools"
        >
          {resolved.toolbar.map((group, groupIndex) => (
            <Fragment key={group.id}>
              {groupIndex > 0 ? <span className={styles.divider} /> : null}
              {group.tools.map((toolId) => {
                const presentation = TOOL_PRESENTATION[toolId];
                const Icon = presentation.icon;
                if (toolId === "textColor") {
                  return (
                    <label
                      key={toolId}
                      className={styles.toolField}
                      title={presentation.label}
                    >
                      <Icon size={16} aria-hidden="true" />
                      <span className="sr-only">{presentation.label}</span>
                      <input
                        type="color"
                        aria-label={presentation.label}
                        value={state.textColor || "#000000"}
                        onChange={(event) => applyTextColor(event.target.value)}
                      />
                    </label>
                  );
                }
                if (toolId === "fontSize") {
                  return (
                    <select
                      key={toolId}
                      className={styles.toolField}
                      aria-label={presentation.label}
                      value={state.fontSize}
                      onChange={(event) => applyFontSize(event.target.value)}
                    >
                      <option value="">Розмір</option>
                      {EDITOR_FONT_SIZES.map((size) => (
                        <option key={size} value={size}>
                          {size}
                        </option>
                      ))}
                    </select>
                  );
                }
                if (toolId === "paragraph") {
                  return (
                    <select
                      key={toolId}
                      className={styles.toolField}
                      aria-label={presentation.label}
                      value={String(state.headingLevel)}
                      onChange={(event) => applyParagraph(event.target.value)}
                    >
                      <option value="0">Абзац</option>
                      <option value="2">Заголовок 2</option>
                      <option value="3">Заголовок 3</option>
                      <option value="4">Заголовок 4</option>
                    </select>
                  );
                }
                if (toolId === "emoji") {
                  return (
                    <Fragment key={toolId}>
                      <Tool
                        tool={toolId}
                        label={presentation.label}
                        active={emojiOpen}
                        disabled={false}
                        onClick={() => setEmojiOpen((open) => !open)}
                      >
                        <Icon size={16} />
                      </Tool>
                      {emojiOpen ? (
                        <span role="group" aria-label="Емодзі">
                          {EMOJI_CHOICES.map((emoji) => (
                            <button
                              key={emoji}
                              type="button"
                              className={styles.toolField}
                              onClick={() => insertEmoji(emoji)}
                            >
                              {emoji}
                            </button>
                          ))}
                        </span>
                      ) : null}
                    </Fragment>
                  );
                }
                return (
                  <Tool
                    key={toolId}
                    tool={toolId}
                    label={presentation.label}
                    active={isActive(toolId)}
                    disabled={isDisabled(toolId)}
                    onClick={() => runTool(toolId)}
                  >
                    <Icon size={16} />
                  </Tool>
                );
              })}
            </Fragment>
          ))}
        </div>
      ) : null}
      <EditorContent className={styles.surface} editor={editor} />
      <EditorUploadQueue
        uploads={uploads.uploads}
        onConfirmImages={uploads.confirmImages}
        onCancelImages={uploads.cancelImages}
        onDismiss={uploads.remove}
      />
      {editable && editorAttachedFiles(canonical.content).length ? (
        <EditorFileGates
          files={editorAttachedFiles(canonical.content)}
          canHide={
            (profile === "WIKI" ||
              profile === "FORUM_TOPIC" ||
              profile === "FORUM_REPLY" ||
              profile === "NEWS") &&
            permissions.includes("CONTENT_GATE_CONFIGURE")
          }
          onHide={(index) => {
            setGatedFile(index);
            setActiveDialog("contentGate");
          }}
          onReveal={(index) => setFileGate(index, null)}
          onRemove={removeFile}
        />
      ) : null}
      <input
        type="hidden"
        name={name}
        value={JSON.stringify(canonical)}
        readOnly
      />
      <div className={styles.meta} hidden={compact}>
        <span>
          {profile} · schema v{DSS_EDITOR_SCHEMA_VERSION}
        </span>
        <span>
          {state.characters.toLocaleString()} /{" "}
          {definition.maxCharacters.toLocaleString()}
        </span>
      </div>
      {activeDialog === "link" ? (
        <EditorLinkDialog
          onClose={() => setActiveDialog(null)}
          onSubmit={applyLink}
        />
      ) : null}
      {activeDialog === "mention" ? (
        <EditorMentionDialog
          onClose={() => setActiveDialog(null)}
          onSelect={insertMention}
        />
      ) : null}
      {activeDialog === "contentGate" ? (
        <EditorContentGateDialog
          onClose={() => {
            setGatedFile(null);
            setActiveDialog(null);
          }}
          onSelect={insertContentGate}
        />
      ) : null}
      {activeDialog === "aiAssist" ? (
        <EditorAiDialog
          profile={profile}
          sourceText={activeAiSource}
          onClose={() => {
            setActiveAiSource("");
            setActiveDialog(null);
          }}
          onApply={applyAiSuggestion}
        />
      ) : null}
      {activeDialog === "image" ||
      activeDialog === "video" ||
      activeDialog === "attachment" ? (
        <EditorMediaDialog
          mode={activeDialog}
          onClose={() => setActiveDialog(null)}
          onSelect={insertMedia}
          onFiles={addFiles}
        />
      ) : null}
    </section>
  );
}

function mediaNode(
  mode: "image" | "attachment" | "video",
  mediaId: string,
  label: string,
) {
  return mode === "attachment"
    ? { type: "attachment", attrs: { mediaId, label } }
    : { type: "mediaReference", attrs: { mediaId, alt: label, caption: "" } };
}

function tableCell(type: "tableHeader" | "tableCell", text: string) {
  return {
    type,
    content: [
      {
        type: "paragraph",
        content: [{ type: "text", text }],
      },
    ],
  };
}

function nextFootnoteId(content: EditorNode): string {
  let count = 0;
  const visit = (node: EditorNode): void => {
    if (node.type === "footnoteDefinition") count += 1;
    for (const child of node.content ?? []) {
      visit(child);
    }
  };
  visit(content);
  return `note-${count + 1}`;
}

function Tool({
  tool,
  label,
  active = false,
  disabled = false,
  onClick,
  children,
}: {
  tool: string;
  label: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      data-tool={tool}
      aria-label={label}
      title={label}
      aria-pressed={active}
      data-active={active}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

/** Tiptap flies the engine; every visible switch still belongs to DSS. */
