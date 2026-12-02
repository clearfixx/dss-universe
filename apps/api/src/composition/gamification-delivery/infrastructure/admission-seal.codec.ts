/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Gamification Delivery Codec
 * 📄 File: apps/api/src/composition/gamification-delivery/infrastructure/admission-seal.codec.ts
 * 🎯 Purpose: Encodes and verifies both closed Reputation admission versions.
 * 🧠 Responsibilities: Copies only declared data, binds identity and checks canonical bytes.
 * 🏗️ Architecture: Root infrastructure codec; no database or owner service calls.
 * ⚠️ Important: Encoding is not producer attestation; prepare must supply verified owned facts.
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { createHash, timingSafeEqual } from 'node:crypto';
import type {
  AchievementFactReference,
  QualifiedAchievementCommand,
  QualifiedAchievementEvent,
  QualifiedAchievementFact,
  VerifiedAchievementMapping,
} from '@api/modules/achievements';
import { isQualifiedAchievementCommand } from '@api/modules/achievements';
import { isQualifiedPointCommand } from '@api/modules/community-points';
import type {
  ReputationAdmissionSeal,
  GamificationAdmissionSeal,
  SourceAdmissionSeal,
} from '../contracts/admission-seal.types';
import {
  PRODUCER_PROFILES,
  type ProducerProfile,
} from '../contracts/producer-catalog';
import { ADMISSION_MAX_BYTES } from '../contracts/consumption.constants';
import { GAMIFICATION_DESTINATION } from '../contracts/routing.constants';
import {
  denseArray,
  exactRecord,
  invalidSeal,
  largeSeal,
  sealChoice,
  sealLiteral,
  sealText,
  sealUuid,
} from './admission-codec-validation';

const canonicalKeys = [
  'eventId',
  'eventName',
  'eventVersion',
  'producer',
  'sourceType',
  'sourceId',
  'occurredAt',
] as const;

function canonical(value: unknown): ReputationAdmissionSeal['canonical'] {
  const row = exactRecord(value, canonicalKeys);
  const occurredAt = sealText(row.occurredAt);
  const timestamp = Date.parse(occurredAt);
  if (
    !Number.isFinite(timestamp) ||
    new Date(timestamp).toISOString() !== occurredAt
  )
    invalidSeal();
  return {
    eventId: sealUuid(row.eventId),
    eventName: sealChoice(row.eventName, [
      'reputation.direct.changed.v1',
      'reputation.direct.reversed.v1',
    ]),
    eventVersion: sealLiteral(row.eventVersion, 1),
    producer: sealLiteral(row.producer, 'dss.api.reputation'),
    sourceType: sealLiteral(row.sourceType, 'ReputationEntry'),
    sourceId: sealText(row.sourceId),
    occurredAt,
  };
}

function event(value: unknown): QualifiedAchievementEvent {
  const row = exactRecord(value, [...canonicalKeys, 'payload']);
  const { payload: input, ...identity } = row;
  const header = canonical(identity);
  const reversed = header.eventName === 'reputation.direct.reversed.v1';
  const payload = exactRecord(
    input,
    reversed
      ? ['recipientId', 'value', 'reversesEntryId']
      : ['recipientId', 'value'],
  );
  if (payload.value !== -1 && payload.value !== 1) invalidSeal();
  return {
    ...header,
    payload: {
      recipientId: sealText(payload.recipientId),
      value: payload.value,
      ...(reversed
        ? { reversesEntryId: sealText(payload.reversesEntryId) }
        : {}),
    },
  };
}

function reference(
  value: unknown,
  producer = 'dss.api.reputation',
): AchievementFactReference {
  const row = exactRecord(value, ['producer', 'factId']);
  return {
    producer: sealLiteral(row.producer, producer),
    factId: sealUuid(row.factId),
  };
}

function fact(value: unknown): QualifiedAchievementFact {
  return sourceFact(value, 'dss.api.reputation', ['ReputationEntry', '@event']);
}

