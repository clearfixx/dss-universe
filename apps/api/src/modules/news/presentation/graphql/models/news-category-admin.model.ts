/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: News Presentation
 * 📄 File: apps/api/src/modules/news/presentation/graphql/models/news-category-admin.model.ts
 * 🎯 Purpose: Command Deck projection of a News category: switches, access groups, SEO and counter.
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import {
  Field,
  GraphQLISODateTime,
  ID,
  Int,
  ObjectType,
  registerEnumType,
} from '@nestjs/graphql';
import { NewsPostTypeModel } from './news-delivery.enums';

export enum NewsCategoryAccessModeModel {
  PUBLIC = 'PUBLIC',
  RESTRICTED = 'RESTRICTED',
}

registerEnumType(NewsCategoryAccessModeModel, {
  name: 'NewsCategoryAccessMode',
});

@ObjectType('NewsAudienceOption')
export class NewsAudienceOptionModel {
  /** role:<name> or group:<key>, as the access module reports viewers. */
  @Field() key!: string;
  @Field() label!: string;
}

@ObjectType('NewsAudienceOptions')
export class NewsAudienceOptionsModel {
  @Field(() => [NewsAudienceOptionModel]) roles!: NewsAudienceOptionModel[];
  @Field(() => [NewsAudienceOptionModel]) groups!: NewsAudienceOptionModel[];
}

@ObjectType('NewsCategorySeo')
export class NewsCategorySeoModel {
  @Field(() => String, { nullable: true }) title!: string | null;
  @Field(() => String, { nullable: true }) description!: string | null;
  @Field(() => String, { nullable: true }) keywords!: string | null;
  @Field(() => String, { nullable: true }) ogTitle!: string | null;
  @Field(() => String, { nullable: true }) ogDescription!: string | null;
  @Field(() => ID, { nullable: true }) ogImageMediaId!: string | null;
}

@ObjectType('NewsCategorySwitches')
export class NewsCategorySwitchesModel {
  /** false = hidden: admins only, everyone else gets 404. */
  @Field() active!: boolean;
  @Field() allowComments!: boolean;
  /** false = left out of site search. */
  @Field() searchable!: boolean;
  /** false = search engines are asked not to index (noindex). */
  @Field() allowIndexing!: boolean;
  @Field() allowRating!: boolean;
}

/** Public head metadata of one category: visible to guests only. */
@ObjectType('NewsCategoryPublicMeta')
export class NewsCategoryPublicMetaModel {
  @Field() name!: string;
  @Field() slug!: string;
  /** Lucide icon name (kebab-case), e.g. 'newspaper'. */
  @Field(() => String, { nullable: true }) icon!: string | null;
  @Field(() => NewsCategorySeoModel) seo!: NewsCategorySeoModel;
  /** false = search engines are asked not to index (noindex). */
  @Field() allowIndexing!: boolean;
}

@ObjectType('ManagedNewsCategory')
export class ManagedNewsCategoryModel {
  @Field(() => ID) id!: string;
  @Field(() => ID, { nullable: true }) parentId!: string | null;
  @Field() name!: string;
  @Field() slug!: string;
  @Field(() => String, { nullable: true }) description!: string | null;
  @Field(() => String, { nullable: true }) icon!: string | null;
  @Field(() => ID, { nullable: true }) bannerMediaId!: string | null;
  @Field(() => Int) sortOrder!: number;
  @Field(() => NewsCategoryAccessModeModel)
  accessMode!: NewsCategoryAccessModeModel;
  @Field(() => [String]) audienceKeys!: string[];
  @Field(() => [NewsPostTypeModel]) allowedPostTypes!: NewsPostTypeModel[];
  @Field(() => NewsCategorySwitchesModel) switches!: NewsCategorySwitchesModel;
  @Field(() => NewsCategorySeoModel) seo!: NewsCategorySeoModel;
  /** Published News: own for a child, shared with children for a parent. */
  @Field(() => Int) articleCount!: number;
  @Field(() => Int) childCount!: number;
  @Field(() => GraphQLISODateTime) createdAt!: Date;
  @Field(() => GraphQLISODateTime) updatedAt!: Date;
}
