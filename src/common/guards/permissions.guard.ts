import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { UserRole } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthenticatedUser } from '../decorators/current-user.decorator';
import { PERMISSIONS_KEY } from '../decorators/permissions.decorator';
import { CacheService } from '../services/cache.service';

const FALLBACK_PERMISSIONS: Record<UserRole, string[]> = {
  super_admin: [
    'admin:dashboard:read',
    'admin:users:manage',
    'admin:institutions:manage',
    'admin:workspaces:manage',
    'admin:reports:manage',
    'admin:ads:manage',
    'admin:community:manage',
    'admin:config:manage',
    'admin:audit:read',
    'post:create',
    'post:update',
    'post:delete',
    'post:pin_admin',
    'post:interact',
    'media:upload',
  ],
  institution: [
    'workspace:create',
    'workspace:manage',
    'post:create',
    'post:update',
    'post:delete',
    'post:pin_admin',
    'post:interact',
    'media:upload',
  ],
  teacher: [
    'institution:follow',
    'post:create',
    'post:update',
    'post:delete',
    'post:interact',
    'media:upload',
  ],
  parent: ['institution:follow', 'post:interact', 'media:upload'],
  student: ['institution:follow', 'post:interact', 'media:upload'],
};

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
    private readonly cacheService: CacheService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredPermissions = this.reflector.getAllAndOverride<string[]>(
      PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!requiredPermissions || requiredPermissions.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest<{ user?: AuthenticatedUser }>();
    const user = request.user;
    if (!user) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'User context is required.',
      });
    }

    const granted = await this.getPermissionsForRole(user.role);
    const hasAll = requiredPermissions.every((perm) => granted.includes(perm));

    if (!hasAll) {
      throw new ForbiddenException({
        code: 'FORBIDDEN_PERMISSION',
        message: 'Insufficient permissions for this operation.',
      });
    }

    return true;
  }

  async getPermissionsForRole(role: UserRole): Promise<string[]> {
    const cacheKey = `rbac:role:${role}`;
    const cached = await this.cacheService.get<string[]>(cacheKey);
    if (cached) {
      return cached;
    }

    const totalConfigured = await this.prisma.rolePermission.count();
    if (totalConfigured === 0) {
      return FALLBACK_PERMISSIONS[role] || [];
    }

    const rows = await this.prisma.rolePermission.findMany({
      where: { role },
      select: { permission: true },
    });

    const perms = rows.map((r) => r.permission);
    await this.cacheService.set(cacheKey, perms, 60);
    return perms;
  }
}