function sourceFact(
  value: unknown,
  producer: string,
  kinds: readonly string[],
): QualifiedAchievementFact {
  const row = exactRecord(value, [
    'producer',
    'sourceKind',
    'sourceId',
    'factId',
    'canonicalEventId',
    'revision',
    'action',
    'qualificationId',
    'qualificationRevision',
    'qualificationEventId',
    'qualificationFactId',
    'retiredThroughRevision',
    'predecessorWithdrawalFactId',
    'contractVersion',
  ]);
  return {
    producer: sealLiteral(row.producer, producer),
    sourceKind: sealChoice(row.sourceKind, kinds),
    sourceId: sealText(row.sourceId),
    factId: sealUuid(row.factId),
    canonicalEventId: sealUuid(row.canonicalEventId),
    revision: sealChoice(row.revision, ['1', '2']),
    action: sealChoice(row.action, ['QUALIFY', 'WITHDRAW']),
    qualificationId: sealUuid(row.qualificationId),
    qualificationRevision: sealLiteral(row.qualificationRevision, '1'),
    qualificationEventId: sealUuid(row.qualificationEventId),
    qualificationFactId: sealUuid(row.qualificationFactId),
    retiredThroughRevision: sealChoice(row.retiredThroughRevision, ['0', '1']),
    predecessorWithdrawalFactId: sealLiteral(
      row.predecessorWithdrawalFactId,
      null,
    ),
    contractVersion: sealLiteral(row.contractVersion, 1),
  };
}

function mapping(value: unknown): VerifiedAchievementMapping {
  const row = exactRecord(value, [
    'awardId',
    'qualification',
    'evidenceId',
    'evidenceDigest',
  ]);
  const digest = sealText(row.evidenceDigest);
  if (!/^[0-9a-f]{64}$/.test(digest)) invalidSeal();
  return {
    awardId: sealText(row.awardId),
    qualification: reference(row.qualification),
    evidenceId: sealText(row.evidenceId),
    evidenceDigest: digest,
  };
}

function command(value: unknown): QualifiedAchievementCommand {
  const row = exactRecord(
    value,
    ['event', 'facts', 'contribution'],
    ['mappings'],
  );
  const facts = denseArray(row.facts, 3);
  if (facts.length === 0) invalidSeal();
  return {
    event: event(row.event),
    facts: facts.map(fact),
    contribution: reference(row.contribution),
    ...(Object.hasOwn(row, 'mappings')
      ? { mappings: denseArray(row.mappings, 64).map(mapping) }
      : {}),
  };
}

function legacyProjection(value: unknown): ReputationAdmissionSeal {
  const row = exactRecord(value, [
    'codecVersion',
    'destination',
    'descriptor',
    'canonical',
    'applicability',
    'inputs',
  ]);
  const descriptor = exactRecord(row.descriptor, ['id', 'version']);
  const applicability = exactRecord(row.applicability, [
    'POINTS',
    'LEVELS',
    'ACHIEVEMENTS',
  ]);
  const inputs = exactRecord(row.inputs, ['ACHIEVEMENTS']);
  const achievements = exactRecord(inputs.ACHIEVEMENTS, ['codec', 'command']);
  const header = canonical(row.canonical);
  const owned = command(achievements.command);
  for (const key of canonicalKeys)
    if (header[key] !== owned.event[key]) invalidSeal();
  return {
    codecVersion: sealLiteral(row.codecVersion, 1),
    destination: sealLiteral(row.destination, GAMIFICATION_DESTINATION),
    descriptor: {
      id: sealLiteral(descriptor.id, 'reputation.qualification'),
      version: sealLiteral(descriptor.version, 1),
    },
    canonical: header,
    applicability: {
      POINTS: sealLiteral(applicability.POINTS, false),
      LEVELS: sealLiteral(applicability.LEVELS, false),
      ACHIEVEMENTS: sealLiteral(applicability.ACHIEVEMENTS, true),
    },
    inputs: {
      ACHIEVEMENTS: {
        codec: sealLiteral(achievements.codec, 'achievements.qualified.v1'),
        command: owned,
      },
    },
  };
}

