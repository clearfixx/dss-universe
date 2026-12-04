"use client";

/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Command Deck
 * 📄 File: apps/web/src/features/command-deck/news-categories-manager.tsx
 *
 * 🎯 Purpose:
 * Command Deck › Новини › Категорії: the two-level category tree with News
 * counters and the category editor (general, access, SEO, banner, switches).
 *
 * ⚠️ Important:
 * The server decides access and hierarchy; the form only checks input early.
 * A child keeps its own settings. Limits it inherits from its parent are shown
 * as notices and are never copied into the child.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { FolderTree, Newspaper, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { NewsImageField } from "@/features/newsroom/news-image-field";
import type { NewsCategoryInput, NewsPostType } from "@/gql/graphql";

import { Card, Tabs, Toggle, field } from "./community-hub-admin-kit";
import { saveNewsCategory } from "./news-categories-actions";
import {
  NEWS_POST_TYPES,
  categoryFormFrom,
  categoryInputFrom,
  categoryTree,
  emptyCategoryForm,
  inheritedLimitNotices,
  newsCountLabel,
  validateCategoryForm,
  type CategoryForm,
  type CategoryFormErrors,
  type ManagedNewsCategory,
} from "./news-categories-model";
import { NewsCategoryIconField } from "./news-category-icon-field";

export type AudienceOption = Readonly<{ key: string; label: string }>;

const TABS = [
  { id: "general", label: "Основне" },
  { id: "access", label: "Доступ" },
  { id: "seo", label: "SEO" },
  { id: "banner", label: "Банер" },
  { id: "switches", label: "Перемикачі" },
] as const;
type TabId = (typeof TABS)[number]["id"];

type Editing =
  | { mode: "create"; parentId: string | null }
  | { mode: "edit"; category: ManagedNewsCategory };

export function NewsCategoriesManager({
  categories,
  audience,
}: {
  categories: readonly ManagedNewsCategory[];
  audience: Readonly<{
    roles: readonly AudienceOption[];
    groups: readonly AudienceOption[];
  }>;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState<Editing | null>(null);
  const [tab, setTab] = useState<TabId>("general");
  const [form, setForm] = useState<CategoryForm | null>(null);
  const [errors, setErrors] = useState<CategoryFormErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [initialSnapshot, setInitialSnapshot] = useState<string | null>(null);
  const [leaving, setLeaving] = useState<(() => void) | null>(null);

  const tree = useMemo(() => categoryTree(categories), [categories]);
  const editingId = editing?.mode === "edit" ? editing.category.id : null;
  const editingCategory = editing?.mode === "edit" ? editing.category : null;
  const hasChildren = (editingCategory?.childCount ?? 0) > 0;

  // Groups and roles come from the API; a stored key the API no longer lists stays visible, marked.
  const audienceOptions = useMemo(() => {
    const known = [...audience.roles, ...audience.groups];
    const keys = new Set(known.map(({ key }) => key));
    const stale = (editingCategory?.audienceKeys ?? [])
      .filter((key) => !keys.has(key))
      .map((key) => ({ key, label: `${key} (недоступна)` }));
    return [...known, ...stale];
  }, [audience, editingCategory]);

  // The notices follow the form: a new parent or a changed own access updates them at once.
  const formParent = form?.parentId
    ? categories.find(({ id }) => id === form.parentId)
    : undefined;
  const inherited = form
    ? inheritedLimitNotices(
        {
          parentId: form.parentId || null,
          accessMode: form.restricted ? "RESTRICTED" : "PUBLIC",
        },
        formParent,
      )
    : [];
  const dirty =
    form !== null &&
    initialSnapshot !== null &&
    JSON.stringify(form) !== initialSnapshot;

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  // Internal navigation (client links such as the Command Deck sidebar) asks first too.
  useEffect(() => {
    if (!dirty) return;
    const guardLinks = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const target = event.target instanceof Element ? event.target : null;
      const anchor = target?.closest("a[href]");
      if (!anchor || anchor.getAttribute("target") === "_blank") return;
      const href = anchor.getAttribute("href") ?? "";
      if (!href.startsWith("/") || href.startsWith("//")) return;
      event.preventDefault();
      event.stopPropagation();
      setLeaving(() => () => router.push(href));
    };
    document.addEventListener("click", guardLinks, true);
    return () => document.removeEventListener("click", guardLinks, true);
  }, [dirty, router]);

  function open(next: Editing) {
    const nextForm =
      next.mode === "create"
        ? emptyCategoryForm(next.parentId)
        : categoryFormFrom(next.category);
    setEditing(next);
    setForm(nextForm);
    setInitialSnapshot(JSON.stringify(nextForm));
    setTab("general");
    setErrors({});
    setServerError(null);
  }

  // Any change of the open category goes through here: unsaved edits ask first, and
  // nothing changes while a save is running.
  function requestChange(action: () => void) {
    if (pending) return;
    if (dirty) setLeaving(() => action);
    else action();
  }

  function discardAndLeave() {
    const next = leaving;
    setLeaving(null);
    next?.();
  }

  function close() {
    setEditing(null);
    setForm(null);
    setInitialSnapshot(null);
    setErrors({});
    setServerError(null);
  }

  function update<K extends keyof CategoryForm>(key: K, value: CategoryForm[K]) {
    setForm((current) => (current ? { ...current, [key]: value } : current));
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!form || !editing) return;
    const found = validateCategoryForm(form, { categories, editingId });
    setErrors(found);
    setServerError(null);
    if (Object.keys(found).length > 0) {
      // Move to the first tab that holds an invalid field.
      const firstTab = TAB_OF_FIELD.find((entry) => found[entry.field]);
      if (firstTab) setTab(firstTab.tab);
      return;
    }
    const input: NewsCategoryInput = categoryInputFrom(form);
    start(async () => {
      const result = await saveNewsCategory(editingId, input);
      if (!result.ok) {
        setServerError(result.error.message);
        return;
      }
      close();
      router.refresh();
    });
  }

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Категорії новин</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Дві рівні: категорія та підкатегорії. Вимкнена категорія видима лише
            адміністраторам, для інших її новини дають 404.
          </p>
        </div>
        <Button type="button" disabled={pending} onClick={() => requestChange(() => open({ mode: "create", parentId: null }))}>
          <Plus className="size-4" aria-hidden="true" /> Нова категорія
        </Button>
      </header>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_28rem]">
        <Card
          title={`Категорії (${categories.length})`}
          icon={<FolderTree className="size-4 text-link" aria-hidden="true" />}
        >
          {categories.length === 0 ? (
            <div className="space-y-2 py-4 text-sm">
              <p>Категорій ще немає.</p>
              <p className="text-muted-foreground">
                Створіть першу категорію, щоб розподіляти новини за розділами.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {tree.roots.map((root) => (
                <li key={root.id} className="py-3">
                  <CategoryRow
                    category={root}
                    onEdit={() => requestChange(() => open({ mode: "edit", category: root }))}
                    onAddChild={() => requestChange(() => open({ mode: "create", parentId: root.id }))}
                    selected={editingId === root.id}
                    disabled={pending}
                  />
                  {tree.childrenOf(root.id).length > 0 ? (
                    <ul className="mt-2 space-y-1 border-l border-border pl-5">
                      {tree.childrenOf(root.id).map((child) => (
                        <li key={child.id} className="py-2">
                          <CategoryRow
                            category={child}
                            onEdit={() => requestChange(() => open({ mode: "edit", category: child }))}
                            selected={editingId === child.id}
                    disabled={pending}
                          />
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </Card>

        {editing && form ? (
          <Card
            title={
              editing.mode === "create"
                ? "Нова категорія"
                : `Редагування: ${editingCategory?.name ?? ""}`
            }
            icon={<Newspaper className="size-4 text-link" aria-hidden="true" />}
          >
            <form onSubmit={submit} noValidate className="space-y-4">
              {inherited.length > 0 ? (
                <ul role="note" className="space-y-1 rounded-md border border-border bg-secondary p-3 text-xs">
                  {inherited.map((note) => (
                    <li key={note}>{note}</li>
                  ))}
                </ul>
              ) : null}

              <Tabs tabs={TABS} active={tab} onChange={setTab} />

              {tab === "general" ? (
                <div className="space-y-3">
                  <TextField label="Назва" error={errors.name}>
                    <input
                      className={field}
                      maxLength={80}
                      value={form.name}
                      aria-invalid={Boolean(errors.name)}
                      onChange={(e) => update("name", e.target.value)}
                    />
                  </TextField>
                  <TextField label="Slug (URL)" error={errors.slug}>
                    <input
                      className={field}
                      maxLength={80}
                      value={form.slug}
                      aria-invalid={Boolean(errors.slug)}
                      onChange={(e) => update("slug", e.target.value)}
                    />
                  </TextField>
                  <TextField
                    label="Батьківська категорія"
                    error={errors.parentId}
                    hint={hasChildren ? "Категорія з підкатегоріями не може стати підкатегорією." : undefined}
                  >
                    <select
                      className={field}
                      value={form.parentId}
                      disabled={hasChildren}
                      onChange={(e) => update("parentId", e.target.value)}
                    >
                      <option value="">Немає (верхній рівень)</option>
                      {tree.roots
                        .filter((root) => root.id !== editingId)
                        .map((root) => (
                          <option key={root.id} value={root.id}>
                            {root.name}
                          </option>
                        ))}
                    </select>
                  </TextField>
                  <TextField label="Опис" error={errors.description}>
                    <textarea
                      className={`${field} h-24 py-2`}
                      maxLength={500}
                      value={form.description}
                      onChange={(e) => update("description", e.target.value)}
                    />
                  </TextField>
                  <div className="space-y-1 text-sm">
                    <span>Іконка</span>
                    <NewsCategoryIconField
                      value={form.icon}
                      onChange={(name) => update("icon", name)}
                      error={errors.icon}
                    />
                  </div>
                  <TextField label="Порядок" error={errors.sortOrder}>
                    <input
                      className={field}
                      type="number"
                      min={0}
                      max={10000}
                      value={form.sortOrder}
                      onChange={(e) => update("sortOrder", e.target.value)}
                    />
                  </TextField>
                  <fieldset className="space-y-1 text-sm">
                    <legend className="mb-1">Дозволені типи новин</legend>
                    {NEWS_POST_TYPES.map(({ id, label }) => (
                      <label key={id} className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={form.postTypes.includes(id)}
                          onChange={(e) =>
                            update(
                              "postTypes",
                              e.target.checked
                                ? [...form.postTypes, id]
                                : form.postTypes.filter((t) => t !== id),
                            )
                          }
                        />
                        {label}
                      </label>
                    ))}
                    {errors.postTypes ? (
                      <p role="alert" className="text-xs text-danger">{errors.postTypes}</p>
                    ) : null}
                  </fieldset>
                </div>
              ) : null}

              {tab === "access" ? (
                <div className="space-y-3 text-sm">
                  <label className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="access"
                      checked={!form.restricted}
                      onChange={() => update("restricted", false)}
                    />
                    Видима всім (з урахуванням вимкнення)
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="access"
                      checked={form.restricted}
                      onChange={() => update("restricted", true)}
                    />
                    Лише вибраним групам користувачів
                  </label>
                  {form.restricted ? (
                    <fieldset className="ml-6 space-y-2">
                      <legend className="sr-only">Групи доступу</legend>
                      {audienceOptions.length === 0 ? (
                        <p className="text-muted-foreground">Ролей і груп ще немає.</p>
                      ) : null}
                      {audienceOptions.map(({ key, label }) => (
                        <label key={key} className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={form.audienceKeys.includes(key)}
                            onChange={(e) =>
                              update(
                                "audienceKeys",
                                e.target.checked
                                  ? [...form.audienceKeys, key]
                                  : form.audienceKeys.filter((k) => k !== key),
                              )
                            }
                          />
                          {label}
                          <span className="text-xs text-muted-foreground">{key}</span>
                        </label>
                      ))}
                      {errors.audienceKeys ? (
                        <p role="alert" className="text-xs text-danger">{errors.audienceKeys}</p>
                      ) : null}
                      <p className="text-xs text-muted-foreground">
                        Адміністратори бачать вимкнені та закриті категорії завжди.
                      </p>
                    </fieldset>
                  ) : null}
                </div>
              ) : null}

              {tab === "seo" ? (
                <div className="space-y-3">
                  <TextField label={`Meta title (${form.seoTitle.length}/70)`} error={errors.seoTitle}>
                    <input className={field} maxLength={70} value={form.seoTitle} onChange={(e) => update("seoTitle", e.target.value)} />
                  </TextField>
                  <TextField label={`Meta description (${form.seoDescription.length}/180)`} error={errors.seoDescription}>
                    <textarea className={`${field} h-20 py-2`} maxLength={180} value={form.seoDescription} onChange={(e) => update("seoDescription", e.target.value)} />
                  </TextField>
                  <TextField label="Meta keywords (через кому)" error={errors.seoKeywords}>
                    <input className={field} maxLength={255} value={form.seoKeywords} onChange={(e) => update("seoKeywords", e.target.value)} />
                  </TextField>
                  <TextField label="OG title" error={errors.ogTitle}>
                    <input className={field} maxLength={95} value={form.ogTitle} onChange={(e) => update("ogTitle", e.target.value)} />
                  </TextField>
                  <TextField label="OG description" error={errors.ogDescription}>
                    <textarea className={`${field} h-20 py-2`} maxLength={200} value={form.ogDescription} onChange={(e) => update("ogDescription", e.target.value)} />
                  </TextField>
                  <NewsImageField
                    label="OG-зображення"
                    mediaId={form.ogImageMediaId}
                    onChange={(id) => update("ogImageMediaId", id)}
                    disabled={pending}
                  />
                </div>
              ) : null}

              {tab === "banner" ? (
                <NewsImageField
                  label="Банер категорії"
                  mediaId={form.bannerMediaId}
                  onChange={(id) => update("bannerMediaId", id)}
                  disabled={pending}
                />
              ) : null}

              {tab === "switches" ? (
                <div className="divide-y divide-border">
                  <Toggle checked={form.active} onChange={(v) => update("active", v)} label="Категорія видима" hint="Вимкнено: контент бачать лише адміністратори, для інших 404." disabled={pending} />
                  <Toggle checked={form.allowComments} onChange={(v) => update("allowComments", v)} label="Коментарі в новинах" hint="Вимкнення діє на всі новини категорії." disabled={pending} />
                  <Toggle checked={form.allowRating} onChange={(v) => update("allowRating", v)} label="Рейтинг новин" hint="Вимкнення забороняє оцінювати новини категорії." disabled={pending} />
                  <Toggle checked={!form.searchable} onChange={(v) => update("searchable", !v)} label="Виключити з пошуку на сайті" hint="Корисно для категорій, доступних лише деяким групам." disabled={pending} />
                  <Toggle checked={!form.allowIndexing} onChange={(v) => update("allowIndexing", !v)} label="Заборонити індексацію пошуковими системами" hint="Сторінки отримають noindex." disabled={pending} />
                </div>
              ) : null}

              {serverError ? (
                <p role="alert" className="text-sm text-danger">
                  {serverError}
                </p>
              ) : null}

              <div className="flex items-center justify-end gap-2 pt-2">
                <Button type="button" variant="ghost" onClick={() => requestChange(close)} disabled={pending}>
                  Скасувати
                </Button>
                <Button type="submit" disabled={pending} aria-busy={pending}>
                  {pending ? "Збереження…" : "Зберегти"}
                </Button>
              </div>
            </form>
          </Card>
        ) : null}
      </div>
      <Dialog open={leaving !== null} onOpenChange={(open) => !open && setLeaving(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Відкинути незбережені зміни?</DialogTitle>
            <DialogDescription>
              Зміни в поточній категорії ще не збережено. Якщо продовжити, вони буде втрачено.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => setLeaving(null)}>
              Продовжити редагування
            </Button>
            <Button type="button" variant="destructive" onClick={discardAndLeave}>
              Відкинути зміни
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

const TAB_OF_FIELD: ReadonlyArray<{ field: keyof CategoryFormErrors; tab: TabId }> = [
  { field: "name", tab: "general" },
  { field: "slug", tab: "general" },
  { field: "parentId", tab: "general" },
  { field: "description", tab: "general" },
  { field: "icon", tab: "general" },
  { field: "sortOrder", tab: "general" },
  { field: "postTypes", tab: "general" },
  { field: "audienceKeys", tab: "access" },
  { field: "seoTitle", tab: "seo" },
  { field: "seoDescription", tab: "seo" },
  { field: "seoKeywords", tab: "seo" },
  { field: "ogTitle", tab: "seo" },
  { field: "ogDescription", tab: "seo" },
];

function TextField({
  label,
  error,
  hint,
  children,
}: {
  label: string;
  error?: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block space-y-1 text-sm">
      <span>{label}</span>
      {children}
      {hint ? <span className="block text-xs text-muted-foreground">{hint}</span> : null}
      {error ? (
        <span role="alert" className="block text-xs text-danger">
          {error}
        </span>
      ) : null}
    </label>
  );
}

function CategoryRow({
  category,
  onEdit,
  onAddChild,
  selected,
  disabled,
}: {
  category: ManagedNewsCategory;
  onEdit: () => void;
  onAddChild?: () => void;
  selected: boolean;
  disabled: boolean;
}) {
  const badges: string[] = [];
  if (!category.switches.active) badges.push("Вимкнена");
  if (category.accessMode === "RESTRICTED") badges.push("За групами");
  if (!category.switches.searchable) badges.push("Не в пошуку");
  if (!category.switches.allowIndexing) badges.push("noindex");
  if (!category.switches.allowComments) badges.push("Без коментарів");
  if (!category.switches.allowRating) badges.push("Без рейтингу");

  return (
    <div className={`flex flex-wrap items-center gap-3 rounded-md px-2 py-1 ${selected ? "bg-secondary" : ""}`}>
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{category.name}</p>
        <p className="text-xs text-muted-foreground">/{category.slug}</p>
        {badges.length > 0 ? (
          <p className="mt-1 flex flex-wrap gap-1.5 text-xs text-muted-foreground">
            {badges.map((badge) => (
              <span key={badge} className="rounded border border-border px-1.5 py-0.5">{badge}</span>
            ))}
          </p>
        ) : null}
      </div>
      <span className="text-sm tabular-nums text-muted-foreground">{newsCountLabel(category)}</span>
      <div className="flex gap-3 text-sm">
        <button type="button" onClick={onEdit} disabled={disabled} className="text-link hover:underline disabled:opacity-50">
          Редагувати
        </button>
        {onAddChild ? (
          <button type="button" onClick={onAddChild} disabled={disabled} className="text-link hover:underline disabled:opacity-50">
            + Підкатегорія
          </button>
        ) : null}
      </div>
    </div>
  );
}

// Keeps NewsPostType in the import graph for the type-only post-type list.
export type { NewsPostType };
