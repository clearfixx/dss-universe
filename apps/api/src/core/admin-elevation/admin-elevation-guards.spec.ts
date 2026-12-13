import { ExecutionContext } from '@nestjs/common';
import { GraphQLError } from 'graphql';
import { lastValueFrom, of, throwError } from 'rxjs';

import { AdminElevationError } from './admin-elevation.errors';
import { AdminElevationGuard } from './admin-elevation.guard';
import { AdminActivityInterceptor } from './admin-elevation-activity.interceptor';
import { SameOriginGuard } from './same-origin.guard';
import type { AdminElevationService } from './admin-elevation.service';

function graphqlContext(req: Record<string, unknown>): ExecutionContext {
  // GqlExecutionContext reads the GraphQL context from the third handler argument.
  const args: unknown[] = [undefined, undefined, { req }, {}];
  return {
    getType: () => 'graphql',
    getArgs: () => args,
    getArgByIndex: (index: number) => args[index],
    getClass: () => Object,
    getHandler: () => Object,
    switchToHttp: () => ({ getRequest: () => req }),
  } as unknown as ExecutionContext;
}

describe('AdminElevationGuard', () => {
  it('rejects a request without a main-session user as UNAUTHENTICATED', async () => {
    const assertElevated = jest.fn();
    const service = { assertElevated } as unknown as AdminElevationService;
    const guard = new AdminElevationGuard(service);
    await expect(guard.canActivate(graphqlContext({}))).rejects.toMatchObject({
      extensions: { code: 'UNAUTHENTICATED' },
    });
    expect(assertElevated).not.toHaveBeenCalled();
  });

  it('passes a request whose Session.id has a valid elevation', async () => {
    const service = { assertElevated: jest.fn().mockResolvedValue(undefined) };
    const guard = new AdminElevationGuard(
      service as unknown as AdminElevationService,
    );
    await expect(
      guard.canActivate(
        graphqlContext({ user: { id: 'u1', sessionId: 's1' } }),
      ),
    ).resolves.toBe(true);
    expect(service.assertElevated).toHaveBeenCalledWith({
      userId: 'u1',
      sessionId: 's1',
    });
  });

  it('maps a missing elevation to ADMIN_ELEVATION_REQUIRED', async () => {
    const service = {
      assertElevated: jest
        .fn()
        .mockRejectedValue(new AdminElevationError('ADMIN_ELEVATION_REQUIRED')),
    };
    const guard = new AdminElevationGuard(
      service as unknown as AdminElevationService,
    );
    await expect(
      guard.canActivate(
        graphqlContext({ user: { id: 'u1', sessionId: 's1' } }),
      ),
    ).rejects.toMatchObject({
      extensions: { code: 'ADMIN_ELEVATION_REQUIRED' },
    });
  });

  it('keeps infrastructure failures closed as SERVICE_UNAVAILABLE', async () => {
    const service = {
      assertElevated: jest
        .fn()
        .mockRejectedValue(new Error('connection reset')),
    };
    const guard = new AdminElevationGuard(
      service as unknown as AdminElevationService,
    );
    await expect(
      guard.canActivate(
        graphqlContext({ user: { id: 'u1', sessionId: 's1' } }),
      ),
    ).rejects.toMatchObject({ extensions: { code: 'SERVICE_UNAVAILABLE' } });
  });
});

describe('AdminActivityInterceptor', () => {
  it('records activity only after the operation succeeded', async () => {
    const recordActivity = jest.fn().mockResolvedValue(undefined);
    const interceptor = new AdminActivityInterceptor({
      recordActivity,
    } as unknown as AdminElevationService);
    const result = await lastValueFrom(
      interceptor.intercept(
        graphqlContext({ user: { id: 'u1', sessionId: 's1' } }),
        { handle: () => of('ok') },
      ),
    );
    expect(result).toBe('ok');
    expect(recordActivity).toHaveBeenCalledWith({
      userId: 'u1',
      sessionId: 's1',
    });
  });

  it('does not record activity when the operation fails', async () => {
    const recordActivity = jest.fn();
    const interceptor = new AdminActivityInterceptor({
      recordActivity,
    } as unknown as AdminElevationService);
    await expect(
      lastValueFrom(
        interceptor.intercept(
          graphqlContext({ user: { id: 'u1', sessionId: 's1' } }),
          { handle: () => throwError(() => new Error('denied')) },
        ),
      ),
    ).rejects.toThrow('denied');
    expect(recordActivity).not.toHaveBeenCalled();
  });

  it('returns the result even when the activity write fails (fail closed on the timer)', async () => {
    const interceptor = new AdminActivityInterceptor({
      recordActivity: jest.fn().mockRejectedValue(new Error('down')),
    } as unknown as AdminElevationService);
    await expect(
      lastValueFrom(
        interceptor.intercept(
          graphqlContext({ user: { id: 'u1', sessionId: 's1' } }),
          { handle: () => of('done') },
        ),
      ),
    ).resolves.toBe('done');
  });
});

describe('SameOriginGuard (AS-05)', () => {
  const ORIGINAL = process.env.WEB_ORIGINS;
  beforeEach(() => {
    process.env.WEB_ORIGINS = 'https://app.example.test, http://localhost:3000';
  });
  afterAll(() => {
    process.env.WEB_ORIGINS = ORIGINAL;
  });

  function requestCtx(req: Record<string, unknown>): ExecutionContext {
    return graphqlContext(req);
  }

  it('allows safe methods regardless of origin', () => {
    const guard = new SameOriginGuard();
    expect(
      guard.canActivate(
        requestCtx({
          method: 'GET',
          headers: { cookie: 'rt=1', origin: 'https://evil.test' },
        }),
      ),
    ).toBe(true);
  });

  it('allows bearer-only mutations, which browsers cannot forge cross-site', () => {
    const guard = new SameOriginGuard();
    expect(
      guard.canActivate(
        requestCtx({ method: 'POST', headers: { authorization: 'Bearer x' } }),
      ),
    ).toBe(true);
  });

  it('allows a cookie-bearing mutation from an allowed origin', () => {
    const guard = new SameOriginGuard();
    expect(
      guard.canActivate(
        requestCtx({
          method: 'POST',
          headers: { cookie: 'rt=1', origin: 'https://app.example.test' },
        }),
      ),
    ).toBe(true);
  });

  it('rejects a cookie-bearing mutation from a foreign origin', () => {
    const guard = new SameOriginGuard();
    expect(() =>
      guard.canActivate(
        requestCtx({
          method: 'POST',
          headers: { cookie: 'rt=1', origin: 'https://evil.test' },
        }),
      ),
    ).toThrow(GraphQLError);
  });

  it('rejects a cookie-bearing mutation that carries no origin', () => {
    const guard = new SameOriginGuard();
    expect(() =>
      guard.canActivate(
        requestCtx({ method: 'POST', headers: { cookie: 'rt=1' } }),
      ),
    ).toThrow(GraphQLError);
  });

  it('does not trust a forwarded host to widen the allowed origins', () => {
    const guard = new SameOriginGuard();
    expect(() =>
      guard.canActivate(
        requestCtx({
          method: 'POST',
          headers: {
            cookie: 'rt=1',
            origin: 'https://attacker.test',
            'x-forwarded-host': 'attacker.test',
            host: 'attacker.test',
          },
        }),
      ),
    ).toThrow(GraphQLError);
  });
});