/** Copy before the owner predicate: never evaluate accessors or recursively
 * encode unbounded supplied objects. The legacy encoder remains unchanged.
 */
function copyPointInput(
  value: unknown,
  depth = 0,
  budget = { remaining: 256 },
): unknown {
  if (depth > 7 || --budget.remaining < 0) invalidSeal();
  if (value === null || typeof value === 'boolean') return value;
  if (typeof value === 'string') return sealText(value);
  if (typeof value === 'number') {
    if (!Number.isSafeInteger(value)) invalidSeal();
    return value;
  }
  if (Array.isArray(value))
    return denseArray(value, 3).map((item) =>
      copyPointInput(item, depth + 1, budget),
    );
  if (!value || typeof value !== 'object') invalidSeal();
  const keys = Reflect.ownKeys(value);
  if (keys.length > 24 || keys.some((key) => typeof key !== 'string'))
    invalidSeal();
  const row = exactRecord(value, keys as string[]);
  return Object.fromEntries(
    Object.entries(row).map(([key, item]) => [
      key,
      copyPointInput(item, depth + 1, budget),
    ]),
  );
}

function projection(value: unknown): GamificationAdmissionSeal {
  const row = exactRecord(value, [
    'codecVersion',
    'destination',
    'descriptor',
    'canonical',
    'applicability',
    'inputs',
  ]);
  if (row.codecVersion === 1) return legacyProjection(value);
  sealLiteral(row.codecVersion, 2);
  const descriptor = exactRecord(row.descriptor, ['id', 'version']);
  if (descriptor.id !== 'reputation.qualification')
    return sourceProjection(row, descriptor);
  const applicability = exactRecord(row.applicability, [
    'POINTS',
    'LEVELS',
    'ACHIEVEMENTS',
  ]);
  const inputs = exactRecord(row.inputs, ['POINTS', 'ACHIEVEMENTS']);
  const pointsInput = exactRecord(inputs.POINTS, ['codec', 'command']);
  const achievementsInput = exactRecord(inputs.ACHIEVEMENTS, [
    'codec',
    'command',
  ]);
  const header = canonical(row.canonical);
  const achievements = command(achievementsInput.command);
  const points = copyPointInput(pointsInput.command);
  if (!isQualifiedPointCommand(points)) invalidSeal();
  for (const key of canonicalKeys)
    if (
      header[key] !== achievements.event[key] ||
      header[key] !== points.event[key]
    )
      invalidSeal();
  if (
    points.recipientId !== achievements.event.payload.recipientId ||
    points.event.value !== achievements.event.payload.value ||
    points.facts.length !== achievements.facts.length ||
    points.contribution?.producer !== achievements.contribution?.producer ||
    points.contribution?.factId !== achievements.contribution?.factId
  )
    invalidSeal();
  for (const fact of achievements.facts) {
    const owned = points.facts.find(
      (item) => item.producer === fact.producer && item.factId === fact.factId,
    );
    if (!owned) invalidSeal();
    for (const key of Object.keys(fact) as (keyof QualifiedAchievementFact)[])
      if (owned[key] !== fact[key]) invalidSeal();
  }
  const control = achievements.facts.some((fact) => fact.action === 'WITHDRAW');
  if (
    !points.facets.includes('CONTRIBUTION') ||
    points.facets.includes('CONTROL') !== control
  )
    invalidSeal();
  return {
    codecVersion: 2,
    destination: sealLiteral(row.destination, GAMIFICATION_DESTINATION),
    descriptor: {
      id: sealLiteral(descriptor.id, 'reputation.qualification'),
      version: sealLiteral(descriptor.version, 2),
    },
    canonical: header,
    applicability: {
      POINTS: sealLiteral(applicability.POINTS, true),
      LEVELS: sealLiteral(applicability.LEVELS, false),
      ACHIEVEMENTS: sealLiteral(applicability.ACHIEVEMENTS, true),
    },
    inputs: {
      POINTS: {
        codec: sealLiteral(pointsInput.codec, 'points.qualified.v1'),
        command: points,
      },
      ACHIEVEMENTS: {
        codec: sealLiteral(
          achievementsInput.codec,
          'achievements.qualified.v1',
        ),
        command: achievements,
      },
    },
  };
}

