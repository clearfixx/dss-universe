/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: News Presentation
 * 📄 File: apps/api/src/modules/news/presentation/graphql/inputs/news-category.input.ts
 * 🎯 Purpose: Command Deck input for creating and editing News categories.
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { Field, ID, InputType, Int } from '@nestjs/graphql';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { NewsPostTypeModel } from '../models/news-delivery.enums';
import { NewsCategoryAccessModeModel } from '../models/news-category-admin.model';

@InputType()
export class NewsCategorySwitchesInput {
  /** false = hidden: admins only, everyone else gets 404. */
  @Field() @IsBoolean() active!: boolean;
  @Field() @IsBoolean() allowComments!: boolean;
  /** false = left out of site search. */
  @Field() @IsBoolean() searchable!: boolean;
  /** false = search engines are asked not to index (noindex). */
  @Field() @IsBoolean() allowIndexing!: boolean;
  @Field() @IsBoolean() allowRating!: boolean;
}

@InputType()
export class NewsCategorySeoInput {
  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(70)
  title?: string | null;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(180)
  description?: string | null;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  keywords?: string | null;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(95)
  ogTitle?: string | null;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  ogDescription?: string | null;

  @Field(() => ID, { nullable: true })
  @IsOptional()
  @IsUUID()
  ogImageMediaId?: string | null;
}

@InputType()
export class NewsCategoryInput {
  /** Null for a top-level category; another top-level category for a subcategory. */
  @Field(() => ID, { nullable: true })
  @IsOptional()
  @IsUUID()
  parentId?: string | null;

  @Field() @IsString() @MaxLength(80) name!: string;

  @Field() @IsString() @MaxLength(80) slug!: string;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string | null;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  icon?: string | null;

  @Field(() => ID, { nullable: true })
  @IsOptional()
  @IsUUID()
  bannerMediaId?: string | null;

  @Field(() => Int) @IsInt() @Min(0) @Max(10000) sortOrder!: number;

  @Field(() => NewsCategoryAccessModeModel)
  @IsEnum(NewsCategoryAccessModeModel)
  accessMode!: NewsCategoryAccessModeModel;

  /** Subject keys `role:<name>` or `group:<key>`; required when RESTRICTED. */
  @Field(() => [String])
  @IsArray()
  @MaxLength(64, { each: true })
  audienceKeys!: string[];

  @Field(() => [NewsPostTypeModel])
  @IsArray()
  @IsEnum(NewsPostTypeModel, { each: true })
  allowedPostTypes!: NewsPostTypeModel[];

  @Field(() => NewsCategorySwitchesInput)
  @ValidateNested()
  @Type(() => NewsCategorySwitchesInput)
  switches!: NewsCategorySwitchesInput;

  @Field(() => NewsCategorySeoInput)
  @ValidateNested()
  @Type(() => NewsCategorySeoInput)
  seo!: NewsCategorySeoInput;
}
