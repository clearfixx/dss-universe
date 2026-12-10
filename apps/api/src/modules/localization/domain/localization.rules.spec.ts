import { DEFAULT_LOCALE } from '@dss/localization';
import { AllowingTestAdminSession } from '../../../../test/support/allowing-admin-session';
import { UnavailableAdminSessionBoundary } from '../infrastructure/unavailable-admin-session-boundary';
import {
  assertPermission,
  type AdminSessionBoundary,
  LocalizationError,
  namespaceOf,
  sourceFingerprint,
} from './localization.rules';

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

describe('administrative session boundary', () => {
  it('denies every actor in production, including the owner and an environment flag set to true', async () => {
    process.env.LOCALIZATION_ADMIN_ENABLED = 'true';
    const boundary: AdminSessionBoundary =
      new UnavailableAdminSessionBoundary();
    await expect(
      boundary.require(OWNER, 'localization.keys.manage'),
    ).rejects.toMatchObject({ code: 'ACCESS_DENIED' });
    await expect(
      boundary.require(
        { id: 'guest', permissions: [] },
        'localization.keys.manage',
      ),
    ).rejects.toBeInstanceOf(LocalizationError);
    delete process.env.LOCALIZATION_ADMIN_ENABLED;
  });

  it('test-only boundary still requires the specific permission', async () => {
    const boundary = new AllowingTestAdminSession();
    await expect(
      boundary.require(
        { id: 'admin', permissions: [] },
        'localization.keys.manage',
      ),
    ).rejects.toMatchObject({
      code: 'ACCESS_DENIED',
    });
    await expect(
      boundary.require(OWNER, 'localization.keys.manage'),
    ).resolves.toBeUndefined();
  });
});
