/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Users
 * 📄 File: apps/api/src/modules/users/presentation/graphql/resolvers/viewer-social-links.resolver.ts
 *
 * 🎯 Purpose:
 * The owner's own social links on `Viewer`.
 *
 * ⚠️ Important:
 * `Viewer` extends `User`, but the request-scoped `User` field resolver does
 * not answer for it: the field returned null and the whole settings query
 * failed. The owner sees every own link, so no privacy filter applies.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { Parent, ResolveField, Resolver } from '@nestjs/graphql';

import { UserSocialLinksService } from '../../../application/services/user-social-links.service';
import { UserSocialLinkModel } from '../models/user-social-link.model';
import { ViewerModel } from '../models/viewer.model';

@Resolver(() => ViewerModel)
export class ViewerSocialLinksResolver {
  constructor(private readonly links: UserSocialLinksService) {}

  @ResolveField('socialLinks', () => [UserSocialLinkModel])
  async socialLinks(
    @Parent() viewer: ViewerModel,
  ): Promise<UserSocialLinkModel[]> {
    const byUser = await this.links.getManyByUserIds([viewer.id]);
    return byUser.get(viewer.id) ?? [];
  }
}
