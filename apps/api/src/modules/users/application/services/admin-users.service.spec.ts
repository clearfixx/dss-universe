/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Users
 * 📄 File: apps/api/src/modules/users/application/services/admin-users.service.spec.ts
 *
 * 🎯 Purpose:
 * Covers the Command Deck users list assembly: presence ignores privacy,
 * missing sessions and roles fall back to empty values.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */

import { AdminUsersService } from './admin-users.service';

const user = (id: string, overrides: Record<string, unknown> = {}) => ({
  id,
  username: `user-${id}`,
  displayName: null,
  avatarUrl: null,
  createdAt: '2026-01-01T00:00:00.000Z',
  lastSeenAt: null,
  status: 'ACTIVE',
  ...overrides,
});

describe('AdminUsersService', () => {
  it('assembles rows with presence, roles and the last session', async () => {
    const users = {
      list: jest.fn().mockResolvedValue({
        items: [user('a'), user('b', { status: 'BANNED' })],
        total: 2,
        page: 1,
        limit: 20,
        totalPages: 1,
      }),
      roleNamesByUserIds: jest
        .fn()
        .mockResolvedValue(new Map([['a', ['admin']]])),
    };
    const presence = {
      onlineFor: jest.fn().mockResolvedValue(new Map([['a', true]])),
    };
    const sessions = {
      latestByUserIds: jest
        .fn()
        .mockResolvedValue(
          new Map([['a', { ipAddress: '10.0.0.1', userAgent: 'Firefox' }]]),
        ),
    };
    const service = new AdminUsersService(
      users as never,
      presence as never,
      sessions as never,
      {} as never,
      {} as never,
      {} as never,
    );

    const page = await service.list({ page: 1, limit: 20 });

    expect(users.list).toHaveBeenCalledWith({
      pagination: { page: 1, limit: 20 },
      sort: 'NEWEST',
    });
    expect(presence.onlineFor).toHaveBeenCalledWith(['a', 'b']);
    expect(page.total).toBe(2);
    expect(page.items[0]).toMatchObject({
      id: 'a',
      isOnline: true,
      roles: ['admin'],
      lastSession: { ipAddress: '10.0.0.1', userAgent: 'Firefox' },
    });
    expect(page.items[1]).toMatchObject({
      id: 'b',
      status: 'BANNED',
      isOnline: false,
      roles: [],
      lastSession: null,
    });
  });

  describe('update', () => {
    const build = (status: string) => {
      const current = {
        id: 'u1',
        username: 'alex',
        displayName: 'Alex',
        avatarUrl: null,
        createdAt: '2026-01-01T00:00:00.000Z',
        lastSeenAt: null,
        status,
        bio: null,
        location: null,
        website: null,
        email: 'alex@example.com',
        emailVerifiedAt: null,
        coverUrl: null,
        technologies: [],
        interests: [],
        updatedAt: '2026-01-01T00:00:00.000Z',
      };
      const accountReader = {
        read: jest.fn().mockResolvedValue({
          loginFailedAttempts: 0,
          loginLockedUntil: null,
          deactivatedAt: null,
          authVersion: 0,
          twoFactorEnabled: false,
          followerCount: 0,
          followingCount: 0,
          activeSessions: [],
        }),
      };
      const users = {
        getById: jest.fn().mockResolvedValue(current),
        roleNamesByUserIds: jest.fn().mockResolvedValue(new Map()),
      };
      const presence = { onlineFor: jest.fn().mockResolvedValue(new Map()) };
      const sessions = {
        latestByUserIds: jest.fn().mockResolvedValue(new Map()),
      };
      const writer = { apply: jest.fn().mockResolvedValue(undefined) };
      const service = new AdminUsersService(
        users as never,
        presence as never,
        sessions as never,
        accountReader as never,
        writer as never,
        {} as never,
      );
      return { service, writer };
    };

    it('writes only changed profile fields with before/after values', async () => {
      const { service, writer } = build('ACTIVE');

      await service.update('admin-1', 'u1', {
        displayName: '  Alex Nova ',
        bio: 'Hi',
        location: '',
      });

      expect(writer.apply).toHaveBeenCalledWith({
        actorId: 'admin-1',
        userId: 'u1',
        profile: { displayName: 'Alex Nova', bio: 'Hi' },
        status: undefined,
        changes: {
          displayName: { from: 'Alex', to: 'Alex Nova' },
          bio: { from: null, to: 'Hi' },
        },
      });
    });

    it('allows switching ACTIVE and DEACTIVATED directly', async () => {
      const { service, writer } = build('ACTIVE');

      await service.update('admin-1', 'u1', { status: 'DEACTIVATED' });

      expect(writer.apply).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'DEACTIVATED',
          changes: { status: { from: 'ACTIVE', to: 'DEACTIVATED' } },
        }),
      );
    });

    it('rejects a direct status change for a banned account', async () => {
      const { service, writer } = build('BANNED');

      await expect(
        service.update('admin-1', 'u1', { status: 'ACTIVE' }),
      ).rejects.toThrow('ban flow');
      expect(writer.apply).not.toHaveBeenCalled();
    });

    it('does not write when nothing changed', async () => {
      const { service, writer } = build('ACTIVE');

      await service.update('admin-1', 'u1', { displayName: 'Alex' });

      expect(writer.apply).not.toHaveBeenCalled();
    });
  });
});
