/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Localization
 * 📄 File: apps/api/src/modules/localization/presentation/localization.resolver.ts
 *
 * 🎯 Purpose:
 * GraphQL of the localization registry: public read of active locales and the
 * published catalog, and administration behind JwtAuthGuard, PermissionsGuard
 * and the administrative session boundary.
 *
 * ⚠️ Important:
 * • Public queries expose published, fresh, valid messages only; no fingerprints,
 *   no history, no permissions.
 * • Language deletion and system-key synchronization are not exposed here.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { RequireAdminOperation } from '@api/core/admin-elevation/admin-operation.decorator';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  UseGuards,
} from '@nestjs/common';
import {
  Args,
  Field,
  ID,
  InputType,
  Int,
  Mutation,
  ObjectType,
  Query,
  Resolver,
} from '@nestjs/graphql';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { GraphQLError } from 'graphql';
import { AuthUser, JwtAuthGuard, type AuthenticatedUser } from '@api/core/auth';
import {
  Permission,
  PermissionsGuard,
  RequirePermissions,
} from '@api/core/authorization';
import {
  LocalizationError,
  type ExpectedRevision,
  type LocalizationActor,
  type RevisionConflictDetails,
} from '../domain/localization.rules';
import { LocalizationCatalogService } from '../infrastructure/localization-catalog.service';
import {
  LocalizationRegistryService,
  type KeyView,
  type TranslationView,
} from '../infrastructure/localization-registry.service';

const ORIGINS = ['SYSTEM', 'CUSTOM'] as const;

/** Token of an existing record: both fields are required together. */
function expectedRevision(
  version: number,
  generationId: string,
): ExpectedRevision {
  return { version, generationId };
}

/** Create-only (both absent) or update (both present); one field alone is invalid. */
function optionalRevision(
  version: number | null | undefined,
  generationId: string | null | undefined,
): ExpectedRevision | null {
  if (version == null && generationId == null) return null;
  if (version == null || generationId == null)
    throw new BadRequestException(
      'expectedVersion and expectedGenerationId must be sent together.',
    );
  return expectedRevision(version, generationId);
}
const STATUSES = ['FRESH', 'STALE', 'MISSING'] as const;

@InputType()
class CreateLanguageInput {
  @Field() @IsString() @MaxLength(16) code!: string;
  @Field() @IsString() @MaxLength(80) name!: string;
}

@InputType()
class KeyFilterInput {
  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  search?: string;
  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  namespace?: string;
  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsIn(ORIGINS)
  origin?: string;
  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(16)
  locale?: string;
  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsIn(STATUSES)
  status?: string;
  @Field(() => Boolean, { nullable: true })
  includeRetired?: boolean;
  @Field(() => Int, { nullable: true }) page?: number;
  @Field(() => Int, { nullable: true }) pageSize?: number;
}

@InputType()
class CreateKeyInput {
  @Field() @IsString() @MaxLength(200) key!: string;
  @Field() @IsString() @MaxLength(2000) sourceUk!: string;
  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  context?: string;
}

@InputType()
class SaveTranslationInput {
  @Field() @IsString() @MaxLength(200) key!: string;
  @Field() @IsString() @MaxLength(16) locale!: string;
  @Field() @IsString() @MaxLength(2000) value!: string;
  /** Identity of the key row the editor saw: a recreated key has another id. */
  @Field(() => ID) @IsString() expectedKeyGenerationId!: string;
  /** Source text version the editor saw (sourceVersion, not the key revision). */
  @Field(() => Int) @IsInt() @Min(1) expectedSourceVersion!: number;
  /** Omit both token fields to create; send both to change an existing translation. */
  @Field(() => Int, { nullable: true })
  @IsOptional()
  @IsInt()
  @Min(1)
  expectedVersion?: number;
  @Field(() => ID, { nullable: true })
  @IsOptional()
  @IsString()
  expectedGenerationId?: string;
}

