import {
  LocalizationError,
  type AdminSessionBoundary,
  type LocalizationActor,
} from '../domain/localization.rules';
import { AllowingTestAdminSession } from '../../../../test/support/allowing-admin-session';
import { UnavailableAdminSessionBoundary } from './unavailable-admin-session-boundary';

const OWNER: LocalizationActor = {
  id: 'owner',
  permissions: ['localization.keys.manage', 'localization.languages.manage'],
};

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
