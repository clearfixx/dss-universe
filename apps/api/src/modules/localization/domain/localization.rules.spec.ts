import { DEFAULT_LOCALE } from '@dss/localization';
import {
  assertAdministrationAllowed,
  isAdministrationEnabled,
  LocalizationError,
  namespaceOf,
  sourceFingerprint,
} from './localization.rules';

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

  it('blocks administration unless the flag is explicitly enabled', () => {
    delete process.env.LOCALIZATION_ADMIN_ENABLED;
    expect(isAdministrationEnabled()).toBe(false);
    expect(() =>
      assertAdministrationAllowed(
        { id: 'u1', permissions: ['localization.keys.manage'] },
        'localization.keys.manage',
      ),
    ).toThrow(LocalizationError);
  });

  it('requires the specific permission once administration is enabled', () => {
    process.env.LOCALIZATION_ADMIN_ENABLED = 'true';
    expect(() =>
      assertAdministrationAllowed(
        { id: 'u1', permissions: ['localization.keys.manage'] },
        'localization.languages.manage',
      ),
    ).toThrow('You do not have permission');
    expect(() =>
      assertAdministrationAllowed(
        { id: 'u1', permissions: ['localization.languages.manage'] },
        'localization.languages.manage',
      ),
    ).not.toThrow();
  });
});
