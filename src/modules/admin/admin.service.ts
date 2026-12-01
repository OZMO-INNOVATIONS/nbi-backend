import { Injectable, NotFoundException } from '@nestjs/common';
import {
  InstitutionStatus,
  PostStatus,
  Prisma,
  ReportStatus,
  UserRole,
  UserStatus,
  WorkspaceStatus,
} from '@prisma/client';
import { PaginatedPayload } from '../../common/interfaces/api-response.interface';
import { CacheService } from '../../common/services/cache.service';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import {
  AdminListUsersQueryDto,
  CreateSponsoredAdDto,
  ModerateReportDto,
  UpdateInstitutionStatusDto,
  UpdateSponsoredAdDto,
  UpdateUserRoleDto,
  UpdateUserStatusDto,
  UpdateWorkspaceStatusDto,
  UpsertAppConfigDto,
  UpsertCommunityLinkDto,
} from './dto/admin.dto';

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
    private readonly cacheService: CacheService,
  ) {}

  async getDashboardStats() {
    const [
      totalUsers,
      totalTeachers,
      totalParents,
      totalInstitutions,
      activeInstitutions,
      pendingInstitutions,
      totalWorkspaces,
      totalPosts,
      reportedPostsOpen,
      adAggregate,
    ] = await this.prisma.$transaction([
      this.prisma.user.count({ where: { deletedAt: null } }),
      this.prisma.user.count({
        where: { deletedAt: null, role: UserRole.teacher },
      }),
      this.prisma.user.count({
        where: { deletedAt: null, role: UserRole.parent },
      }),
      this.prisma.institution.count({ where: { deletedAt: null } }),
      this.prisma.institution.count({
        where: { deletedAt: null, status: InstitutionStatus.active },
      }),
      this.prisma.institution.count({
        where: { deletedAt: null, status: InstitutionStatus.pending },
      }),
      this.prisma.workspace.count(),
      this.prisma.post.count({ where: { deletedAt: null } }),
      this.prisma.postReport.count({
        where: { status: { in: [ReportStatus.submitted, ReportStatus.under_review] } },
      }),
      this.prisma.sponsoredAd.aggregate({
        _count: { id: true },
        _sum: { impressionsCount: true, clicksCount: true },
      }),
    ]);

    return {
      totalUsers,
      totalTeachers,
      totalParents,
      totalInstitutions,
      activeInstitutions,
      pendingInstitutions,
      totalWorkspaces,
      totalPosts,
      reportedPostsOpen,
      advertisements: {
        totalAds: adAggregate._count.id,
        totalImpressions: adAggregate._sum.impressionsCount ?? 0,
        totalClicks: adAggregate._sum.clicksCount ?? 0,
      },
    };
  }

  async listUsers(query: AdminListUsersQueryDto): Promise<PaginatedPayload<unknown>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const where: Prisma.UserWhereInput = {
      ...(query.role ? { role: query.role } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.q
        ? {
            OR: [
              { fullName: { contains: query.q, mode: 'insensitive' } },
              { email: { contains: query.q, mode: 'insensitive' } },
              { phone: { contains: query.q } },
            ],
          }
        : {}),
    };

    const [total, items] = await this.prisma.$transaction([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          fullName: true,
          email: true,
          phone: true,
          role: true,
          status: true,
          isVerified: true,
          createdAt: true,
        },
      }),
    ]);

    return {
      items,
      pagination: { page, limit, total, hasNext: page * limit < total },
    };
  }

  async updateUserStatus(
    userId: string,
    actorId: string,
    dto: UpdateUserStatusDto,
  ) {
    const existing = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!existing) {
      throw new NotFoundException({
        code: 'USER_NOT_FOUND',
        message: 'User not found.',
      });
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      if (dto.status !== UserStatus.active) {
        await tx.authSession.updateMany({
          where: { userId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }
      return tx.user.update({
        where: { id: userId },
        data: {
          status: dto.status,
          statusLabel:
            dto.status === UserStatus.active ? 'Active Member' : dto.status,
        },
        select: {
          id: true,
          fullName: true,
          email: true,
          role: true,
          status: true,
        },
      });
    });

    await this.auditService.log({
      actorId,
      action: 'ADMIN_USER_STATUS_UPDATED',
      resourceType: 'user',
      resourceId: userId,
      metadata: { status: dto.status },
    });

    return updated;
  }

  async updateUserRole(userId: string, actorId: string, dto: UpdateUserRoleDto) {
    const existing = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!existing) {
      throw new NotFoundException({
        code: 'USER_NOT_FOUND',
        message: 'User not found.',
      });
    }

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: { role: dto.role },
      select: { id: true, fullName: true, email: true, role: true, status: true },
    });

    await this.auditService.log({
      actorId,
      action: 'ADMIN_USER_ROLE_UPDATED',
      resourceType: 'user',
      resourceId: userId,
      metadata: { oldRole: existing.role, newRole: dto.role },
    });

    return updated;
  }

  async listInstitutions(page = 1, limit = 20): Promise<PaginatedPayload<unknown>> {
    const [total, items] = await this.prisma.$transaction([
      this.prisma.institution.count({ where: { deletedAt: null } }),
      this.prisma.institution.findMany({
        where: { deletedAt: null },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          workspace: { select: { id: true, workspaceName: true, status: true } },
        },
      }),
    ]);

    return {
      items,
      pagination: { page, limit, total, hasNext: page * limit < total },
    };
  }

  async updateInstitutionStatus(
    institutionId: string,
    actorId: string,
    dto: UpdateInstitutionStatusDto,
  ) {
    const existing = await this.prisma.institution.findUnique({
      where: { id: institutionId },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'INSTITUTION_NOT_FOUND',
        message: 'Institution not found.',
      });
    }

    const updated = await this.prisma.institution.update({
      where: { id: institutionId },
      data: {
        status: dto.status,
        ...(dto.isVerified !== undefined ? { isVerified: dto.isVerified } : {}),
      },
    });

    await this.auditService.log({
      actorId,
      action: 'ADMIN_INSTITUTION_STATUS_UPDATED',
      resourceType: 'institution',
      resourceId: institutionId,
      metadata: { status: dto.status, isVerified: dto.isVerified },
    });

    return updated;
  }

  async listWorkspaces(page = 1, limit = 20): Promise<PaginatedPayload<unknown>> {
    const [total, items] = await this.prisma.$transaction([
      this.prisma.workspace.count(),
      this.prisma.workspace.findMany({
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    return {
      items,
      pagination: { page, limit, total, hasNext: page * limit < total },
    };
  }

  async updateWorkspaceStatus(
    workspaceId: string,
    actorId: string,
    dto: UpdateWorkspaceStatusDto,
  ) {
    const existing = await this.prisma.workspace.findUnique({
      where: { id: workspaceId },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'WORKSPACE_NOT_FOUND',
        message: 'Workspace not found.',
      });
    }

    const updated = await this.prisma.workspace.update({
      where: { id: workspaceId },
      data: {
        status: dto.status,
        statusLabel:
          dto.status === WorkspaceStatus.active ? 'Active & Verified' : dto.status,
      },
    });

    await this.auditService.log({
      actorId,
      action: 'ADMIN_WORKSPACE_STATUS_UPDATED',
      resourceType: 'workspace',
      resourceId: workspaceId,
      metadata: { status: dto.status },
    });

    return updated;
  }

  async listReports(page = 1, limit = 20): Promise<PaginatedPayload<unknown>> {
    const [total, items] = await this.prisma.$transaction([
      this.prisma.postReport.count(),
      this.prisma.postReport.findMany({
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          post: {
            select: {
              id: true,
              title: true,
              institutionId: true,
              status: true,
            },
          },
          reporter: {
            select: { id: true, fullName: true, email: true },
          },
        },
      }),
    ]);

    return {
      items,
      pagination: { page, limit, total, hasNext: page * limit < total },
    };
  }

  async moderateReport(
    reportId: string,
    actorId: string,
    dto: ModerateReportDto,
  ) {
    const existing = await this.prisma.postReport.findUnique({
      where: { id: reportId },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'REPORT_NOT_FOUND',
        message: 'Post report not found.',
      });
    }

    const updated = await this.prisma.$transaction(async (tx) => {
      if (dto.archivePost) {
        await tx.post.update({
          where: { id: existing.postId },
          data: { status: PostStatus.archived, deletedAt: new Date() },
        });
      }

      return tx.postReport.update({
        where: { id: reportId },
        data: {
          status: dto.status,
          reviewedById: actorId,
          reviewNotes: dto.reviewNotes ?? null,
        },
      });
    });

    await this.auditService.log({
      actorId,
      action: 'ADMIN_REPORT_MODERATED',
      resourceType: 'post_report',
      resourceId: reportId,
      metadata: { status: dto.status, archivePost: Boolean(dto.archivePost) },
    });

    return updated;
  }

  async listAds() {
    return this.prisma.sponsoredAd.findMany({
      orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    });
  }

  async createAd(actorId: string, dto: CreateSponsoredAdDto) {
    const ad = await this.prisma.sponsoredAd.create({
      data: {
        title: dto.title,
        description: dto.description,
        mediaUrl: dto.mediaUrl,
        thumbnailUrl: dto.thumbnailUrl ?? null,
        isVideo: Boolean(dto.isVideo),
        actionText: dto.actionText,
        actionUrl: dto.actionUrl ?? null,
        discountTag: dto.discountTag ?? null,
        sortOrder: dto.sortOrder ?? 0,
        isActive: dto.isActive ?? true,
      },
    });

    await this.auditService.log({
      actorId,
      action: 'ADMIN_AD_CREATED',
      resourceType: 'sponsored_ad',
      resourceId: String(ad.id),
    });

    return ad;
  }

  async updateAd(adId: number, actorId: string, dto: UpdateSponsoredAdDto) {
    const existing = await this.prisma.sponsoredAd.findUnique({ where: { id: adId } });
    if (!existing) {
      throw new NotFoundException({
        code: 'AD_NOT_FOUND',
        message: 'Sponsored advertisement not found.',
      });
    }

    const updated = await this.prisma.sponsoredAd.update({
      where: { id: adId },
      data: dto,
    });

    await this.auditService.log({
      actorId,
      action: 'ADMIN_AD_UPDATED',
      resourceType: 'sponsored_ad',
      resourceId: String(adId),
    });

    return updated;
  }

  async deleteAd(adId: number, actorId: string) {
    const existing = await this.prisma.sponsoredAd.findUnique({ where: { id: adId } });
    if (!existing) {
      throw new NotFoundException({
        code: 'AD_NOT_FOUND',
        message: 'Sponsored advertisement not found.',
      });
    }

    await this.prisma.sponsoredAd.delete({ where: { id: adId } });

    await this.auditService.log({
      actorId,
      action: 'ADMIN_AD_DELETED',
      resourceType: 'sponsored_ad',
      resourceId: String(adId),
    });

    return { deleted: true };
  }

  async upsertCommunityLink(actorId: string, dto: UpsertCommunityLinkDto) {
    const link = await this.prisma.communityLink.upsert({
      where: { platform: dto.platform },
      update: {
        title: dto.title,
        subtitle: dto.subtitle,
        url: dto.url,
        iconKey: dto.iconKey,
        sortOrder: dto.sortOrder ?? 0,
        isActive: dto.isActive ?? true,
      },
      create: {
        platform: dto.platform,
        title: dto.title,
        subtitle: dto.subtitle,
        url: dto.url,
        iconKey: dto.iconKey,
        sortOrder: dto.sortOrder ?? 0,
        isActive: dto.isActive ?? true,
      },
    });

    await this.auditService.log({
      actorId,
      action: 'ADMIN_COMMUNITY_LINK_UPSERTED',
      resourceType: 'community_link',
      resourceId: link.id,
    });

    return link;
  }

  async deleteCommunityLink(id: string, actorId: string) {
    const existing = await this.prisma.communityLink.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException({
        code: 'COMMUNITY_LINK_NOT_FOUND',
        message: 'Community link not found.',
      });
    }
    await this.prisma.communityLink.delete({ where: { id } });
    await this.auditService.log({
      actorId,
      action: 'ADMIN_COMMUNITY_LINK_DELETED',
      resourceType: 'community_link',
      resourceId: id,
    });
    return { deleted: true };
  }

  async listConfigs() {
    return this.prisma.appConfiguration.findMany({ orderBy: { key: 'asc' } });
  }

  async upsertConfig(key: string, actorId: string, dto: UpsertAppConfigDto) {
    const config = await this.prisma.appConfiguration.upsert({
      where: { key },
      update: {
        value: dto.value as Prisma.InputJsonValue,
        description: dto.description ?? undefined,
        isPublic: dto.isPublic ?? undefined,
        updatedById: actorId,
      },
      create: {
        key,
        value: dto.value as Prisma.InputJsonValue,
        description: dto.description ?? null,
        isPublic: dto.isPublic ?? false,
        updatedById: actorId,
      },
    });

    await this.auditService.log({
      actorId,
      action: 'ADMIN_CONFIG_UPDATED',
      resourceType: 'app_configuration',
      resourceId: key,
    });

    return config;
  }

  async listRolePermissions() {
    return this.prisma.rolePermission.findMany({
      orderBy: [{ role: 'asc' }, { permission: 'asc' }],
    });
  }

  async setRolePermissions(
    role: UserRole,
    permissions: string[],
    actorId: string,
  ) {
    const uniquePerms = [...new Set(permissions.map((p) => p.trim()).filter(Boolean))];

    await this.prisma.$transaction(async (tx) => {
      await tx.rolePermission.deleteMany({ where: { role } });
      if (uniquePerms.length > 0) {
        await tx.rolePermission.createMany({
          data: uniquePerms.map((permission) => ({ role, permission })),
        });
      }
    });

    await this.cacheService.del(`rbac:role:${role}`);

    await this.auditService.log({
      actorId,
      action: 'ADMIN_ROLE_PERMISSIONS_UPDATED',
      resourceType: 'role_permission',
      resourceId: role,
      metadata: { permissions: uniquePerms },
    });

    return { role, permissions: uniquePerms };
  }

  async listAuditLogs(
    page = 1,
    limit = 20,
    action?: string,
    resourceType?: string,
  ): Promise<PaginatedPayload<unknown>> {
    const { total, items } = await this.auditService.listLogs({
      page,
      limit,
      action,
      resourceType,
    });

    return {
      items,
      pagination: { page, limit, total, hasNext: page * limit < total },
    };
  }
}