@ObjectType('AdminLocalizationOverview', {
  description:
    'Aggregate counts for the Localization Center overview (read-only).',
})
class AdminLocalizationOverviewModel {
  @Field(() => Int) languageTotal!: number;
  @Field(() => Int) activeLanguageTotal!: number;
  @Field(() => Int) liveKeyTotal!: number;
  @Field(() => Int) retiredKeyTotal!: number;
  @Field(() => Int) systemKeyTotal!: number;
  @Field(() => Int) customKeyTotal!: number;
}

@ObjectType('AdminLocalizationHistoryPage', {
  description: 'Append-only translation history, one page (read-only).',
})
class AdminLocalizationHistoryPageModel {
  @Field(() => [HistoryEntryModel]) items!: HistoryEntryModel[];
  @Field(() => Int) total!: number;
  @Field(() => Int) page!: number;
  @Field(() => Int) pageSize!: number;
}

const HISTORY_ACTIONS = [
  'CREATED',
  'UPDATED',
  'REMOVED',
  'KEY_REMOVED',
] as const;

@InputType()
class HistoryFilterInput {
  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  keyCode?: string;
  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(16)
  languageCode?: string;
  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsIn(HISTORY_ACTIONS)
  action?: string;
  @Field(() => Int, { nullable: true }) page?: number;
  @Field(() => Int, { nullable: true }) pageSize?: number;
}

@ObjectType('LocalizationMessage')
class LocalizationMessageModel {
  @Field() key!: string;
  @Field() value!: string;
}

@ObjectType('LocalizationCatalog', {
  description: 'Published interface messages for one active language.',
})
class LocalizationCatalogModel {
  @Field() locale!: string;
  @Field(() => Int) version!: number;
  @Field(() => [LocalizationMessageModel])
  messages!: LocalizationMessageModel[];
}

@ObjectType('LocalizationActiveLocale')
class ActiveLocaleModel {
  @Field() code!: string;
  @Field() name!: string;
  @Field() isPrimary!: boolean;
}

@ObjectType('AdminLocalizationCoverage')
class CoverageModel {
  @Field(() => Int) totalKeys!: number;
  @Field(() => Int) fresh!: number;
  @Field(() => Int) stale!: number;
  @Field(() => Int) missing!: number;
}

@ObjectType('AdminLocalizationLanguage')
class AdminLanguageModel {
  @Field(() => ID) id!: string;
  @Field(() => Int) version!: number;
  @Field(() => ID) generationId!: string;
  @Field() code!: string;
  @Field() name!: string;
  @Field() isActive!: boolean;
  @Field() isPrimary!: boolean;
  @Field(() => CoverageModel) coverage!: CoverageModel;
  @Field() updatedAt!: Date;
}

@ObjectType('AdminLocalizationDependency')
class DependencyModel {
  @Field() category!: string;
  @Field() model!: string;
  @Field(() => Int) count!: number;
}

@ObjectType('AdminLocalizationDeletionPreview', {
  description: 'Read-only consequences of deleting a language.',
})
class DeletionPreviewModel {
  @Field() code!: string;
  @Field() name!: string;
  @Field() isActive!: boolean;
  @Field() isPrimary!: boolean;
  @Field(() => Int) translationCount!: number;
  @Field(() => [DependencyModel]) dependencies!: DependencyModel[];
  @Field() canDelete!: boolean;
  @Field(() => [String]) blockers!: string[];
}

@ObjectType('AdminLocalizationTranslation')
class TranslationModel {
  @Field(() => Int) version!: number;
  @Field(() => ID) generationId!: string;
  @Field() locale!: string;
  @Field() value!: string;
  @Field() status!: string;
  @Field() invalid!: boolean;
  @Field(() => Int) sourceVersion!: number;
  @Field() updatedAt!: Date;
  @Field(() => String, { nullable: true }) updatedById!: string | null;
}

@ObjectType('AdminLocalizationKey')
class AdminKeyModel {
  @Field(() => ID) id!: string;
  @Field(() => Int) version!: number;
  @Field(() => ID) generationId!: string;
  @Field() key!: string;
  @Field() namespace!: string;
  @Field() origin!: string;
  @Field() sourceUk!: string;
  @Field(() => Int) sourceVersion!: number;
  @Field(() => String, { nullable: true }) context!: string | null;
  @Field(() => Date, { nullable: true }) retiredAt!: Date | null;
  @Field() updatedAt!: Date;
  @Field(() => [TranslationModel]) translations!: TranslationModel[];
  @Field(() => String, { nullable: true }) selectedStatus!: string | null;
}

