/**
 * Unit tests for the administrative guards (LOC-04E remediation).
 * Covers unified eligibility, session-bound CSRF, and fenced activity.
 */
import type { ExecutionContext } from '@nestjs/common';
import { lastValueFrom, of } from 'rxjs';

import { Permission } from '@api/core/authorization/enums/permission.registry';

import { AdminActivityInterceptor } from './admin-activity.interceptor';
import { AdminCsrfGuard } from './admin-csrf.guard';
import {
  ADMIN_CSRF_HEADER,
  issueAdminCsrfToken,
  verifyAdminCsrfToken,
  ADMIN_CSRF_TTL_MS,
} from './admin-csrf';
import { AdminEligibilityGuard } from './admin-eligibility.guard';
import { AdminElevationService } from './admin-elevation.service';

type Req = Record<string, unknown>;

function httpContext(req: Req): ExecutionContext {
  return {
    getType: () => 'http',
    switchToHttp: () => ({ getRequest: () => req }),
  } as unknown as ExecutionContext;
}

function stubElevation(): {
  service: AdminElevationService;
  denied: jest.Mock;
  recordActivity: jest.Mock;
} {
  const denied = jest.fn().mockResolvedValue(undefined);
  const recordActivity = jest.fn().mockResolvedValue(undefined);
  return {
    service: {
      recordDeniedOperation: denied,
      recordActivity,
    } as unknown as AdminElevationService,
    denied,
    recordActivity,
  };
}

const SESSION = 'session-1';
const origin = 'http://localhost:3000';

function reqFor(
  overrides: Partial<Req> = {},
  roles = ['admin'],
  permissions: string[] = [Permission.AdminCommandDeckAccess],
): Req {
  return {
    user: { id: 'user-1', sessionId: SESSION, roles, permissions },
    headers: { origin },
    ...overrides,
  };
}

describe('AdminEligibilityGuard (unified policy)', () => {
  it('admits an admin with the command deck permission', async () => {
    const { service } = stubElevation();
    await expect(
      new AdminEligibilityGuard(service).canActivate(httpContext(reqFor())),
    ).resolves.toBe(true);
  });

  it('refuses a regular user holding a directly granted permission', async () => {
    const { service, denied } = stubElevation();
    await expect(
      new AdminEligibilityGuard(service).canActivate(
        httpContext(reqFor({}, ['user'])),
      ),
    ).rejects.toMatchObject({ extensions: { code: 'FORBIDDEN' } });
    expect(denied).toHaveBeenCalledTimes(1);
  });

  it('refuses a request without a trusted main session', async () => {
    const { service } = stubElevation();
    await expect(
      new AdminEligibilityGuard(service).canActivate(httpContext({})),
    ).rejects.toMatchObject({ extensions: { code: 'UNAUTHENTICATED' } });
  });
});

describe('admin CSRF token (session bound)', () => {
  const now = new Date('2026-12-13T10:00:00.000Z');

  it('accepts a fresh token for its own session', () => {
    const { token } = issueAdminCsrfToken('session-a', now);
    expect(verifyAdminCsrfToken(token, 'session-a', now)).toBe(true);
  });

  it('rejects another session token', () => {
    const { token } = issueAdminCsrfToken('session-a', now);
    expect(verifyAdminCsrfToken(token, 'session-b', now)).toBe(false);
  });

  it('rejects a missing, malformed or tampered token', () => {
    const { token } = issueAdminCsrfToken('session-a', now);
    expect(verifyAdminCsrfToken(undefined, 'session-a', now)).toBe(false);
    expect(verifyAdminCsrfToken('garbage', 'session-a', now)).toBe(false);
    expect(
      verifyAdminCsrfToken(token.slice(0, -2) + '00', 'session-a', now),
    ).toBe(false);
  });

  it('rejects an expired token and a token dated in the future', () => {
    const { token } = issueAdminCsrfToken('session-a', now);
    expect(
      verifyAdminCsrfToken(
        token,
        'session-a',
        new Date(now.getTime() + ADMIN_CSRF_TTL_MS + 1000),
      ),
    ).toBe(false);
    expect(
      verifyAdminCsrfToken(
        token,
        'session-a',
        new Date(now.getTime() - 120_000),
      ),
    ).toBe(false);
  });
});

describe('AdminCsrfGuard', () => {
  const now = new Date();

  it('requires a valid token even when Origin is absent', async () => {
    const { service, denied } = stubElevation();
    const req = reqFor({ headers: {} });
    await expect(
      new AdminCsrfGuard(service).canActivate(httpContext(req)),
    ).rejects.toMatchObject({
      extensions: { code: 'FORBIDDEN' },
    });
    expect(denied).toHaveBeenCalledTimes(1);
  });

  it('refuses a forged origin even with a valid token', async () => {
    const { service } = stubElevation();
    const { token } = issueAdminCsrfToken(SESSION, now);
    const req = reqFor({
      headers: { origin: 'https://evil.example', [ADMIN_CSRF_HEADER]: token },
    });
    await expect(
      new AdminCsrfGuard(service).canActivate(httpContext(req)),
    ).rejects.toMatchObject({
      extensions: { code: 'FORBIDDEN' },
    });
  });

  it('admits an allowed origin with a valid token for the trusted session', async () => {
    const { service } = stubElevation();
    const { token } = issueAdminCsrfToken(SESSION, now);
    const req = reqFor({ headers: { origin, [ADMIN_CSRF_HEADER]: token } });
    await expect(
      new AdminCsrfGuard(service).canActivate(httpContext(req)),
    ).resolves.toBe(true);
  });
});

describe('AdminActivityInterceptor (fenced activity)', () => {
  it('records activity against the elevation that authorised the operation', async () => {
    const { service, recordActivity } = stubElevation();
    const ref = { userId: 'user-1', sessionId: SESSION, elevationId: 'elev-1' };
    const req = { adminElevation: ref };
    const interceptor = new AdminActivityInterceptor(service);
    const next = { handle: () => of('result') };
    await expect(
      lastValueFrom(interceptor.intercept(httpContext(req), next)),
    ).resolves.toBe('result');
    expect(recordActivity).toHaveBeenCalledWith(ref);
  });

  it('records nothing when no elevation authorised the operation', async () => {
    const { service, recordActivity } = stubElevation();
    const interceptor = new AdminActivityInterceptor(service);
    await lastValueFrom(
      interceptor.intercept(httpContext({}), { handle: () => of('ok') }),
    );
    expect(recordActivity).not.toHaveBeenCalled();
  });
});