function sourceHeader(
  value: unknown,
  profile: ProducerProfile,
): ReputationAdmissionSeal['canonical'] {
  const row = exactRecord(value, canonicalKeys);
  const occurredAt = sealText(row.occurredAt);
  const time = Date.parse(occurredAt);
  if (!Number.isFinite(time) || new Date(time).toISOString() !== occurredAt)
    invalidSeal();
  return {
    eventId: sealUuid(row.eventId),
    eventName: sealChoice(row.eventName, profile.events),
    eventVersion: sealLiteral(row.eventVersion, 1),
    producer: sealLiteral(row.producer, profile.producer),
    sourceType: sealLiteral(row.sourceType, profile.sourceType),
    sourceId: sealText(row.sourceId),
    occurredAt,
  };
}

function sourceAchievementCommand(
  value: unknown,
  profile: ProducerProfile,
): QualifiedAchievementCommand {
  const row = exactRecord(value, ['event', 'facts', 'contribution']);
  const inputEvent = exactRecord(row.event, [...canonicalKeys, 'payload']);
  const header = sourceHeader(
    Object.fromEntries(canonicalKeys.map((key) => [key, inputEvent[key]])),
    profile,
  );
  const payload = exactRecord(inputEvent.payload, profile.recipients);
  const command = {
    event: {
      ...header,
      payload: Object.fromEntries(
        Object.entries(payload).map(([key, value]) => [key, sealText(value)]),
      ),
    },
    facts: denseArray(row.facts, 3).map((item) =>
      sourceFact(item, profile.producer, [profile.sourceType, '@event']),
    ),
    contribution:
      row.contribution === null && profile.id === 'research.publication'
        ? null
        : reference(row.contribution, profile.producer),
  };
  if (!isQualifiedAchievementCommand(command)) invalidSeal();
  return command;
}

