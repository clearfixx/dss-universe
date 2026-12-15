/**
 * Legacy registry tests (LOC-04F). They verify behaviour unrelated to
 * concurrency, so each helper reads the current token from the database and
 * then calls the service. Concurrency itself is covered by
 * localization-optimistic-concurrency.e2e-spec.ts, which never uses these.
 */
import type { PrismaService } from '../../src/core/database';
import type { LocalizationActor } from '../../src/modules/localization/domain/localization.rules';
import type { ExpectedRevision } from '../../src/modules/localization/domain/localization.rules';
import type { LocalizationRegistryService } from '../../src/modules/localization/infrastructure/localization-registry.service';

type Prisma = PrismaService;

async function keyToken(
  prisma: Prisma,
  key: string,
): Promise<ExpectedRevision> {
  const row = await prisma.localizationKey.findUniqueOrThrow({
    where: { key },
  });
  return { version: row.revision, generationId: row.id };
}

async function languageToken(
  prisma: Prisma,
  code: string,
): Promise<ExpectedRevision> {
  const row = await prisma.localizationLanguage.findUniqueOrThrow({
    where: { normalizedCode: code.toLowerCase() },
  });
  return { version: row.revision, generationId: row.id };
}

async function translationToken(
  prisma: Prisma,
  key: string,
  locale: string,
): Promise<ExpectedRevision | null> {
  const row = await prisma.localizationTranslation.findFirst({
    where: {
      key: { key },
      language: { normalizedCode: locale.toLowerCase() },
    },
  });
  return row ? { version: row.revision, generationId: row.id } : null;
}

export async function updateLanguageNameLatest(
  registry: LocalizationRegistryService,
  prisma: Prisma,
  actor: LocalizationActor,
  code: string,
  name: string,
) {
  return registry.updateLanguageName(
    actor,
    code,
    name,
    await languageToken(prisma, code),
  );
}

export async function setLanguageActiveLatest(
  registry: LocalizationRegistryService,
  prisma: Prisma,
  actor: LocalizationActor,
  code: string,
  active: boolean,
) {
  return registry.setLanguageActive(
    actor,
    code,
    active,
    await languageToken(prisma, code),
  );
}

export async function updateCustomKeySourceLatest(
  registry: LocalizationRegistryService,
  prisma: Prisma,
  actor: LocalizationActor,
  input: { key: string; sourceUk: string },
) {
  return registry.updateCustomKeySource(actor, {
    ...input,
    expected: await keyToken(prisma, input.key),
  });
}

export async function updateKeyContextLatest(
  registry: LocalizationRegistryService,
  prisma: Prisma,
  actor: LocalizationActor,
  input: { key: string; context: string | null },
) {
  return registry.updateKeyContext(actor, {
    ...input,
    expected: await keyToken(prisma, input.key),
  });
}

export async function deleteCustomKeyLatest(
  registry: LocalizationRegistryService,
  prisma: Prisma,
  actor: LocalizationActor,
  key: string,
) {
  return registry.deleteCustomKey(actor, {
    key,
    expected: await keyToken(prisma, key),
  });
}

/**
 * Creates when the translation is absent, otherwise updates with its current
 * token. The key generation and source version are read at call time too.
 */
export async function saveTranslationLatest(
  registry: LocalizationRegistryService,
  prisma: Prisma,
  actor: LocalizationActor,
  input: { key: string; locale: string; value: string },
) {
  const key = await prisma.localizationKey.findUniqueOrThrow({
    where: { key: input.key },
  });
  return registry.saveTranslation(actor, {
    ...input,
    keyGenerationId: key.id,
    sourceVersion: key.sourceVersion,
    expected: await translationToken(prisma, input.key, input.locale),
  });
}

export async function removeTranslationLatest(
  registry: LocalizationRegistryService,
  prisma: Prisma,
  actor: LocalizationActor,
  input: { key: string; locale: string },
) {
  const token = await translationToken(prisma, input.key, input.locale);
  if (!token) return false;
  return registry.removeTranslation(actor, { ...input, expected: token });
}
