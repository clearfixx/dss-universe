"use client";

/**
 * Localization Center prototype (LOC-04D). A Command Deck administration screen
 * composed from shared UI only. Every action is a local simulation: nothing is
 * sent to the API, nothing is persisted, and the fixtures never leave this file's
 * module. The production screen is a separate package after the owner approves
 * this prototype.
 */
import { useMemo, useState, type ReactNode } from "react";
import {
  Bot,
  CircleCheck,
  Clock,
  KeyRound,
  Languages,
  Lock,
  Sparkles,
  SlidersHorizontal,
} from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/feedback";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import {
  EmptyState,
  EmptyStateDescription,
  EmptyStateTitle,
  ErrorState,
  LoadingState,
  Skeleton,
} from "@/components/ui/feedback";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableEmpty,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";

import type { PrototypeProps } from "../types";
import {
  ACTIVITY_PERIODS,
  activityDemo,
  CATALOG_VERSION,
  HISTORY,
  KEYS,
  LANGUAGES,
  USAGE_DEMO,
} from "./fixtures";
import {
  PAGE_SIZE,
  activationDecision,
  analyzeIcu,
  coverageOf,
  DEFAULT_FILTER,
  filterKeys,
  missingArguments,
  pageOf,
  previewMessage,
  saveDecision,
  setupFor,
  sourceEditable,
  translationStatus,
  validateKeyName,
  validateLanguageCode,
  type HistoryEntry,
  type KeyRecord,
  type LanguageRecord,
  type ScreenMode,
  type Tab,
  type TranslationFilter,
} from "./model";

type DialogId =
  | "create-language"
  | "rename-language"
  | "dependencies"
  | "create-key"
  | "edit-source"
  | "delete-key"
  | "remove-translation"
  | null;
type Pending = { kind: "key"; key: string } | { kind: "tab"; tab: Tab } | null;

const TAB_LABELS: Record<Tab, string> = {
  overview: "Огляд",
  languages: "Мови",
  translations: "Переклади",
  registry: "Реєстр ключів",
  history: "Історія змін",
};

const STATUS_LABEL = {
  FRESH: "Актуальний",
  STALE: "Застарілий",
  MISSING: "Відсутній",
} as const;
const STATUS_VARIANT = {
  FRESH: "success",
  STALE: "warning",
  MISSING: "secondary",
} as const;

/** Sample values for previews; only the names a message asks for are used. */
const SAMPLE_VALUES: Record<string, number | string> = {
  count: 3,
  total: 1234,
  role: "admin",
  name: "Олена М.",
  minutes: 5,
  time: "18:20",
};

/** Dependencies of a language as the API reports them (fixture values for this prototype). */
function dependenciesOf(code: string, keys: readonly KeyRecord[]) {
  const translations = keys.filter((key) => key.translations[code]).length;
  return [
    {
      category: "Переклади",
      model: "LocalizationTranslation",
      count: translations,
    },
    {
      category: "Новинні матеріали",
      model: "News.language",
      count: code === "uk" ? 128 : 0,
    },
    { category: "Посилання на мову", model: "Sitemap / canonical", count: 0 },
  ];
}

export default function LocalizationCenterPrototype({
  scenario,
}: PrototypeProps) {
  return <LocalizationCenterScreen key={scenario} scenario={scenario} />;
}