@ObjectType('AdminLocalizationKeyPage')
class KeyPageModel {
  @Field(() => [AdminKeyModel]) items!: AdminKeyModel[];
  @Field(() => Int) total!: number;
  @Field(() => Int) page!: number;
  @Field(() => Int) pageSize!: number;
}

@ObjectType('AdminLocalizationKeyDeletion')
class KeyDeletionModel {
  @Field(() => Int) translationsRemoved!: number;
}

@ObjectType('AdminLocalizationHistoryEntry', {
  description: 'Restricted history of one translation value.',
})
class HistoryEntryModel {
  @Field(() => ID) id!: string;
  @Field() keyCode!: string;
  @Field() languageCode!: string;
  @Field() action!: string;
  @Field(() => String, { nullable: true }) previousValue!: string | null;
  @Field(() => String, { nullable: true }) newValue!: string | null;
  @Field(() => Int) sourceVersion!: number;
  @Field() actorId!: string;
  @Field(() => String, { nullable: true }) auditRecordId!: string | null;
  @Field() createdAt!: Date;
}

/** Stable CONFLICT for the client: the reason and versions, never administrative values. */
function conflictError(
  message: string,
  details: RevisionConflictDetails,
): GraphQLError {
  return new GraphQLError(message, {
    extensions: { code: 'CONFLICT', revisionConflict: details },
  });
}

@Resolver()
export class LocalizationResolver {
  constructor(
    private readonly catalog: LocalizationCatalogService,
    private readonly registry: LocalizationRegistryService,
  ) {}

  @Query(() => LocalizationCatalogModel)
  async localizationCatalog(@Args('locale') locale: string) {
    return this.execute(this.catalog.publishedCatalog(locale));
  }

  @Query(() => [ActiveLocaleModel])
  async localizationActiveLocales() {
    return this.execute(this.catalog.activeLocales());
  }

  @RequireAdminOperation()
  @Query(() => AdminLocalizationOverviewModel)
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(Permission.LocalizationLanguagesManage)
  adminLocalizationOverview(@AuthUser() actor: AuthenticatedUser) {
    return this.execute(this.registry.overview(this.toActor(actor)));
  }

  @RequireAdminOperation()
  @Query(() => [AdminLanguageModel])
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(Permission.LocalizationLanguagesManage)
  adminLocalizationLanguages(@AuthUser() actor: AuthenticatedUser) {
    return this.execute(this.registry.listLanguages(this.toActor(actor)));
  }

  @RequireAdminOperation()
  @Query(() => DeletionPreviewModel)
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(Permission.LocalizationLanguagesManage)
  adminLocalizationLanguageDeletionPreview(
    @AuthUser() actor: AuthenticatedUser,
    @Args('code') code: string,
  ) {
    return this.execute(
      this.registry.deletionPreview(this.toActor(actor), code),
    );
  }

  @RequireAdminOperation()
  @Mutation(() => AdminLanguageModel)
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(Permission.LocalizationLanguagesManage)
  async createLocalizationLanguage(
    @AuthUser() actor: AuthenticatedUser,
    @Args('input') input: CreateLanguageInput,
  ) {
    const created = await this.execute(
      this.registry.createLanguage(this.toActor(actor), { ...input }),
    );
    return this.languageByCode(actor, created.code);
  }

  @RequireAdminOperation()
  @Mutation(() => AdminLanguageModel)
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(Permission.LocalizationLanguagesManage)
  async updateLocalizationLanguageName(
    @AuthUser() actor: AuthenticatedUser,
    @Args('code') code: string,
    @Args('name') name: string,
    @Args('expectedVersion', { type: () => Int }) expectedVersion: number,
    @Args('expectedGenerationId', { type: () => ID })
    expectedGenerationId: string,
  ) {
    await this.execute(
      this.registry.updateLanguageName(
        this.toActor(actor),
        code,
        name,
        expectedRevision(expectedVersion, expectedGenerationId),
      ),
    );
    return this.languageByCode(actor, code);
  }