function sourceProjection(
  row: Record<string, unknown>,
  descriptor: Record<string, unknown>,
): SourceAdmissionSeal {
  const profile = PRODUCER_PROFILES.find(
    (item) =>
      item.id === descriptor.id && item.id !== 'reputation.qualification',
  );
  if (!profile) invalidSeal();
  sealLiteral(descriptor.version, 1);
  const applicability = exactRecord(row.applicability, [
    'POINTS',
    'LEVELS',
    'ACHIEVEMENTS',
  ]);
  sealLiteral(applicability.POINTS, profile.points);
  sealLiteral(applicability.LEVELS, profile.levels);
  sealLiteral(applicability.ACHIEVEMENTS, true);
  const inputs = exactRecord(
    row.inputs,
    profile.points ? ['POINTS', 'ACHIEVEMENTS'] : ['LEVELS', 'ACHIEVEMENTS'],
  );
  const owned = exactRecord(inputs.ACHIEVEMENTS, ['codec', 'command']);
  sealLiteral(owned.codec, 'achievements.qualified.v1');
  const achievements = sourceAchievementCommand(owned.command, profile);
  const canonical = sourceHeader(row.canonical, profile);
  for (const key of canonicalKeys)
    if (canonical[key] !== achievements.event[key]) invalidSeal();
  const common = {
    codecVersion: 2 as const,
    destination: sealLiteral(row.destination, GAMIFICATION_DESTINATION),
    canonical,
  };
  const achievementsInput = {
    codec: 'achievements.qualified.v1' as const,
    command: achievements,
  };
  if (profile.points && profile.id !== 'reputation.qualification') {
    const input = exactRecord(inputs.POINTS, ['codec', 'command']);
    sealLiteral(input.codec, 'points.qualified.v1');
    const points = copyPointInput(input.command);
    if (!isQualifiedPointCommand(points)) invalidSeal();
    for (const key of canonicalKeys)
      if (canonical[key] !== points.event[key]) invalidSeal();
    if (
      points.recipientId !== achievements.event.payload.authorId ||
      points.event.value !== null ||
      points.facts.length !== achievements.facts.length ||
      points.contribution?.factId !== achievements.contribution?.factId ||
      points.contribution?.producer !== achievements.contribution?.producer
    )
      invalidSeal();
    for (const fact of achievements.facts) {
      const corresponding = points.facts.find(
        (item) =>
          item.producer === fact.producer && item.factId === fact.factId,
      );
      if (!corresponding) invalidSeal();
      for (const key of Object.keys(fact) as (keyof QualifiedAchievementFact)[])
        if (fact[key] !== corresponding[key]) invalidSeal();
    }
    const control = achievements.facts.some(
      (fact) => fact.action === 'WITHDRAW',
    );
    if (achievements.contribution === null) {
      if (
        profile.id !== 'research.publication' ||
        points.facets.length !== 1 ||
        points.facets[0] !== 'CONTROL'
      )
        invalidSeal();
    } else if (
      !points.facets.includes('CONTRIBUTION') ||
      points.facets.includes('CONTROL') !== control
    )
      invalidSeal();
    return {
      ...common,
      descriptor: { id: profile.id, version: 1 },
      applicability: { POINTS: true, LEVELS: false, ACHIEVEMENTS: true },
      inputs: {
        POINTS: { codec: 'points.qualified.v1', command: points },
        ACHIEVEMENTS: achievementsInput,
      },
    };
  }
  if (profile.id !== 'points.ledger') invalidSeal();
  const input = exactRecord(inputs.LEVELS, ['codec', 'command']);
  sealLiteral(input.codec, 'levels.event.v1');
  const command = exactRecord(input.command, [...canonicalKeys, 'userId']);
  const levelHeader = sourceHeader(
    Object.fromEntries(canonicalKeys.map((key) => [key, command[key]])),
    profile,
  );
  for (const key of canonicalKeys)
    if (canonical[key] !== levelHeader[key]) invalidSeal();
  const userId = sealText(command.userId);
  if (userId !== achievements.event.payload.userId) invalidSeal();
  return {
    ...common,
    descriptor: { id: 'points.ledger', version: 1 },
    applicability: { POINTS: false, LEVELS: true, ACHIEVEMENTS: true },
    inputs: {
      LEVELS: { codec: 'levels.event.v1', command: { ...levelHeader, userId } },
      ACHIEVEMENTS: achievementsInput,
    },
  };
}

// Only validated, copied, bounded data reaches this recursive encoder.
function ordered(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(ordered);
  if (value && typeof value === 'object') {
    const row = value as Record<string, unknown>;
    return Object.fromEntries(
      Object.keys(row)
        .sort()
        .map((key) => [key, ordered(row[key])]),
    );
  }
  return value;
}

export function encodeAdmissionSeal(value: unknown) {
  const seal = projection(value);
  const bytes = Buffer.from(JSON.stringify(ordered(seal)), 'utf8');
  if (bytes.byteLength > ADMISSION_MAX_BYTES) largeSeal();
  return {
    projection: seal,
    bytes,
    encodedBytes: bytes.byteLength,
    digest: createHash('sha256').update(bytes).digest(),
  };
}

export function verifyAdmissionSeal(
  value: unknown,
  digest: Uint8Array,
  encodedBytes: number,
): GamificationAdmissionSeal {
  const encoded = encodeAdmissionSeal(value);
  if (
    !(digest instanceof Uint8Array) ||
    digest.byteLength !== 32 ||
    !Number.isSafeInteger(encodedBytes) ||
    encoded.encodedBytes !== encodedBytes ||
    !timingSafeEqual(encoded.digest, Buffer.from(digest))
  )
    invalidSeal();
  return encoded.projection;
}

// A seal has a checksum, not a magic wand. Producer proof still boards separately. 🛰️
