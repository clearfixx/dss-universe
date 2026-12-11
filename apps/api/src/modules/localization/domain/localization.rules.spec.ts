import { DEFAULT_LOCALE } from '@dss/localization';
import {
  assertPermission,
  findKeyPrefixCollision,
  isTranslationFresh,
  LocalizationError,
  namespaceOf,
  sourceFingerprint,
} from './localization.rules';

describe('translation freshness', () => {
  const fingerprintA = sourceFingerprint('A');
  const fingerprintB = sourceFingerprint('B');

  it('is fresh only for the current source revision', () => {
    expect(
      isTranslationFresh(
        { sourceHash: fingerprintA, sourceVersion: 1 },
        { sourceHash: fingerprintA, sourceVersion: 1 },
      ),
    ).toBe(true);
  });

  it('is stale after A -> B -> A even though the fingerprint returns to A', () => {
    const translationOnA = { sourceHash: fingerprintA, sourceVersion: 1 };
    const keyAfterReturn = { sourceHash: fingerprintA, sourceVersion: 3 };
    expect(isTranslationFresh(translationOnA, keyAfterReturn)).toBe(false);
  });

  it('is stale when the fingerprint differs', () => {
    expect(
      isTranslationFresh(
        { sourceHash: fingerprintA, sourceVersion: 2 },
        { sourceHash: fingerprintB, sourceVersion: 2 },
      ),
    ).toBe(false);
  });
});

describe('key prefix collisions', () => {
  it('detects a key that is a dotted prefix of an existing key, and the reverse', () => {
    expect(findKeyPrefixCollision('news.feed', ['news.feed.title'])).toBe(
      'news.feed.title',
    );
    expect(findKeyPrefixCollision('news.feed.title', ['news.feed'])).toBe(
      'news.feed',
    );
  });

  it('does not treat a shared text prefix as a collision', () => {
    expect(findKeyPrefixCollision('news.feedback', ['news.feed'])).toBeNull();
  });

  it('ignores the same key name', () => {
    expect(findKeyPrefixCollision('news.feed', ['news.feed'])).toBeNull();
  });
});

const OWNER = {
  id: 'owner',
  permissions: [
    'localization.languages.manage',
    'localization.keys.manage',
    'localization.translations.manage',
    'localization.history.read',
  ],
};

describe('localization rules', () => {
  const original = process.env.LOCALIZATION_ADMIN_ENABLED;

  afterEach(() => {
    if (original === undefined) delete process.env.LOCALIZATION_ADMIN_ENABLED;
    else process.env.LOCALIZATION_ADMIN_ENABLED = original;
  });

  it('fingerprints source text deterministically and changes with the text', () => {
    expect(sourceFingerprint('Основна')).toBe(sourceFingerprint('Основна'));
    expect(sourceFingerprint('Основна')).not.toBe(
      sourceFingerprint('Основна.'),
    );
    expect(sourceFingerprint('x')).toMatch(/^[0-9a-f]{64}$/);
  });

  it('takes the namespace from the first key segment', () => {
    expect(namespaceOf('locale.switcher.label')).toBe('locale');
    expect(namespaceOf('title')).toBe('title');
  });

  it('keeps Ukrainian as the primary locale', () => {
    expect(DEFAULT_LOCALE).toBe('uk');
  });

  it('checks the permission only, never a process environment flag', () => {
    expect(() =>
      assertPermission(
        { id: 'a', permissions: [] },
        'localization.keys.manage',
      ),
    ).toThrow(LocalizationError);
    expect(() =>
      assertPermission(OWNER, 'localization.keys.manage'),
    ).not.toThrow();
  });
});
