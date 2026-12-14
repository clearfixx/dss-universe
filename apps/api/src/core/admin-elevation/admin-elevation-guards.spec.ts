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

// The CSRF key derives from JWT_ACCESS_SECRET; unit runs do not load the
// e2e environment, so set a synthetic test secret when none is present.
process.env.JWT_ACCESS_SECRET ??= 'unit-test-access-secret-not-for-production';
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
    ).rejects.toMatchObject({ response: { code: 'FORBIDDEN' } });
    expect(denied).toHaveBeenCalledTimes(1);
  });

  it('refuses a request without a trusted main session', async () => {
    const { service } = stubElevation();
    await expect(
      new AdminEligibilityGuard(service).canActivate(httpContext({})),
    ).rejects.toMatchObject({ response: { code: 'UNAUTHENTICATED' } });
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

  it('refuses a short signing secret in production', () => {
    const previous = process.env.JWT_ACCESS_SECRET;
    const previousEnv = process.env.NODE_ENV;
    process.env.JWT_ACCESS_SECRET = 'too-short';
    process.env.NODE_ENV = 'production';
    try {
      expect(() => issueAdminCsrfToken('session-a', now)).toThrow(
        'at least 32 characters',
      );
    } finally {
      process.env.JWT_ACCESS_SECRET = previous;
      process.env.NODE_ENV = previousEnv;
    }
  });

  it('fails closed without a signing secret: no fallback key is used', () => {
    const previous = process.env.JWT_ACCESS_SECRET;
    delete process.env.JWT_ACCESS_SECRET;
    try {
      expect(() => issueAdminCsrfToken('session-a', now)).toThrow(
        'JWT_ACCESS_SECRET is required',
      );
      const fresh = `${Math.floor(now.getTime() / 1000)}.00`;
      expect(() => verifyAdminCsrfToken(fresh, 'session-a', now)).toThrow(
        'JWT_ACCESS_SECRET is required',
      );
    } finally {
      process.env.JWT_ACCESS_SECRET = previous;
    }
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
      response: { code: 'FORBIDDEN' },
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
      response: { code: 'FORBIDDEN' },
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

  it('admits a valid token without Origin (server-side bearer forwarding)', async () => {
    const { service } = stubElevation();
    const { token } = issueAdminCsrfToken(SESSION, now);
    const req = reqFor({ headers: { [ADMIN_CSRF_HEADER]: token } });
    await expect(
      new AdminCsrfGuard(service).canActivate(httpContext(req)),
    ).resolves.toBe(true);
  });

  it('refuses a token of another session even from an allowed origin', async () => {
    const { service, denied } = stubElevation();
    const { token } = issueAdminCsrfToken('other-session', now);
    const req = reqFor({ headers: { origin, [ADMIN_CSRF_HEADER]: token } });
    await expect(
      new AdminCsrfGuard(service).canActivate(httpContext(req)),
    ).rejects.toMatchObject({ response: { code: 'FORBIDDEN' } });
    expect(denied).toHaveBeenCalledTimes(1);
  });

  it('refuses a token without Origin when it is absent or signed for another session', async () => {
    const { service } = stubElevation();
    const { token } = issueAdminCsrfToken('other-session', now);
    const req = reqFor({ headers: { [ADMIN_CSRF_HEADER]: token } });
    await expect(
      new AdminCsrfGuard(service).canActivate(httpContext(req)),
    ).rejects.toMatchObject({ response: { code: 'FORBIDDEN' } });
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
