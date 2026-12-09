/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Localization
 * 📄 File: apps/api/src/modules/localization/presentation/localization.resolver.ts
 *
 * 🎯 Purpose:
 * GraphQL of the localization registry: public read of the published catalog
 * and permission-guarded administration.
 *
 * ⚠️ Important:
 * `localizationCatalog` is public on purpose and exposes published, fresh
 * translations only. Fingerprints are internal and never returned.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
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
import { IsOptional, IsString, MaxLength } from 'class-validator';
import { AuthUser, JwtAuthGuard, type AuthenticatedUser } from '@api/core/auth';
import {
  Permission,
  PermissionsGuard,
  RequirePermissions,
} from '@api/core/authorization';
import { SYSTEM_MESSAGES_UK } from '@dss/localization';
import {
  LocalizationError,
  type LocalizationActor,
} from '../domain/localization.rules';
import { LocalizationCatalogService } from '../infrastructure/localization-catalog.service';
import { LocalizationRegistryService } from '../infrastructure/localization-registry.service';

@InputType()
class CreateLanguageInput {
  @Field() @IsString() @MaxLength(16) code!: string;
  @Field() @IsString() @MaxLength(80) name!: string;
}

@InputType()
class CreateKeyInput {
  @Field() @IsString() @MaxLength(200) key!: string;
  @Field() @IsString() @MaxLength(2000) sourceUk!: string;
  @Field({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  context?: string;
}

@InputType()
class UpdateKeySourceInput {
  @Field() @IsString() @MaxLength(200) key!: string;
  @Field() @IsString() @MaxLength(2000) sourceUk!: string;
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

@ObjectType('AdminLocalizationLanguage')
class AdminLanguageModel {
  @Field(() => ID) id!: string;
  @Field() code!: string;
  @Field() name!: string;
  @Field() isActive!: boolean;
  @Field() isPrimary!: boolean;
  @Field() updatedAt!: Date;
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
}

@ObjectType('LocalizationSyncResult')
class SyncResultModel {
  @Field(() => Int) created!: number;
  @Field(() => Int) updated!: number;
  @Field(() => Int) retired!: number;
  @Field(() => Int) restored!: number;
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

  @Query(() => [AdminLanguageModel])
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(Permission.LocalizationLanguagesManage)
  adminLocalizationLanguages(@AuthUser() actor: AuthenticatedUser) {
    return this.execute(this.registry.listLanguages(this.toActor(actor)));
  }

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

  @Mutation(() => Boolean)
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(Permission.LocalizationLanguagesManage)
  deleteLocalizationLanguage(
    @AuthUser() actor: AuthenticatedUser,
    @Args('code') code: string,
  ) {
    return this.execute(
      this.registry.deleteLanguage(this.toActor(actor), code),
    );
  }

  @Query(() => [AdminKeyModel])
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(Permission.LocalizationKeysManage)
  adminLocalizationKeys(
    @AuthUser() actor: AuthenticatedUser,
    @Args('namespace', { nullable: true }) namespace?: string,
  ) {
    return this.execute(this.registry.listKeys(this.toActor(actor), namespace));
  }

  @Mutation(() => AdminKeyModel)
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(Permission.LocalizationKeysManage)
  createLocalizationKey(
    @AuthUser() actor: AuthenticatedUser,
    @Args('input') input: CreateKeyInput,
  ) {
    return this.execute(
      this.registry.createCustomKey(this.toActor(actor), { ...input }),
    );
  }

  @Mutation(() => AdminKeyModel)
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(Permission.LocalizationKeysManage)
  updateLocalizationKeySource(
    @AuthUser() actor: AuthenticatedUser,
    @Args('input') input: UpdateKeySourceInput,
  ) {
    return this.execute(
      this.registry.updateCustomKeySource(this.toActor(actor), { ...input }),
    );
  }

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

  @Mutation(() => SyncResultModel)
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(Permission.LocalizationKeysManage)
  syncSystemLocalizationKeys(@AuthUser() actor: AuthenticatedUser) {
    return this.execute(
      this.catalog.syncSystemKeys(this.toActor(actor), SYSTEM_MESSAGES_UK),
    );
  }

  private toActor(actor: AuthenticatedUser): LocalizationActor {
    return { id: actor.id, permissions: actor.permissions };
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
