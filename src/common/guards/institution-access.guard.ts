import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuthenticatedUser } from '../decorators/current-user.decorator';

/**
 * Verifies that an institution admin or teacher has access to the requested
 * institutionId (from route params `institutionId`/`id` or request body `institutionId`).
 * Super admins bypass this check.
 */
@Injectable()
export class InstitutionAccessGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<{
      user?: AuthenticatedUser;
      params?: Record<string, string>;
      body?: Record<string, unknown>;
    }>();

    const user = request.user;
    if (!user) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Authentication context missing.',
      });
    }

    if (user.role === UserRole.super_admin) {
      return true;
    }

    const institutionId =
      request.body?.institutionId?.toString() ||
      request.params?.institutionId ||
      request.params?.id;

    if (!institutionId) {
      return true;
    }

    if (user.role === UserRole.institution) {
      const workspace = await this.prisma.workspace.findFirst({
        where: {
          institutionId,
          OR: [
            { ownerUserId: user.id },
            { members: { some: { userId: user.id, isActive: true } } },
          ],
        },
        select: { id: true },
      });

      if (!workspace) {
        throw new ForbiddenException({
          code: 'INSTITUTION_ACCESS_DENIED',
          message: 'You do not have administrative access to this institution.',
        });
      }
      return true;
    }

    if (user.role === UserRole.teacher) {
      const [member, subscription] = await Promise.all([
        this.prisma.workspaceMember.findFirst({
          where: {
            userId: user.id,
            isActive: true,
            workspace: { institutionId },
          },
          select: { id: true },
        }),
        this.prisma.userInstitutionSubscription.findUnique({
          where: {
            userId_institutionId: {
              userId: user.id,
              institutionId,
            },
          },
          select: { id: true },
        }),
      ]);

      if (!member && !subscription) {
        throw new ForbiddenException({
          code: 'INSTITUTION_ACCESS_DENIED',
          message: 'You are not affiliated with this institution.',
        });
      }
      return true;
    }

    throw new ForbiddenException({
      code: 'FORBIDDEN_ROLE',
      message: 'This role cannot manage institution resources.',
    });
  }
}
