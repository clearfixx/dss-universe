/**
 * Integration of the localization administrative boundary through test DI.
 * Production keeps UnavailableAdminSessionBoundary; this binding is test-only.
 */
import { Test } from '@nestjs/testing';

import { AdminElevationError } from '@api/core/admin-elevation/admin-elevation.errors';
import { AdminElevationService } from '@api/core/admin-elevation/admin-elevation.service';

import { LocalizationError } from '../domain/localization.rules';
import { AdminSessionBoundaryImpl } from './admin-session-boundary.impl';

const PERMISSION = 'localization.languages.manage';

async function boundaryWith(
  assertElevated: jest.Mock,
): Promise<AdminSessionBoundaryImpl> {
  const moduleRef = await Test.createTestingModule({
    providers: [
      AdminSessionBoundaryImpl,
      { provide: AdminElevationService, useValue: { assertElevated } },
    ],
  }).compile();
  return moduleRef.get(AdminSessionBoundaryImpl);
}

describe('AdminSessionBoundaryImpl (LOC-04E E4, test DI)', () => {
  it('denies an actor without a trusted main session', async () => {
    const assertElevated = jest.fn();
    const boundary = await boundaryWith(assertElevated);
    await expect(
      boundary.require({ id: 'u1', permissions: [PERMISSION] }, PERMISSION),
    ).rejects.toBeInstanceOf(LocalizationError);
    expect(assertElevated).not.toHaveBeenCalled();
  });

  it('denies when no live elevation exists for the exact session', async () => {
    const assertElevated = jest
      .fn()
      .mockRejectedValue(new AdminElevationError('ADMIN_ELEVATION_REQUIRED'));
    const boundary = await boundaryWith(assertElevated);
    await expect(
      boundary.require(
        { id: 'u1', permissions: [PERMISSION], sessionId: 's1' },
        PERMISSION,
      ),
    ).rejects.toMatchObject({ code: 'ACCESS_DENIED' });
    expect(assertElevated).toHaveBeenCalledWith({
      userId: 'u1',
      sessionId: 's1',
    });
  });

  it('denies an elevated actor who lacks the localization permission', async () => {
    const assertElevated = jest
      .fn()
      .mockResolvedValue({ userId: 'u1', sessionId: 's1', elevationId: 'e1' });
    const boundary = await boundaryWith(assertElevated);
    await expect(
      boundary.require(
        { id: 'u1', permissions: [], sessionId: 's1' },
        PERMISSION,
      ),
    ).rejects.toMatchObject({ code: 'ACCESS_DENIED' });
  });

  it('admits an elevated actor who holds the permission', async () => {
    const assertElevated = jest
      .fn()
      .mockResolvedValue({ userId: 'u1', sessionId: 's1', elevationId: 'e1' });
    const boundary = await boundaryWith(assertElevated);
    await expect(
      boundary.require(
        { id: 'u1', permissions: [PERMISSION], sessionId: 's1' },
        PERMISSION,
      ),
    ).resolves.toBeUndefined();
  });
});
