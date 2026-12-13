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
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { AuthUser, JwtAuthGuard, type AuthenticatedUser } from '@api/core/auth';
import {
  Permission,
  PermissionsGuard,
  RequirePermissions,
} from '@api/core/authorization';
import {
  LocalizationError,
  type LocalizationActor,
} from '../domain/localization.rules';
import { LocalizationCatalogService } from '../infrastructure/localization-catalog.service';
import {
  LocalizationRegistryService,
  type KeyView,
  type TranslationView,
} from '../infrastructure/localization-registry.service';

const ORIGINS = ['SYSTEM', 'CUSTOM'] as const;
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

  @Query(() => [AdminLanguageModel])
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(Permission.LocalizationLanguagesManage)
  adminLocalizationLanguages(@AuthUser() actor: AuthenticatedUser) {
    return this.execute(this.registry.listLanguages(this.toActor(actor)));
  }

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
  createLocalizationLanguage(
    @AuthUser() actor: AuthenticatedUser,
    @Args('input') input: CreateLanguageInput,
  ) {
    return this.execute(
      this.registry.createLanguage(this.toActor(actor), { ...input }),
    );
  }

  @RequireAdminOperation()
  @Mutation(() => AdminLanguageModel)
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(Permission.LocalizationLanguagesManage)
  updateLocalizationLanguageName(
    @AuthUser() actor: AuthenticatedUser,
    @Args('code') code: string,
    @Args('name') name: string,
  ) {
    return this.execute(
      this.registry.updateLanguageName(this.toActor(actor), code, name),
    );
  }

  @RequireAdminOperation()
  @Mutation(() => AdminLanguageModel)
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(Permission.LocalizationLanguagesManage)
  setLocalizationLanguageActive(
    @AuthUser() actor: AuthenticatedUser,
    @Args('code') code: string,
    @Args('active') active: boolean,
  ) {
    return this.execute(
      this.registry.setLanguageActive(this.toActor(actor), code, active),
    );
  }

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
  ) {
    await this.execute(
      this.registry.updateCustomKeySource(this.toActor(actor), {
        key,
        sourceUk,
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
    @Args('context', { nullable: true }) context?: string,
  ) {
    await this.execute(
      this.registry.updateKeyContext(this.toActor(actor), {
        key,
        context: context ?? null,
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
  ) {
    return this.execute(
      this.registry.deleteCustomKey(this.toActor(actor), key),
    );
  }

  @RequireAdminOperation()
  @Mutation(() => Boolean)
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(Permission.LocalizationTranslationsManage)
  async saveLocalizationTranslation(
    @AuthUser() actor: AuthenticatedUser,
    @Args('input') input: SaveTranslationInput,
  ) {
    await this.execute(
      this.registry.saveTranslation(this.toActor(actor), { ...input }),
    );
    return true;
  }

  @RequireAdminOperation()
  @Mutation(() => Boolean)
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(Permission.LocalizationTranslationsManage)
  removeLocalizationTranslation(
    @AuthUser() actor: AuthenticatedUser,
    @Args('key') key: string,
    @Args('locale') locale: string,
  ) {
    return this.execute(
      this.registry.removeTranslation(this.toActor(actor), { key, locale }),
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
          throw new ConflictException(error.message);
      }
    }
  }
}
