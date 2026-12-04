/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: News Composition
 * 📄 File: apps/api/src/composition/news-delivery/news-author-candidates.model.ts
 *
 * 🎯 Purpose:
 * GraphQL shapes of the News author picker: a bounded page of candidates and the
 * named authors of listed articles, with the minimal projection.
 *
 * ⚠️ Important:
 * No e-mail, status or credential fields. Read only by news.publish holders.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { Field, ID, Int, ObjectType } from '@nestjs/graphql';

@ObjectType('NewsAuthorCandidate')
export class NewsAuthorCandidateModel {
  @Field(() => ID) id!: string;
  @Field() username!: string;
  @Field(() => String, { nullable: true }) displayName!: string | null;
}

@ObjectType('NewsAuthorCandidatePage')
export class NewsAuthorCandidatePageModel {
  @Field(() => [NewsAuthorCandidateModel]) items!: NewsAuthorCandidateModel[];
  @Field(() => Int) total!: number;
  @Field(() => Int) page!: number;
  @Field(() => Int) pageSize!: number;
  @Field(() => Int) totalPages!: number;
}
