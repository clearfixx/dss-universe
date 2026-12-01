import { Inject, Injectable } from '@nestjs/common';
import { ResearchSubscriptionTargetType, type Prisma } from '@prisma/client';
export { ResearchSubscriptionTargetType } from '@prisma/client';
import { PrismaService } from '@api/core/database';
import {
  PUBLIC_PROFILE_SUMMARY_READER,
  type PublicProfileSummaryReader,
} from '@api/modules/users';
import {
  RESEARCH_LAB_AUTHORITY_DECISIONS,
  type ResearchLabAuthorityDecisions,
} from '../contracts/research-lab-authority.contract';
import { ResearchLabCommandError } from '../domain/errors/research-lab-command.error';
import { researchAudience } from './research-audience';

@Injectable()
export class ResearchSubscriptionsService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(RESEARCH_LAB_AUTHORITY_DECISIONS)
    private readonly authority: ResearchLabAuthorityDecisions,
    @Inject(PUBLIC_PROFILE_SUMMARY_READER)
    private readonly profiles: PublicProfileSummaryReader,
  ) {}

  async subscribe(
    subscriberId: string,
    targetType: ResearchSubscriptionTargetType,
    targetId: string,
  ): Promise<boolean> {
    const pageWhere = await this.pageScope(subscriberId);
    await this.requireVisibleTarget(targetType, targetId, pageWhere);
    await this.prisma.researchSubscription.upsert({
      where: {
        subscriberId_targetType_targetId: {
          subscriberId,
          targetType,
          targetId,
        },
      },
      create: { subscriberId, targetType, targetId },
      update: {},
    });
    return true;
  }

  async unsubscribe(
    subscriberId: string,
    targetType: ResearchSubscriptionTargetType,
    targetId: string,
  ): Promise<boolean> {
    await this.pageScope(subscriberId);
    await this.prisma.researchSubscription.deleteMany({
      where: { subscriberId, targetType, targetId },
    });
    return false;
  }

  async isSubscribed(
    subscriberId: string,
    targetType: ResearchSubscriptionTargetType,
    targetId: string,
  ): Promise<boolean> {
    await this.pageScope(subscriberId);
    return (
      (await this.prisma.researchSubscription.findUnique({
        where: {
          subscriberId_targetType_targetId: {
            subscriberId,
            targetType,
            targetId,
          },
        },
        select: { id: true },
      })) !== null
    );
  }

  async list(subscriberId: string, limit = 50) {
    await this.pageScope(subscriberId);
    return this.prisma.researchSubscription.findMany({
      where: { subscriberId },
      select: { id: true, targetType: true, targetId: true, createdAt: true },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: Math.min(50, Math.max(1, limit)),
    });
  }

  private async pageScope(
    subscriberId: string,
  ): Promise<Prisma.ResearchPageWhereInput> {
    const facts = await this.authority.viewerFacts(subscriberId, new Date());
    if (!facts.authenticated)
      throw new ResearchLabCommandError(
        'ACCESS_DENIED',
        'Research subscriptions require an active member.',
      );
    return {
      state: 'ACTIVE',
      publishedRevision: { is: { state: 'PUBLISHED' } },
      ...researchAudience(facts.groups, true),
    };
  }

  private async requireVisibleTarget(
    targetType: ResearchSubscriptionTargetType,
    targetId: string,
    pageWhere: Prisma.ResearchPageWhereInput,
  ): Promise<void> {
    if (!targetId || targetId.trim() !== targetId)
      throw new ResearchLabCommandError(
        'INVALID_STATE',
        'Invalid Research subscription target.',
      );
    let exists = false;
    switch (targetType) {
      case ResearchSubscriptionTargetType.PAGE:
        exists = !!(await this.prisma.researchPage.findFirst({
          where: { ...pageWhere, id: targetId },
          select: { id: true },
        }));
        break;
      case ResearchSubscriptionTargetType.CATEGORY:
        exists = !!(await this.prisma.researchCategory.findFirst({
          where: { id: targetId, isActive: true },
          select: { id: true },
        }));
        break;
      case ResearchSubscriptionTargetType.MANUAL:
        exists = !!(await this.prisma.researchManual.findFirst({
          where: {
            id: targetId,
            isActive: true,
            chapters: { some: { page: pageWhere } },
          },
          select: { id: true },
        }));
        break;
      case ResearchSubscriptionTargetType.COLLECTION:
        exists = !!(await this.prisma.researchCollection.findFirst({
          where: {
            id: targetId,
            isActive: true,
            items: { some: { page: pageWhere } },
          },
          select: { id: true },
        }));
        break;
      case ResearchSubscriptionTargetType.TECHNOLOGY:
        exists = !!(await this.prisma.researchTechnology.findFirst({
          where: { id: targetId, pages: { some: { page: pageWhere } } },
          select: { id: true },
        }));
        break;
      case ResearchSubscriptionTargetType.AUTHOR:
        exists = (await this.profiles.read([targetId])).some(
          (profile) => profile.id === targetId,
        );
        break;
      default:
        throw new ResearchLabCommandError(
          'INVALID_STATE',
          'Invalid Research subscription type.',
        );
    }
    if (!exists)
      throw new ResearchLabCommandError(
        'NOT_FOUND',
        'Research subscription target was not found.',
      );
  }
}