function LocalizationCenterScreen({ scenario }: { scenario: string }) {
  const setup = setupFor(scenario);

  const [tab, setTab] = useState<Tab>(setup.tab);
  const [mode, setMode] = useState<ScreenMode>(setup.mode);
  const [languages, setLanguages] = useState<LanguageRecord[]>(() => [
    ...LANGUAGES,
  ]);
  const [keys, setKeys] = useState<KeyRecord[]>(() => [...KEYS]);
  const [history, setHistory] = useState<HistoryEntry[]>(() => [...HISTORY]);
  const [version, setVersion] = useState(CATALOG_VERSION);
  const [filter, setFilter] = useState<TranslationFilter>(() => ({
    ...DEFAULT_FILTER,
    locale: setup.locale,
    ...setup.filter,
  }));
  const [page, setPage] = useState(1);

  const [editKey, setEditKey] = useState<string | null>(setup.editKey);
  const [loadedRevision, setLoadedRevision] = useState<number>(
    () => keys.find((key) => key.key === setup.editKey)?.revision ?? 0,
  );
  const [draft, setDraft] = useState<string>(() => {
    if (setup.draft !== null) return setup.draft;
    return (
      keys.find((key) => key.key === setup.editKey)?.translations[setup.locale]
        ?.value ?? ""
    );
  });
  const [conflict, setConflict] = useState(setup.conflict);
  const [notice, setNotice] = useState<string | null>(setup.notice);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  const [dialog, setDialog] = useState<DialogId>(
    setup.dialog === "create-language" ||
      setup.dialog === "rename-language" ||
      setup.dialog === "dependencies" ||
      setup.dialog === "create-key"
      ? setup.dialog
      : null,
  );
  const [dialogLanguage, setDialogLanguage] = useState<string | null>(
    setup.dialogLanguage,
  );
  const [pending, setPending] = useState<Pending>(null);
  // Key targeted by registry dialogs; kept apart from the editor selection.
  const [actionKey, setActionKey] = useState<string | null>(null);
  const actionRecord = keys.find((key) => key.key === actionKey) ?? null;

  // Form drafts for dialogs (local, simulated).
  const [newLanguageCode, setNewLanguageCode] = useState("");
  const [newLanguageName, setNewLanguageName] = useState("");
  const [renameValue, setRenameValue] = useState("");
  const [newKeyName, setNewKeyName] = useState("");
  const [newKeySource, setNewKeySource] = useState("");
  const [newKeyContext, setNewKeyContext] = useState("");
  const [sourceDraft, setSourceDraft] = useState("");

  const selectedKeyRecord = keys.find((key) => key.key === editKey) ?? null;
  const currentValue =
    selectedKeyRecord?.translations[filter.locale]?.value ?? "";
  const isDirty = selectedKeyRecord !== null && draft !== currentValue;

  const icu = analyzeIcu(draft);
  const missing = selectedKeyRecord
    ? missingArguments(selectedKeyRecord.sourceUk, draft)
    : [];
  const draftValid = icu.ok && missing.length === 0;
  const draftError = !icu.ok
    ? icu.error
    : missing.length > 0
      ? `Відсутні обов'язкові змінні: ${missing.map((name) => `{${name}}`).join(", ")}.`
      : null;

  const scenarioEmpty = mode === "empty";
  const visibleKeys = scenarioEmpty ? [] : keys;
  const filtered = filterKeys(visibleKeys, filter);
  const paged = pageOf(filtered, page);
  const namespaces = Array.from(
    new Set(keys.map((key) => key.namespace)),
  ).sort();

  /* ------------------------------------------------------------ actions */

  function requestKey(key: string) {
    if (isDirty && key !== editKey) setPending({ kind: "key", key });
    else loadKey(key);
  }

  function loadKey(key: string) {
    const record = keys.find((item) => item.key === key);
    setEditKey(key);
    setLoadedRevision(record?.revision ?? 0);
    setDraft(record?.translations[filter.locale]?.value ?? "");
    setConflict(false);
    setSaveMessage(null);
  }

  function requestTab(next: Tab) {
    if (next === tab) return;
    if (isDirty && tab === "translations")
      setPending({ kind: "tab", tab: next });
    else setTab(next);
  }

  function applyPending() {
    const action = pending;
    setPending(null);
    if (!action) return;
    if (action.kind === "key") loadKey(action.key);
    else setTab(action.tab);
  }

  function discardAndContinue() {
    if (selectedKeyRecord) setDraft(currentValue);
    applyPending();
  }

  function commit() {
    if (!selectedKeyRecord) return;
    const stored = selectedKeyRecord.revision;
    setKeys((previous) =>
      previous.map((key) =>
        key.key === selectedKeyRecord.key
          ? {
              ...key,
              revision: stored + 1,
              updatedAt: "щойно",
              translations: {
                ...key.translations,
                [filter.locale]: {
                  value: draft,
                  sourceVersion: key.sourceVersion,
                  updatedBy: "Ви (симуляція)",
                  updatedAt: "щойно",
                },
              },
            }
          : key,
      ),
    );
    setLoadedRevision(stored + 1);
    setHistory((previous) => [
      {
        id: `sim-${previous.length + 1}`,
        createdAt: "щойно",
        actor: "Ви (симуляція)",
        keyCode: selectedKeyRecord.key,
        languageCode: filter.locale,
        action: "SAVE",
        previousValue: currentValue || null,
        newValue: draft,
        result: "SUCCESS",
      },
      ...previous,
    ]);
    setVersion((value) => value + 1);
    setConflict(false);
    setSaveMessage(
      "Переклад збережено (симуляція). Версія каталогу змінилася.",
    );
  }

  function save() {
    if (!selectedKeyRecord) return;
    const decision = saveDecision(
      loadedRevision,
      selectedKeyRecord.revision,
      draft,
      currentValue,
      draftValid,
    );
    if (decision.ok) commit();
    else if (decision.reason === "CONFLICT") setConflict(true);
    else if (decision.reason === "NO_CHANGE") setSaveMessage("Змін немає.");
  }

  function reloadStoredVersion() {
    if (!selectedKeyRecord) return;
    setDraft(currentValue);
    setLoadedRevision(selectedKeyRecord.revision);
    setConflict(false);
  }

  function keepMyVersion() {
    if (!selectedKeyRecord) return;
    const stored = selectedKeyRecord.revision;
    setLoadedRevision(stored);
    setConflict(false);
    commit();
  }

  function simulateOtherAdmin() {
    if (!selectedKeyRecord) return;
    setKeys((previous) =>
      previous.map((key) =>
        key.key === selectedKeyRecord.key
          ? { ...key, revision: key.revision + 1 }
          : key,
      ),
    );
    setNotice(
      "Інший адміністратор змінив цей ключ (симуляція). Збереження поточного чернетки тепер дасть конфлікт.",
    );
  }

  function removeTranslation() {
    if (!selectedKeyRecord) return;
    setKeys((previous) =>
      previous.map((key) => {
        if (key.key !== selectedKeyRecord.key) return key;
        const translations = { ...key.translations };
        delete translations[filter.locale];
        return { ...key, revision: key.revision + 1, translations };
      }),
    );
    setHistory((previous) => [
      {
        id: `sim-${previous.length + 1}`,
        createdAt: "щойно",
        actor: "Ви (симуляція)",
        keyCode: selectedKeyRecord.key,
        languageCode: filter.locale,
        action: "REMOVE",
        previousValue: currentValue || null,
        newValue: null,
        result: "SUCCESS",
      },
      ...previous,
    ]);
    setDraft("");
    setLoadedRevision(selectedKeyRecord.revision + 1);
    setDialog(null);
    setSaveMessage(
      "Переклад видалено (симуляція). Значення буде показано українською.",
    );
  }

  function setLanguageActive(language: LanguageRecord, target: boolean) {
    const decision = activationDecision(language, target);
    if (!decision.allowed) {
      if (decision.reason === "PRIMARY")
        setNotice(
          "Українську мову не можна вимкнути: вона основна і завжди активна.",
        );
      else if (decision.reason === "NON_UK_BLOCKED")
        setNotice(
          `Активація мови «${language.code}» заблокована: production-шлюз дозволяє активувати лише українську.`,
        );
      return;
    }
    setLanguages((previous) =>
      previous.map((item) =>
        item.code === language.code ? { ...item, isActive: target } : item,
      ),
    );
    setNotice(`Мову «${language.code}» вимкнено (симуляція).`);
  }

  function createLanguage() {
    const error = validateLanguageCode(newLanguageCode, languages);
    if (error || !newLanguageName.trim()) return;
    const code = newLanguageCode.trim();
    setLanguages((previous) => [
      ...previous,
      {
        code,
        name: newLanguageName.trim(),
        isActive: false,
        isPrimary: false,
        createdAt: "щойно",
        updatedAt: "щойно",
      },
    ]);
    setNotice(
      `Мову «${code}» створено неактивною (симуляція). Переклади можна заповнювати до відкриття для відвідувачів.`,
    );
    setNewLanguageCode("");
    setNewLanguageName("");
    setDialog(null);
  }

  function renameLanguage() {
    if (!dialogLanguage || !renameValue.trim()) return;
    setLanguages((previous) =>
      previous.map((item) =>
        item.code === dialogLanguage
          ? { ...item, name: renameValue.trim(), updatedAt: "щойно" }
          : item,
      ),
    );
    setNotice("Назву мови змінено (симуляція).");
    setDialog(null);
  }

  function createKey() {
    const error =
      validateKeyName(newKeyName, keys) ??
      (analyzeIcu(newKeySource).ok
        ? null
        : "Перевірте синтаксис українського тексту.");
    if (error || !newKeySource.trim()) return;
    const name = newKeyName.trim();
    setKeys((previous) => [
      ...previous,
      {
        key: name,
        namespace: name.split(".")[0]!,
        origin: "CUSTOM",
        sourceUk: newKeySource.trim(),
        sourceVersion: 1,
        context: newKeyContext.trim() || null,
        retiredAt: null,
        updatedAt: "щойно",
        revision: 1,
        translations: {},
      },
    ]);
    setNotice(
      `Ключ «${name}» створено (симуляція). Код сайту його ще не використовує.`,
    );
    setNewKeyName("");
    setNewKeySource("");
    setNewKeyContext("");
    setDialog(null);
  }

  function saveSource() {
    const target = actionRecord;
    if (!target || !sourceEditable(target) || !analyzeIcu(sourceDraft).ok)
      return;
    setKeys((previous) =>
      previous.map((key) =>
        key.key === target.key
          ? {
              ...key,
              sourceUk: sourceDraft.trim(),
              sourceVersion: key.sourceVersion + 1,
              revision: key.revision + 1,
            }
          : key,
      ),
    );
    setHistory((previous) => [
      {
        id: `sim-${previous.length + 1}`,
        createdAt: "щойно",
        actor: "Ви (симуляція)",
        keyCode: target.key,
        languageCode: "uk",
        action: "UPDATE_SOURCE",
        previousValue: target.sourceUk,
        newValue: sourceDraft.trim(),
        result: "SUCCESS",
      },
      ...previous,
    ]);
    setNotice(
      "Джерело ключа змінено (симуляція). Застарілі переклади позначено як застарілі.",
    );
    setDialog(null);
  }

  function deleteCustomKey() {
    const target = actionRecord;
    if (!target || target.origin !== "CUSTOM") return;
    setKeys((previous) => previous.filter((key) => key.key !== target.key));
    if (editKey === target.key) setEditKey(null);
    setActionKey(null);
    setDialog(null);
    setNotice(
      `Ключ «${target.key}» видалено разом з усіма перекладами (симуляція).`,
    );
  }

  /* ------------------------------------------------------------ states */

  if (mode === "denied") {
    return (
      <Shell title="Локалізація">
        <Card className="mx-auto max-w-lg" role="alert">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Lock aria-hidden="true" className="size-4" /> Доступ заборонено
            </CardTitle>
            <CardDescription>
              Керування локалізацією потребує адміністративної сесії з
              підтвердженням пароля. Ця межа ще не реалізована, тому доступ
              закрито за замовчуванням.
            </CardDescription>
          </CardHeader>
        </Card>
      </Shell>
    );
  }

  if (mode === "error") {
    return (
      <Shell title="Локалізація">
        <ErrorState role="alert">
          <p className="font-medium">
            Не вдалося завантажити реєстр локалізації
          </p>
          <p className="text-sm text-muted-foreground">
            Перевірте з’єднання і повторіть спробу. Нічого не змінено.
          </p>
          <Button
            className="mt-3"
            onClick={() => setMode("ready")}
            variant="outline"
          >
            Повторити
          </Button>
        </ErrorState>
      </Shell>
    );
  }

  if (mode === "loading") {
    return (
      <Shell title="Локалізація">
        <LoadingState
          aria-label="Завантаження реєстру локалізації"
          className="space-y-2"
        >
          {[0, 1, 2, 3].map((key) => (
            <Skeleton key={key} className="h-12 w-full" />
          ))}
        </LoadingState>
      </Shell>
    );
  }

  /* ------------------------------------------------------------- render */

  const workspace = (
    <TooltipProvider delayDuration={150}>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,71fr)_minmax(0,29fr)] xl:items-start">
        <TranslationsWorkspace
          filter={filter}
          setFilter={(next) => {
            setFilter(next);
            setPage(1);
          }}
          languages={languages}
          namespaces={namespaces}
          paged={paged}
          onPage={setPage}
          onSelect={requestKey}
          selectedKey={editKey}
          empty={scenarioEmpty}
          history={history}
        />
        <aside className="min-w-0 xl:sticky xl:top-4">
          {selectedKeyRecord ? (
            <EditorPanel
              record={selectedKeyRecord}
              locale={filter.locale}
              languages={languages}
              onLocale={(code) => setFilter({ ...filter, locale: code })}
              usage={USAGE_DEMO[selectedKeyRecord.key] ?? []}
              draft={draft}
              onDraft={(value) => {
                setDraft(value);
                setSaveMessage(null);
              }}
              currentValue={currentValue}
              isDirty={isDirty}
              draftValid={draftValid}
              draftError={draftError}
              icuArgs={icu.ok ? icu.args : []}
              conflict={conflict}
              saveMessage={saveMessage}
              onSave={save}
              onReset={() => setDraft(currentValue)}
              onRemove={() => setDialog("remove-translation")}
              onReloadStored={reloadStoredVersion}
              onKeepMine={keepMyVersion}
              onSimulateOther={simulateOtherAdmin}
              loadedRevision={loadedRevision}
              storedRevision={selectedKeyRecord.revision}
            />
          ) : (
            <Card>
              <CardContent className="p-4 text-sm text-muted-foreground">
                Оберіть ключ у таблиці, щоб відкрити редактор.
              </CardContent>
            </Card>
          )}
        </aside>
      </div>
    </TooltipProvider>
  );

  return (
    <Shell title="Локалізація" version={version}>
      {notice ? (
        <Alert variant="info" className="mb-4" role="status">
          <AlertDescription>{notice}</AlertDescription>
        </Alert>
      ) : null}

      <Tabs value={tab} onValueChange={(value) => requestTab(value as Tab)}>
        <TabsList className="mb-4 flex-wrap">
          {(Object.keys(TAB_LABELS) as Tab[]).map((item) => (
            <TabsTrigger key={item} value={item}>
              {TAB_LABELS[item]}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="overview">
          <Overview languages={languages} keys={keys} empty={scenarioEmpty} workspace={workspace} />
        </TabsContent>

        <TabsContent value="languages">
          <div className="mb-3 flex items-center justify-between gap-2">
            <p className="text-sm text-muted-foreground">
              Основна мова — українська. Нові мови створюються неактивними.
            </p>
            <Button onClick={() => setDialog("create-language")}>
              Нова мова
            </Button>
          </div>
          <div className="relative overflow-x-auto rounded-lg border border-border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Код</TableHead>
                  <TableHead>Назва</TableHead>
                  <TableHead>Стан</TableHead>
                  <TableHead>Покриття</TableHead>
                  <TableHead>
                    <span className="sr-only">Дії</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {languages.map((language) => {
                  const coverage = coverageOf(keys, language.code);
                  return (
                    <TableRow key={language.code}>
                      <TableCell className="font-mono text-sm">
                        {language.code}
                      </TableCell>
                      <TableCell>{language.name}</TableCell>
                      <TableCell className="space-x-1">
                        {language.isPrimary ? (
                          <Badge variant="info">Основна</Badge>
                        ) : null}
                        <Badge
                          variant={language.isActive ? "success" : "secondary"}
                        >
                          {language.isActive ? "Активна" : "Неактивна"}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="min-w-40 space-y-1">
                          <div className="flex items-center gap-2">
                            <Bar percent={coverage.effectivePercent} />
                            <span className="text-sm tabular-nums">
                              {coverage.effectivePercent}%
                            </span>
                          </div>
                          <p className="text-xs text-muted-foreground">
                            {coverage.isSource
                              ? "Мова джерела"
                              : `Опубліковано ${coverage.effective} з ${coverage.total}`}
                          </p>
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap justify-end gap-2">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setRenameValue(language.name);
                              setDialogLanguage(language.code);
                              setDialog("rename-language");
                            }}
                          >
                            Перейменувати
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setDialogLanguage(language.code);
                              setDialog("dependencies");
                            }}
                          >
                            Залежності
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              setLanguageActive(language, !language.isActive)
                            }
                            aria-describedby={`hint-${language.code}`}
                          >
                            {language.isActive ? "Вимкнути" : "Увімкнути"}
                          </Button>
                          <span
                            id={`hint-${language.code}`}
                            className="w-full text-right text-xs text-muted-foreground"
                          >
                            {language.isPrimary
                              ? "Основна мова: вимкнення заборонено"
                              : !language.isActive
                                ? "Активація заблокована production-шлюзом"
                                : "Можна вимкнути"}
                          </span>
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled
                            title="Видалення мови ще не відкрито в API (LOC-09)"
                          >
                            Видалити
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        <TabsContent value="translations">{workspace}</TabsContent>

        <TabsContent value="registry">
          <RegistryTab
            keys={keys}
            filter={filter}
            setFilter={(next) => {
              setFilter(next);
              setPage(1);
            }}
            namespaces={namespaces}
            onCreate={() => setDialog("create-key")}
            onEditSource={(key) => {
              setActionKey(key.key);
              setSourceDraft(key.sourceUk);
              setDialog("edit-source");
            }}
            onDelete={(key) => {
              setActionKey(key.key);
              setDialog("delete-key");
            }}
            empty={scenarioEmpty}
          />
        </TabsContent>

        <TabsContent value="history">
          <HistoryTab history={history} empty={scenarioEmpty} />
        </TabsContent>
      </Tabs>

      {/* Dialogs */}
      <Dialog
        open={dialog === "create-language"}
        onOpenChange={(open) => !open && setDialog(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Нова мова</DialogTitle>
            <DialogDescription>
              Мова створюється неактивною. Її переклади можна заповнювати до
              відкриття для відвідувачів.
            </DialogDescription>
          </DialogHeader>
          <Field
            label="Код мови (BCP-47)"
            hint="Наприклад en або en-US"
            error={
              newLanguageCode &&
              validateLanguageCode(newLanguageCode, languages)
                ? (validateLanguageCode(newLanguageCode, languages) ??
                  undefined)
                : undefined
            }
          >
            <Input
              value={newLanguageCode}
              onChange={(event) => setNewLanguageCode(event.target.value)}
              autoComplete="off"
            />
          </Field>
          <Field label="Назва">
            <Input
              value={newLanguageName}
              onChange={(event) => setNewLanguageName(event.target.value)}
            />
          </Field>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Скасувати</Button>
            </DialogClose>
            <Button
              disabled={
                !newLanguageName.trim() ||
                validateLanguageCode(newLanguageCode, languages) !== null
              }
              onClick={createLanguage}
            >
              Створити неактивною
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={dialog === "rename-language"}
        onOpenChange={(open) => !open && setDialog(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Редагування назви мови</DialogTitle>
            <DialogDescription>
              Код мови змінити не можна. Назва показується в переліку мов.
            </DialogDescription>
          </DialogHeader>
          <Field label="Назва">
            <Input
              value={renameValue}
              onChange={(event) => setRenameValue(event.target.value)}
            />
          </Field>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Скасувати</Button>
            </DialogClose>
            <Button disabled={!renameValue.trim()} onClick={renameLanguage}>
              Зберегти назву
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={dialog === "dependencies"}
        onOpenChange={(open) => !open && setDialog(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Залежності мови «{dialogLanguage}»</DialogTitle>
            <DialogDescription>
              Лише читання. Видалення мови ще не відкрито в API, тому дія
              недоступна.
            </DialogDescription>
          </DialogHeader>
          <ul className="divide-y divide-border rounded-md border border-border">
            {dependenciesOf(dialogLanguage ?? "", keys).map((item) => (
              <li
                key={item.model}
                className="flex items-center justify-between gap-3 p-3 text-sm"
              >
                <span>
                  {item.category}
                  <span className="block text-xs text-muted-foreground font-mono">
                    {item.model}
                  </span>
                </span>
                <span className="tabular-nums font-medium">{item.count}</span>
              </li>
            ))}
          </ul>
          <p className="text-sm text-muted-foreground">
            Якщо є матеріали або посилання на мову, видалення буде заблоковано з
            переліком залежностей.
          </p>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Закрити</Button>
            </DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={dialog === "create-key"}
        onOpenChange={(open) => !open && setDialog(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Новий кастомний ключ</DialogTitle>
            <DialogDescription>
              Створений ключ не з’являється на сайті сам: код має його
              використати.
            </DialogDescription>
          </DialogHeader>
          <Field
            label="Ключ"
            hint="простір.назва, без дефісів"
            error={
              newKeyName
                ? (validateKeyName(newKeyName, keys) ?? undefined)
                : undefined
            }
          >
            <Input
              value={newKeyName}
              onChange={(event) => setNewKeyName(event.target.value)}
              autoComplete="off"
              className="font-mono"
            />
          </Field>
          <Field
            label="Український текст"
            error={
              newKeySource && !analyzeIcu(newKeySource).ok
                ? (analyzeIcu(newKeySource) as { error: string }).error
                : undefined
            }
          >
            <Textarea
              value={newKeySource}
              onChange={(event) => setNewKeySource(event.target.value)}
              rows={3}
            />
          </Field>
          <Field
            label="Контекст для перекладача"
            hint="Де і для кого показується фраза"
          >
            <Input
              value={newKeyContext}
              onChange={(event) => setNewKeyContext(event.target.value)}
            />
          </Field>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Скасувати</Button>
            </DialogClose>
            <Button
              disabled={
                !newKeyName.trim() ||
                !newKeySource.trim() ||
                validateKeyName(newKeyName, keys) !== null ||
                !analyzeIcu(newKeySource).ok
              }
              onClick={createKey}
            >
              Створити ключ
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={dialog === "edit-source"}
        onOpenChange={(open) => !open && setDialog(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Джерело ключа «{actionKey}»</DialogTitle>
            <DialogDescription>
              Зміна джерела позначає переклади, зроблені до неї, як застарілі.
            </DialogDescription>
          </DialogHeader>
          <Field
            label="Український текст"
            error={
              sourceDraft && !analyzeIcu(sourceDraft).ok
                ? (analyzeIcu(sourceDraft) as { error: string }).error
                : undefined
            }
          >
            <Textarea
              value={sourceDraft}
              onChange={(event) => setSourceDraft(event.target.value)}
              rows={3}
            />
          </Field>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Скасувати</Button>
            </DialogClose>
            <Button
              disabled={
                !analyzeIcu(sourceDraft).ok ||
                !sourceDraft.trim() ||
                !actionRecord
              }
              onClick={saveSource}
            >
              Зберегти джерело
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={dialog === "delete-key"}
        onOpenChange={(open) => !open && setDialog(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Видалити ключ «{actionKey}»?</DialogTitle>
            <DialogDescription>
              Усі переклади цього ключа буде видалено. Системні ключі видаляти
              не можна.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Скасувати</Button>
            </DialogClose>
            <Button
              variant="destructive"
              disabled={!actionRecord}
              onClick={deleteCustomKey}
            >
              Видалити ключ
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={dialog === "remove-translation"}
        onOpenChange={(open) => !open && setDialog(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Видалити переклад?</DialogTitle>
            <DialogDescription>
              Значення «{filter.locale}» для «{editKey}» буде видалено.
              Українська фраза показуватиметься як резервна.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">Скасувати</Button>
            </DialogClose>
            <Button variant="destructive" onClick={removeTranslation}>
              Видалити переклад
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={pending !== null}
        onOpenChange={(open) => !open && setPending(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Є незбережені зміни</DialogTitle>
            <DialogDescription>
              Зміни в редакторі ще не збережено. Залишитися і зберегти або
              відкинути їх?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPending(null)}>
              Залишитися
            </Button>
            <Button variant="destructive" onClick={discardAndContinue}>
              Відкинути зміни
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Shell>
  );
}

/* ---------------------------------------------------------- sub-views */

function Shell({
  title,
  version,
  children,
}: {
  title: string;
  version?: number;
  children: ReactNode;
}) {
  return (
    <section className="mx-auto w-full space-y-4 p-4 sm:p-6" aria-label={title}>
      <header className="flex flex-wrap items-end justify-between gap-3 border-b border-border pb-4">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
            <Badge variant="secondary">AI Assisted</Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Керуйте мовами інтерфейсу, перекладами та реєстром ключів платформи.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {version !== undefined ? (
            <Badge variant="secondary">Версія каталогу {version}</Badge>
          ) : null}
          <Badge variant="warning">Симуляція · без змін у системі</Badge>
        </div>
      </header>
      {children}
    </section>
  );
}

function Bar({
  percent,
  className = "w-24",
}: {
  percent: number;
  className?: string;
}) {
  return (
    <div
      className={`h-2 overflow-hidden rounded-full bg-muted ${className}`}
      role="presentation"
    >
      <div
        className="h-2 rounded-full bg-primary"
        style={{ width: `${Math.min(100, Math.max(0, percent))}%` }}
      />
    </div>
  );
}

const LANGUAGE_COLOR: Record<string, string> = {
  uk: "var(--brand-cyan)",
  en: "var(--success)",
  de: "var(--warning)",
  fr: "var(--accent)",
  es: "var(--destructive)",
  pl: "var(--primary)",
  it: "var(--muted-foreground)",
};

/** National flags are required next to language names. Simple, flat SVG, no shadows or gradients. */
function Flag({ code }: { code: string }) {
  const box = "h-4 w-6 shrink-0 overflow-hidden rounded-[2px] ring-1 ring-border";
  switch (code) {
    case "uk":
      return (
        <svg viewBox="0 0 60 40" className={box} aria-hidden="true" focusable="false">
          <rect width="60" height="20" fill="#0057b7" />
          <rect y="20" width="60" height="20" fill="#ffd700" />
        </svg>
      );
    case "en":
      return (
        <svg viewBox="0 0 60 30" className={box} aria-hidden="true" focusable="false">
          <rect width="60" height="30" fill="#012169" />
          <path d="M0 0 60 30M60 0 0 30" stroke="#fff" strokeWidth="6" />
          <path d="M0 0 60 30M60 0 0 30" stroke="#c8102e" strokeWidth="2" />
          <path d="M30 0v30M0 15h60" stroke="#fff" strokeWidth="10" />
          <path d="M30 0v30M0 15h60" stroke="#c8102e" strokeWidth="6" />
        </svg>
      );
    case "de":
      return (
        <svg viewBox="0 0 50 30" className={box} aria-hidden="true" focusable="false">
          <rect width="50" height="10" fill="#000000" />
          <rect y="10" width="50" height="10" fill="#dd0000" />
          <rect y="20" width="50" height="10" fill="#ffce00" />
        </svg>
      );
    case "fr":
      return (
        <svg viewBox="0 0 30 20" className={box} aria-hidden="true" focusable="false">
          <rect width="10" height="20" fill="#002395" />
          <rect x="10" width="10" height="20" fill="#ffffff" />
          <rect x="20" width="10" height="20" fill="#ed2939" />
        </svg>
      );
    case "es":
      return (
        <svg viewBox="0 0 30 20" className={box} aria-hidden="true" focusable="false">
          <rect width="30" height="20" fill="#aa151b" />
          <rect y="5" width="30" height="10" fill="#f1bf00" />
        </svg>
      );
    case "pl":
      return (
        <svg viewBox="0 0 30 20" className={box} aria-hidden="true" focusable="false">
          <rect width="30" height="10" fill="#ffffff" />
          <rect y="10" width="30" height="10" fill="#dc143c" />
        </svg>
      );
    case "it":
      return (
        <svg viewBox="0 0 30 20" className={box} aria-hidden="true" focusable="false">
          <rect width="10" height="20" fill="#009246" />
          <rect x="10" width="10" height="20" fill="#ffffff" />
          <rect x="20" width="10" height="20" fill="#ce2b37" />
        </svg>
      );
    default:
      return (
        <span
          className="flex h-4 min-w-6 items-center justify-center rounded-[2px] bg-muted px-1 font-mono text-[10px] uppercase ring-1 ring-border"
          aria-hidden="true"
        >
          {code}
        </span>
      );
  }
}

function Overview({
  languages,
  keys,
  empty,
  workspace,
}: {
  languages: LanguageRecord[];
  keys: KeyRecord[];
  empty: boolean;
  workspace: ReactNode;
}) {
  if (empty) {
    return (
      <EmptyState>
        <EmptyStateTitle>Даних ще немає</EmptyStateTitle>
        <EmptyStateDescription>
          Українська мова з’явиться після першого запуску реєстру.
        </EmptyStateDescription>
      </EmptyState>
    );
  }
  const live = keys.filter((key) => !key.retiredAt);
  const system = live.filter((key) => key.origin === "SYSTEM").length;
  const custom = live.length - system;
  const active = languages.filter((language) => language.isActive).length;
  // Editorial totals cover translated languages only: the source language needs no translation work.
  const editorial = languages
    .filter((language) => !language.isPrimary)
    .map((language) => coverageOf(keys, language.code));
  const translationSlots = editorial.reduce((sum, item) => sum + item.total, 0);
  const freshTotal = editorial.reduce((sum, item) => sum + item.fresh, 0);
  const staleTotal = editorial.reduce((sum, item) => sum + item.stale, 0);
  const translatedPercent =
    translationSlots === 0 ? 0 : Math.round((freshTotal / translationSlots) * 100);

  return (
    <TooltipProvider delayDuration={150}>
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
          <StatCard
            icon={<Languages className="size-5" aria-hidden />}
            tone="info"
            label="Мови"
            value={languages.length}
            hint={`Активних: ${active}`}
          />
          <StatCard
            icon={<KeyRound className="size-5" aria-hidden />}
            tone="neutral"
            label="Всього ключів"
            value={live.length}
            hint={`SYSTEM ${system} · CUSTOM ${custom}`}
          />
          <StatCard
            icon={<CircleCheck className="size-5" aria-hidden />}
            tone="success"
            label="Перекладено"
            value={`${translatedPercent}%`}
            hint={`${freshTotal} з ${translationSlots} актуальних`}
            bar={translatedPercent}
          />
          <AiQueueCard />
          <StatCard
            icon={<Clock className="size-5" aria-hidden />}
            tone="warning"
            label="На перевірці"
            value={staleTotal}
            hint="Застарілі переклади"
          />
        </div>
        <div className="grid gap-4 xl:grid-cols-[minmax(0,41fr)_minmax(0,29fr)_minmax(0,28fr)]">
          <LanguageProgress languages={languages} keys={keys} />
          <ActivityChart />
          <AiTranslationCard />
        </div>
        {workspace}
      </div>
    </TooltipProvider>
  );
}

function LanguageProgress({
  languages,
  keys,
}: {
  languages: LanguageRecord[];
  keys: KeyRecord[];
}) {
  return (
    <Card className="flex min-w-0 flex-col xl:h-[22rem]">
      <CardHeader className="space-y-1">
        <CardTitle>Прогрес перекладів по мовах</CardTitle>
        <CardDescription>
          Опубліковано — що бачать відвідувачі. Українська — мова джерела.
        </CardDescription>
      </CardHeader>
      <CardContent className="min-h-0 flex-1 space-y-4 overflow-y-auto">
        {languages.map((language) => {
          const coverage = coverageOf(keys, language.code);
          return (
            <div
              key={language.code}
              className="grid grid-cols-[minmax(0,10rem)_minmax(0,1fr)_3.5rem_5rem] items-center gap-3"
            >
              <div className="flex min-w-0 items-center gap-2 text-sm">
                <Flag code={language.code} />
                <span className="truncate">{language.name}</span>
                <span className="font-mono text-xs text-muted-foreground">
                  {language.code}
                </span>
              </div>
              <div className="h-2 min-w-0 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${coverage.effectivePercent}%`,
                    backgroundColor: LANGUAGE_COLOR[language.code] ?? "var(--muted-foreground)",
                  }}
                />
              </div>
              <span className="text-right text-sm font-medium tabular-nums">
                {coverage.effectivePercent}%
              </span>
              <span className="text-right text-xs text-muted-foreground tabular-nums">
                {coverage.isSource
                  ? "джерело"
                  : `${coverage.effective} / ${coverage.total}`}
              </span>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}

function ActivityChart() {
  const [days, setDays] = useState<number>(14);
  const series = useMemo(() => activityDemo(days), [days]);
  const peak = Math.max(1, ...series.map((day) => day.manual + day.review));
  return (
    <Card className="flex min-w-0 flex-col xl:h-[22rem]">
      <CardHeader className="space-y-3">
        <div className="space-y-1">
          <CardTitle>Активність перекладів</CardTitle>
          <CardDescription>Демо-дані прототипу, не реальна активність.</CardDescription>
        </div>
        <FilterSelect
          label="Період"
          value={String(days)}
          onChange={(value) => setDays(Number(value))}
          items={ACTIVITY_PERIODS.map((count) => ({
            value: String(count),
            label: `Останні ${count} днів`,
          }))}
        />
      </CardHeader>
      <CardContent className="flex min-h-0 flex-1 flex-col gap-3">
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <li className="flex items-center gap-1.5">
            <span className="size-2 rounded-full" style={{ background: "var(--primary)" }} />
            Ручні переклади
          </li>
          <li className="flex items-center gap-1.5">
            <span className="size-2 rounded-full border border-dashed border-muted-foreground" />
            AI-переклади (скоро)
          </li>
          <li className="flex items-center gap-1.5">
            <span className="size-2 rounded-full" style={{ background: "var(--warning)" }} />
            На перевірці
          </li>
        </ul>
        <div className="grid grid-cols-[2.25rem_minmax(0,1fr)] gap-2">
          <div className="flex h-40 flex-col justify-between text-right text-[10px] text-muted-foreground tabular-nums">
            <span>{peak}</span>
            <span>{Math.round(peak / 2)}</span>
            <span>0</span>
          </div>
          <div className="flex h-40 min-w-0 items-end gap-[3px] border-b border-l border-border pl-1">
            {series.map((day) => (
              <div
                key={day.label}
                className="flex h-full min-w-0 flex-1 items-end justify-center gap-[2px]"
                title={`День ${day.label}: ручні ${day.manual}, на перевірці ${day.review}`}
              >
                <span
                  className="w-1/2 max-w-2 rounded-t-[2px]"
                  style={{ height: `${(day.manual / peak) * 100}%`, background: "var(--primary)" }}
                />
                <span
                  className="w-1/2 max-w-2 rounded-t-[2px]"
                  style={{ height: `${(day.review / peak) * 100}%`, background: "var(--warning)" }}
                />
              </div>
            ))}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function AiTranslationCard() {
  return (
    <Card className="flex min-w-0 flex-col xl:h-[22rem]">
      <CardHeader className="flex-row items-start justify-between gap-3 space-y-0">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-primary/15 text-primary">
            <Sparkles className="size-5" aria-hidden />
          </span>
          <div className="min-w-0 space-y-1">
            <CardTitle>AI Translation</CardTitle>
            <CardDescription>Автоматичний переклад нових і змінених ключів.</CardDescription>
          </div>
        </div>
        <Badge variant="info">DSS Intelligence</Badge>
      </CardHeader>
      <CardContent className="flex min-h-0 flex-1 flex-col justify-between gap-4">
        <div className="space-y-2 text-sm">
          <p className="flex items-center gap-2">
            Стан: <Badge variant="secondary">У розробці</Badge>
          </p>
          <p className="text-muted-foreground">
            Функція не підключена до сервера. Переклад не запускається, черга не формується.
          </p>
        </div>
        <Tooltip>
          <TooltipTrigger asChild>
            <span className="inline-flex w-fit">
              <Button disabled>Почати</Button>
            </span>
          </TooltipTrigger>
          <TooltipContent>Скоро</TooltipContent>
        </Tooltip>
      </CardContent>
    </Card>
  );
}

function AiQueueCard() {
  return (
    <Card className="min-w-0">
      <CardContent className="flex items-start gap-3 p-4">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
          <Bot className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1 space-y-1.5">
          <p className="text-sm text-muted-foreground">У черзі (AI)</p>
          <p className="text-2xl font-semibold leading-none tabular-nums text-muted-foreground">—</p>
          <Tooltip>
            <TooltipTrigger asChild>
              <p className="w-fit text-xs text-muted-foreground">AI-переклад: скоро</p>
            </TooltipTrigger>
            <TooltipContent>Скоро</TooltipContent>
          </Tooltip>
        </div>
      </CardContent>
    </Card>
  );
}

function StatCard({
  icon,
  tone,
  label,
  value,
  hint,
  bar,
}: {
  icon: ReactNode;
  tone: "info" | "neutral" | "success" | "warning";
  label: string;
  value: number | string;
  hint: string;
  bar?: number;
}) {
  const toneClass = {
    info: "bg-primary/10 text-primary",
    neutral: "bg-muted text-muted-foreground",
    success: "bg-muted text-success",
    warning: "bg-muted text-warning",
  }[tone];
  return (
    <Card className="min-w-0">
      <CardContent className="flex items-start gap-3 p-4">
        <span className={`flex size-9 shrink-0 items-center justify-center rounded-md ${toneClass}`}>
          {icon}
        </span>
        <div className="min-w-0 flex-1 space-y-1.5">
          <p className="text-sm text-muted-foreground">{label}</p>
          <p className="text-2xl font-semibold leading-none tabular-nums">{value}</p>
          {bar !== undefined ? <Bar percent={bar} className="w-full" /> : null}
          <p className="truncate text-xs text-muted-foreground tabular-nums">{hint}</p>
        </div>
      </CardContent>
    </Card>
  );
}

function FilterSelect({
  label,
  value,
  onChange,
  items,
  className,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  items: { value: string; label: string; icon?: ReactNode }[];
  className?: string;
}) {
  const selected = items.find((item) => item.value === value);
  return (
    <Field label={label} className={className}>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger className="w-full min-w-0">
          <SelectValue>
            {selected ? (
              <span className="flex min-w-0 items-center gap-2">
                {selected.icon}
                <span className="truncate">{selected.label}</span>
              </span>
            ) : (
              value
            )}
          </SelectValue>
        </SelectTrigger>
        <SelectContent>
          {items.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              <span className="flex items-center gap-2">
                {item.icon}
                {item.label}
              </span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}

/** Latest change time per key, from the history entries (newest wins). */
function lastChangeByKey(history: readonly HistoryEntry[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const entry of history) {
    const current = map.get(entry.keyCode);
    if (current === undefined || entry.createdAt > current) {
      map.set(entry.keyCode, entry.createdAt);
    }
  }
  return map;
}

function TranslationsWorkspace(props: {
  filter: TranslationFilter;
  setFilter: (next: TranslationFilter) => void;
  languages: LanguageRecord[];
  namespaces: string[];
  paged: { items: KeyRecord[]; page: number; pages: number };
  onPage: (page: number) => void;
  onSelect: (key: string) => void;
  selectedKey: string | null;
  empty: boolean;
  history: readonly HistoryEntry[];
}) {
  const {
    filter,
    setFilter,
    languages,
    namespaces,
    paged,
    onPage,
    onSelect,
    selectedKey,
    empty,
    history,
  } = props;
  // Translated languages get their own column; the primary language is the source column.
  const translated = languages.filter((language) => !language.isPrimary);
  const languageItems = translated.map((language) => ({
    value: language.code,
    label: `${language.code} · ${language.name}`,
    icon: <Flag code={language.code} />,
  }));
  const lastChange = useMemo(() => lastChangeByKey(history), [history]);
  const columns = 4 + translated.length;
  return (
    <Card className="min-w-0">
      <CardHeader className="space-y-3">
        <div className="space-y-1">
          <CardTitle>Переклади</CardTitle>
          <CardDescription>
            Оберіть рядок, щоб відкрити редактор праворуч без переходу на іншу сторінку.
          </CardDescription>
        </div>
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_10rem_10rem_10rem_10rem_2.25rem] xl:items-end">
          <Field label="Пошук">
            <Input
              type="search"
              value={filter.search}
              onChange={(event) => setFilter({ ...filter, search: event.target.value })}
              placeholder="Ключ або текст"
            />
          </Field>
          <FilterSelect
            label="Мова"
            value={filter.locale}
            onChange={(value) => setFilter({ ...filter, locale: value })}
            items={languageItems}
          />
          <FilterSelect
            label="Простір"
            value={filter.namespace}
            onChange={(value) => setFilter({ ...filter, namespace: value })}
            items={[
              { value: "ALL", label: "Усі" },
              ...namespaces.map((ns) => ({ value: ns, label: ns })),
            ]}
          />
          <FilterSelect
            label="Походження"
            value={filter.origin}
            onChange={(value) =>
              setFilter({ ...filter, origin: value as TranslationFilter["origin"] })
            }
            items={[
              { value: "ALL", label: "Усі" },
              { value: "SYSTEM", label: "SYSTEM" },
              { value: "CUSTOM", label: "CUSTOM" },
            ]}
          />
          <FilterSelect
            label="Статус"
            value={filter.status}
            onChange={(value) =>
              setFilter({ ...filter, status: value as TranslationFilter["status"] })
            }
            items={[
              { value: "ALL", label: "Будь-який" },
              { value: "FRESH", label: "Актуальний" },
              { value: "STALE", label: "Застарілий" },
              { value: "MISSING", label: "Відсутній" },
            ]}
          />
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="inline-flex">
                <Button variant="outline" size="icon" disabled aria-label="Налаштування таблиці">
                  <SlidersHorizontal className="size-4" aria-hidden />
                </Button>
              </span>
            </TooltipTrigger>
            <TooltipContent>Скоро</TooltipContent>
          </Tooltip>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {empty ? (
          <EmptyState>
            <EmptyStateTitle>Ключів ще немає</EmptyStateTitle>
            <EmptyStateDescription>
              Створіть кастомний ключ у реєстрі або дочекайтесь синхронізації системних ключів.
            </EmptyStateDescription>
          </EmptyState>
        ) : (
          <div className="relative overflow-x-auto rounded-md border border-border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Ключ</TableHead>
                  <TableHead>Українська · джерело</TableHead>
                  {translated.map((language) => (
                    <TableHead key={language.code}>
                      <span className="inline-flex items-center gap-2">
                        <Flag code={language.code} />
                        {language.name}
                      </span>
                    </TableHead>
                  ))}
                  <TableHead>Статус ({filter.locale})</TableHead>
                  <TableHead>Оновлено</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paged.items.length === 0 ? (
                  <TableEmpty colSpan={columns}>Немає ключів за цими фільтрами.</TableEmpty>
                ) : null}
                {paged.items.map((key) => {
                  const status = translationStatus(key, filter.locale);
                  return (
                    <TableRow
                      key={key.key}
                      data-selected={selectedKey === key.key ? "true" : undefined}
                      aria-selected={selectedKey === key.key}
                    >
                      <TableCell className="min-w-0">
                        <button
                          type="button"
                          className="block max-w-full truncate text-left font-mono text-sm underline-offset-2 hover:underline"
                          onClick={() => onSelect(key.key)}
                        >
                          {key.key}
                        </button>
                        <span className="block text-xs text-muted-foreground">
                          {key.origin === "SYSTEM" ? "Системний" : "Кастомний"} · rev {key.revision}
                          {key.retiredAt ? " · retired" : ""}
                        </span>
                      </TableCell>
                      <TableCell className="max-w-48 truncate">{key.sourceUk}</TableCell>
                      {translated.map((language) => {
                        const value = key.translations[language.code]?.value;
                        return (
                          <TableCell key={language.code} className="max-w-40 truncate">
                            {value ?? <span className="text-muted-foreground">—</span>}
                          </TableCell>
                        );
                      })}
                      <TableCell>
                        <Badge variant={STATUS_VARIANT[status]}>{STATUS_LABEL[status]}</Badge>
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-xs tabular-nums text-muted-foreground">
                        {lastChange.get(key.key) ?? "—"}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <p className="text-muted-foreground" aria-live="polite">
            {empty || paged.items.length === 0
              ? "Немає записів"
              : `${(paged.page - 1) * PAGE_SIZE + 1}–${(paged.page - 1) * PAGE_SIZE + paged.items.length}`}{" "}
            · сторінка {paged.page} з {paged.pages} · по {PAGE_SIZE} на сторінці
          </p>
          <nav aria-label="Пагінація" className="flex items-center gap-2">
            <Button variant="outline" size="sm" disabled={paged.page <= 1} onClick={() => onPage(paged.page - 1)}>
              Назад
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={paged.page >= paged.pages}
              onClick={() => onPage(paged.page + 1)}
            >
              Далі
            </Button>
          </nav>
        </div>
      </CardContent>
    </Card>
  );
}

function EditorPanel(props: {
  record: KeyRecord;
  locale: string;
  languages: LanguageRecord[];
  onLocale: (code: string) => void;
  usage: readonly string[];
  draft: string;
  onDraft: (value: string) => void;
  currentValue: string;
  isDirty: boolean;
  draftValid: boolean;
  draftError: string | null;
  icuArgs: readonly string[];
  conflict: boolean;
  saveMessage: string | null;
  onSave: () => void;
  onReset: () => void;
  onRemove: () => void;
  onReloadStored: () => void;
  onKeepMine: () => void;
  onSimulateOther: () => void;
  loadedRevision: number;
  storedRevision: number;
}) {
  const {
    record,
    locale,
    languages,
    onLocale,
    usage,
    draft,
    onDraft,
    isDirty,
    draftValid,
    draftError,
    icuArgs,
    conflict,
    saveMessage,
    onSave,
    onReset,
    onRemove,
    onReloadStored,
    onKeepMine,
    onSimulateOther,
  } = props;
  const status = translationStatus(record, locale);
  const preview = draftValid ? previewMessage(draft, SAMPLE_VALUES, locale) : null;
  const statusText = record.translations[locale] ? STATUS_LABEL[status] : "Відсутній";
  const languageItems = languages
    .filter((language) => !language.isPrimary)
    .map((language) => ({
      value: language.code,
      label: `${language.code} · ${language.name}`,
      icon: <Flag code={language.code} />,
    }));

  return (
    <Card className="min-w-0">
      <CardHeader className="space-y-3">
        <div className="flex min-w-0 items-start justify-between gap-2">
          <div className="min-w-0 space-y-1">
            <CardTitle className="truncate font-mono text-base">{record.key}</CardTitle>
            <CardDescription>
              {record.origin === "SYSTEM" ? "Системний" : "Кастомний"} · джерело версія{" "}
              {record.sourceVersion}
            </CardDescription>
          </div>
          <Badge variant={STATUS_VARIANT[status]}>{statusText}</Badge>
        </div>
        <FilterSelect
          label="Мова перекладу"
          value={locale}
          onChange={onLocale}
          items={languageItems}
        />
      </CardHeader>
      <CardContent className="space-y-4">
        {conflict ? (
          <Alert variant="destructive" role="alert">
            <AlertTitle>Конфлікт редагування</AlertTitle>
            <AlertDescription>
              Переклад змінив інший адміністратор, поки ви редагували. Ваше збереження не
              перезаписано. Оберіть: перезавантажити актуальну версію або зберегти вашу (після
              перегляду).
            </AlertDescription>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button size="sm" variant="outline" onClick={onReloadStored}>
                Перезавантажити версію
              </Button>
              <Button size="sm" onClick={onKeepMine}>
                Зберегти мою версію
              </Button>
            </div>
          </Alert>
        ) : null}

        <div className="space-y-1">
          <p className="text-sm font-medium">Український текст (джерело)</p>
          <p className="rounded-md bg-muted p-3 text-sm">{record.sourceUk}</p>
          <p className="text-xs text-muted-foreground">
            Аргументи: {icuArgs.length ? icuArgs.map((name) => `{${name}}`).join(", ") : "немає"}
          </p>
        </div>

        <div className="space-y-1">
          <p className="text-sm font-medium">Поточний переклад ({locale})</p>
          <p className="rounded-md bg-muted p-3 text-sm">
            {props.currentValue || "Переклад відсутній. Показується українська фраза."}
          </p>
          <p className="text-xs text-muted-foreground">
            Версія ревізії: завантажено {props.loadedRevision}, зберігається {props.storedRevision}
          </p>
        </div>

        <Field
          label="Редагований переклад"
          error={draftError ?? undefined}
          hint="Змінні в фігурних дужках зберігайте без змін. HTML не підтримується."
        >
          <Textarea
            value={draft}
            onChange={(event) => onDraft(event.target.value)}
            rows={3}
            aria-invalid={!draftValid || undefined}
          />
        </Field>

        <div className="rounded-md border border-border p-3 text-sm">
          <p className="mb-1 text-xs text-muted-foreground">
            Попередній перегляд ({locale}, приклади значень)
          </p>
          <p aria-live="polite">
            {preview ?? "Виправте помилку, щоб побачити попередній перегляд."}
          </p>
          <p className="mt-2 text-xs">
            Статус валідації:{" "}
            <Badge variant={draftValid ? "success" : "destructive"}>
              {draftValid ? "Валідно" : "Помилка"}
            </Badge>
          </p>
        </div>

        <div className="space-y-1">
          <p className="text-sm font-medium">Контекст</p>
          <p className="text-sm text-muted-foreground">{record.context ?? "Контекст не вказано"}</p>
        </div>

        <div className="space-y-1">
          <p className="text-sm font-medium">Місця використання</p>
          {usage.length ? (
            <ul className="space-y-1">
              {usage.map((place) => (
                <li key={place} className="truncate font-mono text-xs text-muted-foreground">
                  {place}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-muted-foreground">Дані про використання недоступні.</p>
          )}
          <p className="text-xs text-muted-foreground">Демо-дані прототипу.</p>
        </div>

        <div className="grid gap-2 sm:grid-cols-2">
          <Button onClick={onSave} disabled={!isDirty || !draftValid}>
            Зберегти
          </Button>
          <Button variant="outline" onClick={onReset} disabled={!isDirty}>
            Скасувати
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="sm:col-span-2 whitespace-normal"
            onClick={onSimulateOther}
          >
            Симулювати зміну іншим адміністратором
          </Button>
          <Button
            variant="destructive"
            size="sm"
            onClick={onRemove}
            disabled={!record.translations[locale]}
          >
            Видалити переклад
          </Button>
        </div>
        {isDirty ? <Badge variant="warning">Незбережені зміни</Badge> : null}
        {saveMessage ? (
          <p className="text-sm text-muted-foreground" role="status">
            {saveMessage}
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}

function RegistryTab(props: {
  keys: KeyRecord[];
  filter: TranslationFilter;
  setFilter: (next: TranslationFilter) => void;
  namespaces: string[];
  onCreate: () => void;
  onEditSource: (key: KeyRecord) => void;
  onDelete: (key: KeyRecord) => void;
  empty: boolean;
}) {
  const {
    keys,
    filter,
    setFilter,
    namespaces,
    onCreate,
    onEditSource,
    onDelete,
    empty,
  } = props;
  const rows = empty ? [] : filterKeys(keys, filter);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <Field label="Пошук" className="min-w-56 flex-1">
          <Input
            type="search"
            value={filter.search}
            onChange={(event) =>
              setFilter({ ...filter, search: event.target.value })
            }
          />
        </Field>
        <FilterSelect
          label="Простір"
          value={filter.namespace}
          onChange={(value) => setFilter({ ...filter, namespace: value })}
          items={[
            { value: "ALL", label: "Усі" },
            ...namespaces.map((ns) => ({ value: ns, label: ns })),
          ]}
        />
        <FilterSelect
          label="Походження"
          value={filter.origin}
          onChange={(value) =>
            setFilter({
              ...filter,
              origin: value as TranslationFilter["origin"],
            })
          }
          items={[
            { value: "ALL", label: "Усі" },
            { value: "SYSTEM", label: "SYSTEM" },
            { value: "CUSTOM", label: "CUSTOM" },
          ]}
        />
        <FilterSelect
          label="Retired"
          value={filter.includeRetired ? "yes" : "no"}
          onChange={(value) =>
            setFilter({ ...filter, includeRetired: value === "yes" })
          }
          items={[
            { value: "no", label: "Приховати" },
            { value: "yes", label: "Показати" },
          ]}
        />
        <Button onClick={onCreate}>Новий кастомний ключ</Button>
      </div>
      {rows.length === 0 ? (
        <EmptyState>
          <EmptyStateTitle>Ключів не знайдено</EmptyStateTitle>
          <EmptyStateDescription>
            Змініть фільтри або створіть кастомний ключ.
          </EmptyStateDescription>
        </EmptyState>
      ) : (
        <div className="relative overflow-x-auto rounded-lg border border-border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Ключ і контекст</TableHead>
                <TableHead>Простір</TableHead>
                <TableHead>Походження</TableHead>
                <TableHead>Джерело uk</TableHead>
                <TableHead>Версія</TableHead>
                <TableHead>
                  <span className="sr-only">Дії</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((key) => (
                <TableRow key={key.key}>
                  <TableCell>
                    <span className="font-mono text-sm">{key.key}</span>
                    <span className="block text-xs text-muted-foreground">
                      {key.context ?? "Контекст не вказано"}
                    </span>
                    {key.retiredAt ? (
                      <Badge variant="secondary" className="mt-1">
                        Retired
                      </Badge>
                    ) : null}
                  </TableCell>
                  <TableCell>{key.namespace}</TableCell>
                  <TableCell>
                    <Badge
                      variant={key.origin === "SYSTEM" ? "info" : "secondary"}
                    >
                      {key.origin}
                    </Badge>
                  </TableCell>
                  <TableCell className="max-w-xs truncate">
                    {key.sourceUk}
                  </TableCell>
                  <TableCell className="tabular-nums">
                    {key.sourceVersion}
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap justify-end gap-2">
                      {key.origin === "SYSTEM" ? (
                        <span className="text-xs text-muted-foreground">
                          Синхронізується з bundled catalog
                        </span>
                      ) : (
                        <>
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={!sourceEditable(key)}
                            onClick={() => onEditSource(key)}
                          >
                            Редагувати джерело
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={!sourceEditable(key)}
                            onClick={() => onDelete(key)}
                          >
                            Видалити
                          </Button>
                        </>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}

function HistoryTab({
  history,
  empty,
}: {
  history: HistoryEntry[];
  empty: boolean;
}) {
  return (
    <div className="space-y-3">
      <Alert variant="info">
        <AlertDescription>
          Значення перекладів видно лише з правом читання історії. Журнал не
          редагується через Command Deck.
        </AlertDescription>
      </Alert>
      {empty || history.length === 0 ? (
        <EmptyState>
          <EmptyStateTitle>Змін ще не було</EmptyStateTitle>
          <EmptyStateDescription>
            Після першої операції тут з’явиться запис.
          </EmptyStateDescription>
        </EmptyState>
      ) : (
        <div className="relative overflow-x-auto rounded-lg border border-border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Час</TableHead>
                <TableHead>Автор</TableHead>
                <TableHead>Ключ</TableHead>
                <TableHead>Локаль</TableHead>
                <TableHead>Операція</TableHead>
                <TableHead>Було → стало</TableHead>
                <TableHead>Результат</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {history.map((entry) => (
                <TableRow key={entry.id}>
                  <TableCell className="whitespace-nowrap text-sm">
                    {entry.createdAt}
                  </TableCell>
                  <TableCell className="text-sm">{entry.actor}</TableCell>
                  <TableCell className="font-mono text-sm">
                    {entry.keyCode}
                  </TableCell>
                  <TableCell className="font-mono text-sm">
                    {entry.languageCode}
                  </TableCell>
                  <TableCell className="text-sm">{entry.action}</TableCell>
                  <TableCell className="max-w-xs text-sm">
                    <span className="text-muted-foreground">
                      {entry.previousValue ?? "—"}
                    </span>{" "}
                    → {entry.newValue ?? "—"}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        entry.result === "SUCCESS"
                          ? "success"
                          : entry.result === "CONFLICT"
                            ? "warning"
                            : "destructive"
                      }
                    >
                      {entry.result}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
