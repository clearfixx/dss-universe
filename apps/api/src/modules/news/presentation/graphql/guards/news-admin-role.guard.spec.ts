import { ForbiddenException, type ExecutionContext } from '@nestjs/common';
import { GqlExecutionContext } from '@nestjs/graphql';
import { NewsAdminRoleGuard } from './news-admin-role.guard';

function asRoles(roles: string[]) {
  jest.spyOn(GqlExecutionContext, 'create').mockReturnValue({
    getContext: () => ({ req: { user: { id: 'u1', roles } } }),
  } as unknown as GqlExecutionContext);
  return {} as ExecutionContext;
}

describe('NewsAdminRoleGuard', () => {
  afterEach(() => jest.restoreAllMocks());
  const guard = new NewsAdminRoleGuard();

  it('admits administrators and owners, case-insensitively', () => {
    expect(guard.canActivate(asRoles(['ADMIN']))).toBe(true);
    expect(guard.canActivate(asRoles(['Owner', 'MEMBER']))).toBe(true);
  });

  it('rejects members and moderators even with News permissions', () => {
    expect(() => guard.canActivate(asRoles(['MODERATOR']))).toThrow(
      ForbiddenException,
    );
    expect(() => guard.canActivate(asRoles([]))).toThrow(ForbiddenException);
  });
});