  @RequireAdminOperation()
  @Mutation(() => AdminLanguageModel)
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(Permission.LocalizationLanguagesManage)
  async setLocalizationLanguageActive(
    @AuthUser() actor: AuthenticatedUser,
    @Args('code') code: string,
    @Args('active') active: boolean,
    @Args('expectedVersion', { type: () => Int }) expectedVersion: number,
    @Args('expectedGenerationId', { type: () => ID })
    expectedGenerationId: string,
  ) {
    await this.execute(
      this.registry.setLanguageActive(
        this.toActor(actor),
        code,
        active,
        expectedRevision(expectedVersion, expectedGenerationId),
      ),
    );
    return this.languageByCode(actor, code);
  }

  @RequireAdminOperation()
  @Query(() => KeyPageModel)
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(Permission.LocalizationKeysManage)
  async adminLocalizationKeys(
    @AuthUser() actor: AuthenticatedUser,
    @Args('filter', { nullable: true }) filter?: KeyFilterInput,
  ) {
    const page = await this.execute(
      this.registry.listKeys(this.toActor(actor), {
        ...filter,
        origin: filter?.origin as 'SYSTEM' | 'CUSTOM' | undefined,
        status: filter?.status as 'FRESH' | 'STALE' | 'MISSING' | undefined,
      }),
    );
    return { ...page, items: page.items.map((item) => this.keyModel(item)) };
  }

  @RequireAdminOperation()
  @Mutation(() => AdminKeyModel)
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(Permission.LocalizationKeysManage)
  async createLocalizationKey(
    @AuthUser() actor: AuthenticatedUser,
    @Args('input') input: CreateKeyInput,
  ) {
    const created = await this.execute(
      this.registry.createCustomKey(this.toActor(actor), { ...input }),
    );
    return this.keyModel(
      await this.execute(
        this.registry.getKey(this.toActor(actor), created.key),
      ),
    );
  }

  @RequireAdminOperation()
  @Mutation(() => AdminKeyModel)
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(Permission.LocalizationKeysManage)
  async updateLocalizationKeySource(
    @AuthUser() actor: AuthenticatedUser,
    @Args('key') key: string,
    @Args('sourceUk') sourceUk: string,
    @Args('expectedVersion', { type: () => Int }) expectedVersion: number,
    @Args('expectedGenerationId', { type: () => ID })
    expectedGenerationId: string,
  ) {
    await this.execute(
      this.registry.updateCustomKeySource(this.toActor(actor), {
        key,
        sourceUk,
        expected: expectedRevision(expectedVersion, expectedGenerationId),
      }),
    );
    return this.keyModel(
      await this.execute(this.registry.getKey(this.toActor(actor), key)),
    );
  }

  @RequireAdminOperation()
  @Mutation(() => AdminKeyModel)
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(Permission.LocalizationKeysManage)
  async updateLocalizationKeyContext(
    @AuthUser() actor: AuthenticatedUser,
    @Args('key') key: string,
    @Args('expectedVersion', { type: () => Int }) expectedVersion: number,
    @Args('expectedGenerationId', { type: () => ID })
    expectedGenerationId: string,
    @Args('context', { nullable: true }) context?: string,
  ) {
    await this.execute(
      this.registry.updateKeyContext(this.toActor(actor), {
        key,
        context: context ?? null,
        expected: expectedRevision(expectedVersion, expectedGenerationId),
      }),
    );
    return this.keyModel(
      await this.execute(this.registry.getKey(this.toActor(actor), key)),
    );
  }

  @RequireAdminOperation()
  @Mutation(() => KeyDeletionModel)
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(Permission.LocalizationKeysManage)
  deleteLocalizationKey(
    @AuthUser() actor: AuthenticatedUser,
    @Args('key') key: string,
    @Args('expectedVersion', { type: () => Int }) expectedVersion: number,
    @Args('expectedGenerationId', { type: () => ID })
    expectedGenerationId: string,
  ) {
    return this.execute(
      this.registry.deleteCustomKey(this.toActor(actor), {
        key,
        expected: expectedRevision(expectedVersion, expectedGenerationId),
      }),
    );
  }

