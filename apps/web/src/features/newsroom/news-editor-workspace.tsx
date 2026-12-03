"use client";

import {
  createEmptyEditorDocument,
  repairEditorDocument,
  type EditorDocument,
} from "@dss/editor";
import { ArrowLeft, LoaderCircle, Save, Send, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { DesignScope } from "@/components/ui/design-scope";
import { Checkbox, NativeSelect } from "@/components/ui/choice-fields";
import { Alert } from "@/components/ui/feedback";
import { editorialStatus } from "./editorial-status";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { DssEditor } from "@/features/editor/dss-editor";
import { searchMentionMembers } from "@/features/editor/editor-actions";
import type {
  NewsEditorialFieldsFragment,
  NewsPostType,
  NewsVisibility,
  NewsPinScope,
} from "@/gql/graphql";

import { NewsImageField } from "./news-image-field";
import { NewsVideoField } from "./news-video-field";
import { toDateTimeInputValue } from "./news-datetime";
import { slugifyNewsTitle } from "./news-slug";
import {
  documentHeadings,
  type ContentsEntry,
} from "@/features/news/news-contents";
import { NEWS_TAG_LIMIT, parseTagInput, suggestNewsTags } from "./news-tags";
import { documentPlainText, initialShortDocument } from "./news-short-text";
import {
  createDraft,
  manageNewsPin,
  runNewsWorkflow,
  saveDraft,
} from "./newsroom-actions";

/** The edit page loads the category and tags next to the fragment. */
type EditableNewsArticle = NewsEditorialFieldsFragment & {
  categoryId?: string | null;
  tagNames?: string[];
  shortDocumentJson?: string | null;
};

/** The short text offers only inline formatting and links. */
const SHORT_TEXT_TOOLS = ["bold", "italic", "link", "undo", "redo"] as const;

/** Contents entries a News article may carry (matches the API). */
const CONTENTS_LIMIT = 30;

/** Gallery size limit agreed for News (owner, 2026-12). */
const GALLERY_LIMIT = 5;

const POST_TYPE_LABELS: Record<NewsPostType, string> = {
  STANDARD: "Стандартна",
  TEXT: "Текстова",
  GALLERY: "Галерея",
  VIDEO: "Відео",
  AUDIO: "Аудіо",
};

type NewsTemplate = {
  imageMediaIds?: string[];
  sourceType?: string;
  url?: string;
  mediaId?: string;
  /** Credit for the material, shown to readers (any post type). */
  source?: string;
  /** Manual contents entries; empty means the article headings are used. */
  toc?: ContentsEntry[];
};

function initialDocument(
  article?: NewsEditorialFieldsFragment | null,
): EditorDocument {
  if (!article) return createEmptyEditorDocument("NEWS");
  try {
    return repairEditorDocument(
      JSON.parse(article.documentJson) as EditorDocument,
    );
  } catch {
    return createEmptyEditorDocument("NEWS");
  }
}

function initialTemplate(
  article?: NewsEditorialFieldsFragment | null,
): NewsTemplate {
  if (!article) return {};
  try {
    const parsed = JSON.parse(article.templateDataJson) as unknown;
    return parsed && typeof parsed === "object" ? (parsed as NewsTemplate) : {};
  } catch {
    return {};
  }
}

/** Only the fields that belong to the chosen type reach the API. */
function templateFor(
  postType: NewsPostType,
  galleryIds: string[],
  videoUrl: string,
  videoMediaId: string | null,
): Record<string, unknown> {
  if (postType === "GALLERY") return { imageMediaIds: galleryIds };
  if (postType === "VIDEO" || postType === "AUDIO") {
    if (videoMediaId) return { sourceType: "DSS_MEDIA", mediaId: videoMediaId };
    const url = videoUrl.trim();
    return url ? { sourceType: "EXTERNAL_URL", url } : {};
  }
  return {};
}

type AuthorOption = {
  id: string;
  username: string;
  displayName: string | null;
};

type NewsCategoryChoice = {
  id: string;
  name: string;
  allowedPostTypes: NewsPostType[];
};

/** What the viewer may do with planning and review; the server re-checks all of it. */
export type NewsEditorialAccessChoice = { canPublish: boolean; canReview: boolean };

export function NewsEditorWorkspace({
  article,
  categories = [],
  access = { canPublish: false, canReview: false },
}: {
  article?: EditableNewsArticle | null;
  categories?: ReadonlyArray<NewsCategoryChoice>;
  access?: NewsEditorialAccessChoice;
}) {
  const router = useRouter();
  const template = initialTemplate(article);
  const [title, setTitle] = useState(article?.title ?? "");
  // Existing articles keep a hand-edited slug; new ones follow the title.
  const [slugTouched, setSlugTouched] = useState(Boolean(article));
  const [slug, setSlug] = useState(article?.slug ?? "");
  const [shortText, setShortText] = useState(article?.shortText ?? "");
  const [shortDocument, setShortDocument] = useState<EditorDocument>(() =>
    initialShortDocument(article?.shortDocumentJson, article?.shortText ?? ""),
  );
  const [language, setLanguage] = useState(article?.language ?? "uk");
  const [postType, setPostType] = useState<NewsPostType>(
    article?.postType ?? "STANDARD",
  );
  const [visibility, setVisibility] = useState<NewsVisibility>(
    article?.visibility ?? "PUBLIC",
  );
  const [coverMediaId, setCoverMediaId] = useState<string | null>(
    article?.coverMediaId ?? null,
  );
  const [galleryIds, setGalleryIds] = useState<string[]>(
    (template.imageMediaIds ?? []).slice(0, GALLERY_LIMIT),
  );
  const [videoMediaId, setVideoMediaId] = useState<string | null>(
    template.sourceType === "DSS_MEDIA" ? (template.mediaId ?? null) : null,
  );
  const [videoUrl, setVideoUrl] = useState(
    template.sourceType === "EXTERNAL_URL" ? (template.url ?? "") : "",
  );
  const [source, setSource] = useState(template.source ?? "");
  const [contents, setContents] = useState<ContentsEntry[]>(template.toc ?? []);
  const [contentsNote, setContentsNote] = useState<string | null>(null);
  const [categoryId, setCategoryId] = useState(article?.categoryId ?? "");
  const [tagsText, setTagsText] = useState((article?.tagNames ?? []).join(", "));
  const allowedCategories = categories.filter((category) =>
    category.allowedPostTypes.includes(postType),
  );
  const [allowComments, setAllowComments] = useState(
    article?.allowComments ?? true,
  );
  const [authorQuery, setAuthorQuery] = useState("");
  const [authorOptions, setAuthorOptions] = useState<AuthorOption[]>([]);
  const [author, setAuthor] = useState<AuthorOption | null>(null);
  const [document, setDocument] = useState(() => initialDocument(article));
  // The headings the contents entries can point at, from the article as edited.
  const headingOptions = documentHeadings(
    JSON.stringify({ content: document.content }),
  );
  const [currentVersion, setCurrentVersion] = useState(
    article?.currentVersion ?? 1,
  );
  const [status, setStatus] = useState(article?.status ?? "DRAFT");
  const [reason, setReason] = useState("");
  // Defaults to the current moment; the planner may move it.
  const [scheduledFor, setScheduledFor] = useState(() =>
    toDateTimeInputValue(new Date()),
  );
  const [pinScope, setPinScope] = useState<NewsPinScope>("GLOBAL");
  const [pinCategoryId, setPinCategoryId] = useState("");
  const [pinExpiresAt, setPinExpiresAt] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const editable =
    !article || status === "DRAFT" || status === "CHANGES_REQUESTED";

  const changeTitle = (value: string) => {
    setTitle(value);
    if (!slugTouched) setSlug(slugifyNewsTitle(value));
  };

  const searchAuthors = async (value: string) => {
    setAuthorQuery(value);
    if (value.trim().length < 2) {
      setAuthorOptions([]);
      return;
    }
    const result = await searchMentionMembers(value.trim());
    setAuthorOptions(result.ok ? result.items : []);
  };

  /** Writes the form as a new version; throws with the server's reason. */
  const saveNow = async () => {
    const common = {
          postType,
          visibility,
          language,
          slug,
          title,
          shortText,
          shortDocumentJson: JSON.stringify(shortDocument),
          documentJson: JSON.stringify(document),
          templateDataJson: JSON.stringify({
            ...templateFor(postType, galleryIds, videoUrl, videoMediaId),
            ...(source.trim() ? { source: source.trim() } : {}),
            ...(contents.length ? { toc: contents } : {}),
          }),
          coverMediaId: coverMediaId ?? undefined,
          // Only publishers plan publication; undefined leaves the stored date alone.
          scheduledFor: !access.canPublish || status === "PUBLISHED"
            ? undefined
            : scheduledFor
              ? new Date(scheduledFor)
              : null,
          categoryId: categoryId || undefined,
          tagNames: parseTagInput(tagsText),
      allowComments,
    };
    const saved = article
      ? await saveDraft({
          ...common,
          articleId: article.id,
          baseVersion: currentVersion,
          changeSummary: reason || undefined,
        })
      : await createDraft({
          ...common,
          authorId: access.canPublish ? author?.id : undefined,
        });
    if (!saved) throw new Error("Не вдалося зберегти новину.");
    setCurrentVersion(saved.currentVersion);
    setStatus(saved.status);
    return saved;
  };

  const persist = () =>
    startTransition(async () => {
      try {
        const saved = await saveNow();
        setMessage("Збережено.");
        if (!article) router.replace(`/newsroom/${saved.id}`);
        else router.refresh();
      } catch (error) {
        setMessage(
          error instanceof Error ? error.message : "Не вдалося зберегти.",
        );
      }
    });

  /** Submission sends the form as it is now: pending edits are saved first. */
  const submitForReview = () => {
    if (!article) return;
    startTransition(async () => {
      try {
        if (editable) await saveNow();
        const updated = await runNewsWorkflow("submit", article.id, {
          reason,
        });
        if (updated) {
          setStatus(updated.status);
          setCurrentVersion(updated.currentVersion);
        }
        setMessage("Статус оновлено.");
        router.refresh();
      } catch (error) {
        setMessage(error instanceof Error ? error.message : "Дія недоступна.");
      }
    });
  };

  const workflow = (action: Parameters<typeof runNewsWorkflow>[0]) => {
    if (!article) return;
    startTransition(async () => {
      try {
        const updated = await runNewsWorkflow(action, article.id, {
          reason,
          scheduledFor: scheduledFor
            ? new Date(scheduledFor).toISOString()
            : undefined,
        });
        if (updated) {
          setStatus(updated.status);
          setCurrentVersion(updated.currentVersion);
        }
        setMessage("Статус оновлено.");
        router.refresh();
      } catch (error) {
        setMessage(error instanceof Error ? error.message : "Дія недоступна.");
      }
    });
  };

  const pin = (action: "set" | "remove") => {
    if (!article) return;
    startTransition(async () => {
      try {
        await manageNewsPin(action, article.id, {
          scope: pinScope,
          categoryId: pinScope === "CATEGORY" ? pinCategoryId : undefined,
          expiresAt: pinExpiresAt
            ? new Date(pinExpiresAt).toISOString()
            : undefined,
        });
        setMessage(
          action === "set" ? "Новину закріплено." : "Закріплення знято.",
        );
        router.refresh();
      } catch (error) {
        setMessage(error instanceof Error ? error.message : "Дія недоступна.");
      }
    });
  };

  const mediaLabel =
    postType === "GALLERY" || postType === "VIDEO" || postType === "AUDIO"
      ? "Прев'ю"
      : "Обкладинка";

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <DesignScope revision="kanagawa" className="bg-transparent">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link
            href="/newsroom"
            className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-link"
          >
            <ArrowLeft className="size-4" /> Newsroom
          </Link>
          <h1 className="mt-3 font-heading text-3xl font-semibold">
            {article ? "Редагування новини" : "Нова новина"}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {article ? (
            <Badge variant={editorialStatus(status).variant}>
              {editorialStatus(status).label} · v{currentVersion}
            </Badge>
          ) : (
            <Badge>Нова чернетка</Badge>
          )}
          <Button onClick={persist} disabled={pending || !editable}>
            {pending ? <LoaderCircle className="animate-spin" /> : <Save />}{" "}
            Зберегти
          </Button>
        </div>
      </header>
      </DesignScope>
      <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,1fr)_21rem]">
        <section aria-label="Редагування матеріалу" className="min-w-0 space-y-4 rounded-card border border-border bg-card p-4 sm:p-6">
          <DesignScope revision="kanagawa" className="space-y-4 bg-transparent">
          <div className="grid gap-4 md:grid-cols-2">
            <label className="block min-w-0 space-y-2 text-sm font-medium">
              Заголовок
              <Input
                value={title}
                onChange={(e) => changeTitle(e.target.value)}
                disabled={!editable}
              />
            </label>
            <label className="block min-w-0 space-y-2 text-sm font-medium">
              Slug
              <Input
                value={slug}
                onChange={(e) => {
                  setSlugTouched(true);
                  setSlug(e.target.value);
                }}
                disabled={!editable}
              />
              <span className="block text-xs font-normal text-muted-foreground">
                Створюється з заголовка. Можна змінити вручну.
              </span>
            </label>
          </div>
          <div className="min-w-0 space-y-2 text-sm font-medium">
            <span>Короткий текст</span>
            <DssEditor
              profile="NEWS"
              tools={SHORT_TEXT_TOOLS}
              initialDocument={shortDocument}
              editable={editable}
              onDocumentChange={(next) => {
                setShortDocument(next);
                setShortText(documentPlainText(next.content));
              }}
              ariaLabel="Редактор короткого тексту"
            />
            <span className="block text-xs font-normal text-muted-foreground">
              {shortText.length} з 500 символів. Коротке текстове вступне речення для списків.
            </span>
          </div>
          </DesignScope>
          <DssEditor
            profile="NEWS"
            permissions={["MEDIA_UPLOAD", "CONTENT_GATE_CONFIGURE"]}
            initialDocument={document}
            editable={editable}
            onDocumentChange={setDocument}
            ariaLabel="Редактор повної новини"
          />
        </section>
        <aside className="min-w-0">
          <DesignScope revision="kanagawa" className="space-y-4 bg-transparent">
          <section className="space-y-4 rounded-card border border-border bg-card p-5">
            <h2 className="font-heading text-xl font-semibold">Параметри</h2>
            {access.canPublish ? (
            <label className="block min-w-0 space-y-2 text-sm font-medium">
              Дата та час публікації
              <Input
                type="datetime-local"
                aria-label="Дата та час публікації"
                value={scheduledFor}
                onChange={(e) => setScheduledFor(e.target.value)}
                // A published article keeps its publication date.
                disabled={status === "PUBLISHED"}
              />
              <span className="block text-xs font-normal text-muted-foreground">
                За замовчуванням — зараз. Новина вийде у цей час після схвалення.
              </span>
            </label>
            ) : null}
            {!article && access.canPublish ? (
              <div className="space-y-2 text-sm font-medium">
                <label className="block min-w-0 space-y-2">
                  Автор публікації
                  <Input
                    value={authorQuery}
                    onChange={(e) => void searchAuthors(e.target.value)}
                    placeholder="Пошук користувача"
                    disabled={!editable}
                  />
                </label>
                {author ? (
                  <div className="flex flex-wrap items-center gap-2 text-xs font-normal">
                    <span>Обрано: {author.displayName || author.username}</span>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => setAuthor(null)}
                    >
                      <X className="size-4" /> Скинути
                    </Button>
                  </div>
                ) : (
                  <p className="text-xs font-normal text-muted-foreground">
                    За замовчуванням автор — ви.
                  </p>
                )}
                {authorOptions.length > 0 ? (
                  <ul className="max-h-48 space-y-1 overflow-auto rounded-md border border-border p-1">
                    {authorOptions.map((option) => (
                      <li key={option.id}>
                        <button
                          type="button"
                          className="w-full rounded px-2 py-1 text-left text-sm hover:bg-muted"
                          onClick={() => {
                            setAuthor(option);
                            setAuthorOptions([]);
                            setAuthorQuery("");
                          }}
                        >
                          {option.displayName || option.username}{" "}
                          <span className="text-xs text-muted-foreground">
                            @{option.username}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ) : null}
            <label className="block min-w-0 space-y-2 text-sm font-medium">
              Тип
              <NativeSelect
                className="h-9 w-full"
                value={postType}
                onChange={(e) => {
                  const next = e.target.value as NewsPostType;
                  setPostType(next);
                  // A category that rejects the new type cannot stay selected.
                  const stillAllowed = categories.some(
                    (category) =>
                      category.id === categoryId &&
                      category.allowedPostTypes.includes(next),
                  );
                  if (!stillAllowed) setCategoryId("");
                }}
                disabled={!editable}
              >
                {(Object.keys(POST_TYPE_LABELS) as NewsPostType[]).map(
                  (value) => (
                    <option key={value} value={value}>
                      {POST_TYPE_LABELS[value]}
                    </option>
                  ),
                )}
              </NativeSelect>
            </label>
            <label className="block min-w-0 space-y-2 text-sm font-medium">
              Видимість
              <NativeSelect
                className="h-9 w-full"
                value={visibility}
                onChange={(e) =>
                  setVisibility(e.target.value as NewsVisibility)
                }
                disabled={!editable}
              >
                <option>PUBLIC</option>
                <option>MEMBERS</option>
              </NativeSelect>
            </label>
            <label className="block min-w-0 space-y-2 text-sm font-medium">
              Мова
              <Input
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                disabled={!editable}
              />
            </label>
            <label className="block min-w-0 space-y-2 text-sm font-medium">
              Джерело
              <Input
                value={source}
                onChange={(e) => setSource(e.target.value)}
                disabled={!editable}
                maxLength={200}
                placeholder="Наприклад: ім'я агентства або посилання"
              />
            </label>
            <label className="flex items-center gap-2 text-sm font-medium">
              <Checkbox
                checked={allowComments}
                onChange={(e) => setAllowComments(e.target.checked)}
                disabled={!editable}
              />
              Дозволити коментарі
            </label>
            {!allowComments ? (
              <p className="text-xs text-muted-foreground">
                Коментарі вимкнено: новина доступна лише для читання.
              </p>
            ) : null}
          </section>
          <section className="space-y-4 rounded-card border border-border bg-card p-5">
            <h2 className="font-heading text-xl font-semibold">Категорія і теги</h2>
            <label className="block min-w-0 space-y-2 text-sm font-medium">
              Категорія
              <NativeSelect
                className="h-9 w-full"
                aria-label="Категорія"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                disabled={!editable}
              >
                <option value="">Без категорії</option>
                {allowedCategories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </NativeSelect>
              {categories.length === 0 ? (
                <span className="block text-xs font-normal text-muted-foreground">
                  Категорій ще немає.
                </span>
              ) : null}
            </label>
            <div className="space-y-2 text-sm font-medium">
              <label className="block min-w-0 space-y-2">
                Теги (через кому)
                <Input
                  value={tagsText}
                  onChange={(e) => setTagsText(e.target.value)}
                  disabled={!editable}
                  placeholder="політика, економіка"
                />
              </label>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={!editable}
                onClick={() =>
                  setTagsText(
                    parseTagInput(
                      [...parseTagInput(tagsText), ...suggestNewsTags(`${title} ${shortText}`)].join(
                        ", ",
                      ),
                    ).join(", "),
                  )
                }
              >
                Підібрати теги
              </Button>
              <span className="block text-xs font-normal text-muted-foreground">
                Можна ввести вручну або підібрати з заголовка й короткого тексту. До {NEWS_TAG_LIMIT} тегів.
              </span>
            </div>
          </section>
          <section className="space-y-4 rounded-card border border-border bg-card p-5">
            <h2 className="font-heading text-xl font-semibold">Зміст</h2>
            <p className="text-xs text-muted-foreground">
              Без своїх пунктів зміст будується з заголовків 2 і 3 рівня. Пункти
              можна назвати по-своєму і прив&apos;язати до заголовка.
            </p>
            {contents.map((entry, index) => (
              <div key={index} className="grid gap-2 md:grid-cols-[1fr_1fr_auto]">
                <Input
                  aria-label={`Назва пункту ${index + 1}`}
                  value={entry.title}
                  disabled={!editable}
                  onChange={(e) =>
                    setContents((current) =>
                      current.map((item, i) =>
                        i === index ? { ...item, title: e.target.value } : item,
                      ),
                    )
                  }
                />
                <NativeSelect
                  className="h-9 w-full"
                  aria-label={`Заголовок для пункту ${index + 1}`}
                  value={entry.target}
                  disabled={!editable}
                  onChange={(e) =>
                    setContents((current) =>
                      current.map((item, i) =>
                        i === index ? { ...item, target: e.target.value } : item,
                      ),
                    )
                  }
                >
                  <option value="">Оберіть заголовок</option>
                  {headingOptions.map((heading, i) => (
                    <option key={`${i}-${heading.title}`} value={heading.title}>
                      {heading.title}
                    </option>
                  ))}
                </NativeSelect>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={!editable}
                  onClick={() =>
                    setContents((current) => current.filter((_, i) => i !== index))
                  }
                >
                  <X className="size-4" />
                </Button>
              </div>
            ))}
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={!editable || contents.length >= CONTENTS_LIMIT}
                onClick={() =>
                  setContents((current) => [...current, { title: "", target: "" }])
                }
              >
                Додати пункт
              </Button>
              {contents.length ? (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={!editable}
                  onClick={() => {
                    setContents([]);
                    setContentsNote(
                      headingOptions.length
                        ? `Зміст переведено на автоматичний: ${headingOptions.length} заголовків.`
                        : "Зміст переведено на автоматичний, але в тексті ще немає заголовків 2 або 3 рівня.",
                    );
                  }}
                >
                  Автоматичний зміст
                </Button>
              ) : null}
            </div>
            {contentsNote ? (
              <p role="status" className="text-xs text-muted-foreground">
                {contentsNote}
              </p>
            ) : null}
            {contents.length === 0 ? (
              <ol className="list-decimal space-y-1 pl-5 text-sm text-muted-foreground">
                {headingOptions.length ? (
                  headingOptions.map((heading, i) => (
                    <li key={`auto-${i}-${heading.title}`}>{heading.title}</li>
                  ))
                ) : (
                  <li>Заголовків 2 або 3 рівня в тексті ще немає.</li>
                )}
              </ol>
            ) : null}
          </section>
          <section className="space-y-4 rounded-card border border-border bg-card p-5">
            <h2 className="font-heading text-xl font-semibold">Медіа</h2>
            <NewsImageField
              label={mediaLabel}
              mediaId={coverMediaId}
              onChange={setCoverMediaId}
              disabled={!editable}
              policy="news-cover"
              hint={
                postType === "STANDARD" || postType === "TEXT"
                  ? "Зображення для картки новини."
                  : "Зображення-прев'ю для картки й відео."
              }
            />
            {postType === "GALLERY" ? (
              <div className="space-y-3 text-sm font-medium">
                <span>
                  Фотографії ({galleryIds.length}/{GALLERY_LIMIT})
                </span>
                {galleryIds.length > 0 ? (
                  <ol className="space-y-1">
                    {galleryIds.map((id, index) => (
                      <li
                        key={id}
                        className="flex items-center justify-between gap-2 rounded border border-border px-2 py-1 text-xs font-normal"
                      >
                        <span>Фото {index + 1}</span>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={!editable}
                          onClick={() =>
                            setGalleryIds((current) =>
                              current.filter((item) => item !== id),
                            )
                          }
                        >
                          <X className="size-4" /> Прибрати
                        </Button>
                      </li>
                    ))}
                  </ol>
                ) : null}
                {galleryIds.length < GALLERY_LIMIT ? (
                  <NewsImageField
                    label="Додати фото"
                    mediaId={null}
                    disabled={!editable}
                    onChange={(id) => {
                      if (id) setGalleryIds((current) => [...current, id]);
                    }}
                  />
                ) : null}
              </div>
            ) : null}
            {postType === "VIDEO" ? (
              <NewsVideoField
                mediaId={videoMediaId}
                onChange={setVideoMediaId}
                disabled={!editable}
              />
            ) : null}
            {postType === "VIDEO" || postType === "AUDIO" ? (
              <label className="block min-w-0 space-y-2 text-sm font-medium">
                {postType === "VIDEO" ? "Посилання на відео" : "Посилання на аудіо"}
                <Input
                  type="url"
                  value={videoUrl}
                  onChange={(e) => setVideoUrl(e.target.value)}
                  disabled={!editable}
                  placeholder="https://"
                />
              </label>
            ) : null}
          </section>
          {article ? (
            <section className="space-y-3 rounded-card border border-border bg-card p-5">
              <h2 className="font-heading text-xl font-semibold">Редакційний workflow</h2>
              <Textarea
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                aria-label="Причина або примітка"
                placeholder="Причина або примітка"
              />
              <div className="flex flex-wrap gap-2">
                {editable ? (
                  <Button
                    size="sm"
                    onClick={submitForReview}
                    disabled={pending}
                  >
                    <Send /> На перевірку
                  </Button>
                ) : null}
                {status === "IN_REVIEW" && access.canReview ? (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => workflow("changes")}
                      disabled={pending}
                    >
                      Відхилити
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => workflow("approve")}
                      disabled={pending}
                    >
                      Схвалити
                    </Button>
                  </>
                ) : null}
                {status === "APPROVED" && access.canPublish ? (
                  <>
                    <Button
                      size="sm"
                      onClick={() => workflow("publish")}
                      disabled={pending}
                    >
                      Опублікувати
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => workflow("schedule")}
                      disabled={pending}
                    >
                      Запланувати
                    </Button>
                  </>
                ) : null}
                {status === "SCHEDULED" && access.canPublish ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => workflow("cancel")}
                    disabled={pending}
                  >
                    Скасувати план
                  </Button>
                ) : null}
              </div>
            </section>
          ) : null}
          {article && status === "PUBLISHED" && access.canPublish ? (
            <section className="space-y-3 rounded-card border border-border bg-card p-5">
              <h2 className="font-heading text-xl font-semibold">Закріплення</h2>
              <NativeSelect
                className="h-9 w-full"
                aria-label="Область закріплення"
                value={pinScope}
                onChange={(event) =>
                  setPinScope(event.target.value as NewsPinScope)
                }
              >
                <option value="GLOBAL">У всіх новинах</option>
                <option value="CATEGORY">У категорії</option>
              </NativeSelect>
              {pinScope === "CATEGORY" ? (
                <Input
                  value={pinCategoryId}
                  onChange={(event) => setPinCategoryId(event.target.value)}
                  aria-label="UUID категорії"
                  placeholder="UUID категорії"
                />
              ) : null}
              <label className="block space-y-2 text-sm text-foreground">
                Закріпити до (необовʼязково)
                <Input
                  type="datetime-local"
                  value={pinExpiresAt}
                  onChange={(event) => setPinExpiresAt(event.target.value)}
                />
              </label>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" onClick={() => pin("set")} disabled={pending}>
                  Закріпити
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => pin("remove")}
                  disabled={pending}
                >
                  Зняти
                </Button>
              </div>
            </section>
          ) : null}
          {message ? (
            <Alert role="status">{message}</Alert>
          ) : null}
          </DesignScope>
        </aside>
      </div>
    </div>
  );
}
