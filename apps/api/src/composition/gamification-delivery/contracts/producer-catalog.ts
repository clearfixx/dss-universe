/** Closed current producer catalogue; no future-module events are fabricated. */
export const PRODUCER_PROFILES = [
  {
    id: 'reputation.qualification',
    version: 2,
    producer: 'dss.api.reputation',
    category: 'integration',
    sourceType: 'ReputationEntry',
    events: ['reputation.direct.changed.v1', 'reputation.direct.reversed.v1'],
    recipients: ['recipientId'],
    points: true,
    levels: false,
  },
  {
    id: 'news.publication',
    version: 1,
    producer: 'dss.api.news',
    category: 'domain',
    sourceType: 'NewsArticle',
    events: ['news.article.published.v1'],
    recipients: ['authorId', 'actorId'],
    points: true,
    levels: false,
  },
  {
    id: 'comments.lifetime',
    version: 1,
    producer: 'dss.api.comments',
    category: 'integration',
    sourceType: 'Comment',
    events: ['comments.comment.created.v1', 'comments.comment.tombstoned.v1'],
    recipients: ['authorId'],
    points: true,
    levels: false,
  },
  {
    id: 'forum.topics',
    version: 1,
    producer: 'dss.api.forum',
    category: 'integration',
    sourceType: 'ForumTopic',
    events: ['forum.topic.created.v1'],
    recipients: ['authorId'],
    points: true,
    levels: false,
  },
  {
    id: 'forum.replies',
    version: 1,
    producer: 'dss.api.forum',
    category: 'integration',
    sourceType: 'ForumPost',
    events: ['forum.post.created.v1'],
    recipients: ['authorId'],
    points: true,
    levels: false,
  },
  {
    id: 'forum.answers',
    version: 1,
    producer: 'dss.api.forum',
    category: 'integration',
    sourceType: 'ForumAnswerCredit',
    events: ['forum.answer.credited.v1'],
    recipients: ['authorId'],
    points: true,
    levels: false,
  },
  {
    id: 'research.publication',
    version: 1,
    producer: 'dss.api.research-lab',
    category: 'integration',
    sourceType: 'ResearchPage',
    events: [
      'research-lab.publication.qualify.v1',
      'research-lab.publication.withdraw.v1',
    ],
    recipients: ['authorId'],
    points: true,
    levels: false,
  },
  {
    id: 'points.ledger',
    version: 1,
    producer: 'dss.api.community-points',
    category: 'integration',
    sourceType: 'CommunityPointEntry',
    events: ['community-points.awarded.v1', 'community-points.reversed.v1'],
    recipients: ['userId'],
    points: false,
    levels: true,
  },
] as const;

export type ProducerProfile = (typeof PRODUCER_PROFILES)[number];
export const ROUTING_ELIGIBLE_COORDINATES = Symbol(
  'ROUTING_ELIGIBLE_COORDINATES',
);
export const CURRENT_PRODUCER_COORDINATES = Object.freeze(
  PRODUCER_PROFILES.flatMap((profile) =>
    profile.events.map((eventName: string) =>
      Object.freeze({ producer: profile.producer, eventName }),
    ),
  ),
);

// All currently seeded point-rule events have registered producer evidence.
export const DORMANT_POINT_EVENTS = [] as const;

export function profileForEvent(
  eventName: string,
): ProducerProfile | undefined {
  return PRODUCER_PROFILES.find((profile) =>
    (profile.events as readonly string[]).includes(eventName),
  );
}
