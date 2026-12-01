import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { UserRole } from '@prisma/client';
import { PermissionsGuard } from './permissions.guard';

describe('PermissionsGuard', () => {
  const mockReflector = {
    getAllAndOverride: jest.fn(),
  } as unknown as Reflector;
  const mockPrisma = {
    rolePermission: { count: jest.fn(), findMany: jest.fn() },
  };
  const mockCache = {
    get: jest.fn(),
    set: jest.fn(),
  };

  let guard: PermissionsGuard;

  beforeEach(() => {
    jest.clearAllMocks();
    guard = new PermissionsGuard(
      mockReflector,
      mockPrisma as never,
      mockCache as never,
    );
  });

  const makeContext = (role: UserRole): ExecutionContext =>
    ({
      getHandler: () => ({}),
      getClass: () => ({}),
      switchToHttp: () => ({
        getRequest: () => ({ user: { id: 'u1', role } }),
      }),
    }) as unknown as ExecutionContext;

  it('denies parent attempting post:create permission', async () => {
    (mockReflector.getAllAndOverride as jest.Mock).mockReturnValue(['post:create']);
    mockCache.get.mockResolvedValue(['institution:follow', 'post:interact']);

    await expect(guard.canActivate(makeContext(UserRole.parent))).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('allows teacher with post:create permission', async () => {
    (mockReflector.getAllAndOverride as jest.Mock).mockReturnValue(['post:create']);
    mockCache.get.mockResolvedValue(['post:create', 'post:interact']);

    await expect(guard.canActivate(makeContext(UserRole.teacher))).resolves.toBe(true);
  });
});