  /**
   * Creates (both token fields omitted) or updates (both fields required) one
   * translation. Changing an existing translation without a token is refused.
   */
  /** Returns the refreshed translation read model with its new version and generation. */
  @RequireAdminOperation()
  @Mutation(() => TranslationModel)
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(Permission.LocalizationTranslationsManage)
  async saveLocalizationTranslation(
    @AuthUser() actor: AuthenticatedUser,
    @Args('input') input: SaveTranslationInput,
  ) {
    const {
      expectedVersion,
      expectedGenerationId,
      expectedKeyGenerationId,
      expectedSourceVersion,
      ...rest
    } = input;
    return this.execute(
      this.registry.saveTranslation(this.toActor(actor), {
        ...rest,
        keyGenerationId: expectedKeyGenerationId,
        sourceVersion: expectedSourceVersion,
        expected: optionalRevision(expectedVersion, expectedGenerationId),
      }),
    );
  }

  @RequireAdminOperation()
  @Mutation(() => Boolean)
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(Permission.LocalizationTranslationsManage)
  removeLocalizationTranslation(
    @AuthUser() actor: AuthenticatedUser,
    @Args('key') key: string,
    @Args('locale') locale: string,
    @Args('expectedVersion', { type: () => Int }) expectedVersion: number,
    @Args('expectedGenerationId', { type: () => ID })
    expectedGenerationId: string,
  ) {
    return this.execute(
      this.registry.removeTranslation(this.toActor(actor), {
        key,
        locale,
        expected: expectedRevision(expectedVersion, expectedGenerationId),
      }),
    );
  }

  @RequireAdminOperation()
  @RequireAdminOperation()
  @Query(() => AdminLocalizationHistoryPageModel)
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(Permission.LocalizationHistoryRead)
  adminLocalizationHistory(
    @AuthUser() actor: AuthenticatedUser,
    @Args('filter', { nullable: true }) filter?: HistoryFilterInput,
  ) {
    return this.execute(
      this.registry.historyPage(this.toActor(actor), {
        keyCode: filter?.keyCode,
        languageCode: filter?.languageCode,
        action: filter?.action,
        page: filter?.page,
        pageSize: filter?.pageSize,
      }),
    );
  }

  @Query(() => [HistoryEntryModel])
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(Permission.LocalizationHistoryRead)
  localizationTranslationHistory(
    @AuthUser() actor: AuthenticatedUser,
    @Args('key') key: string,
    @Args('locale') locale: string,
  ) {
    return this.execute(
      this.registry.translationHistory(this.toActor(actor), { key, locale }),
    );
  }

  /** Re-reads a language through the admin list, so the coverage fields are present. */
  private async languageByCode(
    actor: AuthenticatedUser,
    code: string,
  ): Promise<AdminLanguageModel> {
    const languages = await this.execute(
      this.registry.listLanguages(this.toActor(actor)),
    );
    const found = languages.find(
      (language) => language.code.toLowerCase() === code.toLowerCase(),
    );
    if (!found) throw new NotFoundException('Language not found.');
    return Object.assign(new AdminLanguageModel(), found);
  }

  private keyModel(view: KeyView): AdminKeyModel {
    return Object.assign(new AdminKeyModel(), view, {
      translations: view.translations.map((translation: TranslationView) =>
        Object.assign(new TranslationModel(), translation),
      ),
    });
  }

  private toActor(actor: AuthenticatedUser): LocalizationActor {
    return {
      id: actor.id,
      permissions: actor.permissions,
      sessionId: actor.sessionId,
    };
  }

  private async execute<T>(operation: Promise<T>): Promise<T> {
    try {
      return await operation;
    } catch (error) {
      if (!(error instanceof LocalizationError)) throw error;
      switch (error.code) {
        case 'ACCESS_DENIED':
          throw new ForbiddenException(error.message);
        case 'NOT_FOUND':
          throw new NotFoundException(error.message);
        case 'INVALID_INPUT':
          throw new BadRequestException(error.message);
        case 'CONFLICT':
          if (error.details) throw conflictError(error.message, error.details);
          throw new ConflictException(error.message);
      }
    }
  }
}
