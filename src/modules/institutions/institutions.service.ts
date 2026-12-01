import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InstitutionStatus } from '@prisma/client';
import { PaginatedPayload } from '../../common/interfaces/api-response.interface';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import {
  FollowInstitutionDto,
  SaveClassDivisionConfigsDto,
  SearchInstitutionsQueryDto,
  UpdateInstitutionClassesDto,
} from './dto/institutions.dto';
import { InstitutionsRepository } from './institutions.repository';

@Injectable()
export class InstitutionsService {
  constructor(
    private readonly institutionsRepository: InstitutionsRepository,
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async listOrSearch(
    userId: string,
    query: SearchInstitutionsQueryDto,
  ): Promise<PaginatedPayload<unknown>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const { total, items, followedSet } =
      await this.institutionsRepository.searchInstitutions({
        userId,
        q: query.q,
        city: query.city,
        pincode: query.pincode,
        page,
        limit,
      });

    return {
      items: items.map((inst) => ({
        id: inst.id,
        name: inst.name,
        location: inst.location,
        city: inst.city,
        pincode: inst.pincode,
        badgeColor: inst.badgeColor,
        crestUrl: inst.crestUrl,
        institutionType: inst.institutionType,
        isVerified: inst.isVerified,
        isFollowing: followedSet.has(inst.id),
      })),
      pagination: {
        page,
        limit,
        total,
        hasNext: page * limit < total,
      },
    };
  }

  async getById(id: string, userId: string) {
    const inst = await this.institutionsRepository.findByIdWithClasses(id);
    if (!inst) {
      throw new NotFoundException({
        code: 'INSTITUTION_NOT_FOUND',
        message: 'Institution not found.',
      });
    }

    const sub = await this.prisma.userInstitutionSubscription.findUnique({
      where: { userId_institutionId: { userId, institutionId: id } },
    });

    return {
      id: inst.id,
      name: inst.name,
      location: inst.location,
      city: inst.city,
      pincode: inst.pincode,
      badgeColor: inst.badgeColor,
      crestUrl: inst.crestUrl,
      institutionType: inst.institutionType,
      isVerified: inst.isVerified,
      isFollowing: Boolean(sub),
      selectedClass: sub?.selectedClass ?? null,
      selectedDivision: sub?.selectedDivision ?? null,
      classes: inst.classes.map((c) => c.name),
      divisions: inst.divisions.map((d) => d.name),
    };
  }

  async getInstitutionClassesById(id: string) {
    const inst = await this.institutionsRepository.findByIdWithClasses(id);
    if (!inst) {
      throw new NotFoundException({
        code: 'INSTITUTION_NOT_FOUND',
        message: 'Institution not found.',
      });
    }

    return {
      id: inst.id,
      name: inst.name,
      crestUrl: inst.crestUrl,
      classes: inst.classes.map((c) => c.name),
      divisions: inst.divisions.map((d) => d.name),
    };
  }

  async followInstitutions(userId: string, dto: FollowInstitutionDto) {
    if (dto.institutionIds && dto.institutionIds.length > 0) {
      const uniqueIds = [...new Set(dto.institutionIds)];
      const existingInstitutions = await this.prisma.institution.findMany({
        where: {
          id: { in: uniqueIds },
          status: InstitutionStatus.active,
          deletedAt: null,
        },
        select: { id: true },
      });

      if (existingInstitutions.length !== uniqueIds.length) {
        throw new BadRequestException({
          code: 'INVALID_INSTITUTION',
          message: 'One or more selected institutions do not exist or are inactive.',
        });
      }

      await this.prisma.$transaction(async (tx) => {
        for (const institutionId of uniqueIds) {
          await tx.userInstitutionSubscription.upsert({
            where: { userId_institutionId: { userId, institutionId } },
            update: {},
            create: { userId, institutionId },
          });
        }
      });
    } else if (dto.institutionId) {
      const inst = await this.prisma.institution.findFirst({
        where: {
          id: dto.institutionId,
          status: InstitutionStatus.active,
          deletedAt: null,
        },
        select: { id: true },
      });

      if (!inst) {
        throw new NotFoundException({
          code: 'INSTITUTION_NOT_FOUND',
          message: 'Institution not found.',
        });
      }

      const shouldFollow = dto.follow !== false;
      if (shouldFollow) {
        await this.prisma.userInstitutionSubscription.upsert({
          where: {
            userId_institutionId: { userId, institutionId: dto.institutionId },
          },
          update: {},
          create: { userId, institutionId: dto.institutionId },
        });
      } else {
        await this.prisma.userInstitutionSubscription.deleteMany({
          where: { userId, institutionId: dto.institutionId },
        });
      }
    }

    const subs = await this.prisma.userInstitutionSubscription.findMany({
      where: { userId },
      select: { institutionId: true },
      orderBy: { createdAt: 'asc' },
    });

    await this.auditService.log({
      actorId: userId,
      action: 'INSTITUTION_FOLLOW_UPDATED',
      resourceType: 'user_institution_subscription',
      resourceId: userId,
      metadata: { totalFollowing: subs.length },
    });

    return {
      followedInstitutionIds: subs.map((s) => s.institutionId),
      totalFollowing: subs.length,
    };
  }

  async unfollowInstitution(userId: string, institutionId: string) {
    await this.prisma.userInstitutionSubscription.deleteMany({
      where: { userId, institutionId },
    });

    const subs = await this.prisma.userInstitutionSubscription.findMany({
      where: { userId },
      select: { institutionId: true },
    });

    return {
      followedInstitutionIds: subs.map((s) => s.institutionId),
      totalFollowing: subs.length,
    };
  }

  async getFollowedInstitutionClasses(userId: string, institutionIdsCsv?: string) {
    const filterIds = institutionIdsCsv
      ? institutionIdsCsv
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      : undefined;

    const subs =
      await this.institutionsRepository.findUserSubscriptionsWithDetails(
        userId,
        filterIds,
      );

    return subs.map((sub) => ({
      id: sub.institution.id,
      name: sub.institution.name,
      crestUrl: sub.institution.crestUrl,
      classes: sub.institution.classes.map((c) => c.name),
      divisions: sub.institution.divisions.map((d) => d.name),
      selectedClass: sub.selectedClass,
      selectedDivision: sub.selectedDivision,
    }));
  }

  async saveClassDivisionConfigs(
    userId: string,
    dto: SaveClassDivisionConfigsDto,
  ) {
    const institutionIds = dto.configs.map((c) => c.institutionId);
    const institutions = await this.prisma.institution.findMany({
      where: {
        id: { in: institutionIds },
        deletedAt: null,
        status: InstitutionStatus.active,
      },
      include: {
        classes: { where: { isActive: true } },
        divisions: { where: { isActive: true } },
      },
    });

    const instMap = new Map(institutions.map((i) => [i.id, i]));

    // Validate all configs before writing
    const resolvedConfigs: Array<{
      institutionId: string;
      classId: string;
      className: string;
      divisionId: string;
      divisionName: string;
    }> = [];

    for (const cfg of dto.configs) {
      const inst = instMap.get(cfg.institutionId);
      if (!inst) {
        throw new NotFoundException({
          code: 'INSTITUTION_NOT_FOUND',
          message: `Institution ${cfg.institutionId} not found or inactive.`,
        });
      }

      const matchedClass = inst.classes.find(
        (c) => c.name.toLowerCase() === cfg.selectedClass.toLowerCase(),
      );
      if (!matchedClass) {
        throw new BadRequestException({
          code: 'INVALID_CLASS_SELECTION',
          message: `Class "${cfg.selectedClass}" is not configured for ${inst.name}.`,
        });
      }

      const matchedDivision = inst.divisions.find(
        (d) => d.name.toLowerCase() === cfg.selectedDivision.toLowerCase(),
      );
      if (!matchedDivision) {
        throw new BadRequestException({
          code: 'INVALID_DIVISION_SELECTION',
          message: `Division "${cfg.selectedDivision}" is not configured for ${inst.name}.`,
        });
      }

      resolvedConfigs.push({
        institutionId: inst.id,
        classId: matchedClass.id,
        className: matchedClass.name,
        divisionId: matchedDivision.id,
        divisionName: matchedDivision.name,
      });
    }

    await this.prisma.$transaction(async (tx) => {
      for (const item of resolvedConfigs) {
        await tx.userInstitutionSubscription.upsert({
          where: {
            userId_institutionId: {
              userId,
              institutionId: item.institutionId,
            },
          },
          update: {
            selectedClassId: item.classId,
            selectedDivisionId: item.divisionId,
            selectedClass: item.className,
            selectedDivision: item.divisionName,
          },
          create: {
            userId,
            institutionId: item.institutionId,
            selectedClassId: item.classId,
            selectedDivisionId: item.divisionId,
            selectedClass: item.className,
            selectedDivision: item.divisionName,
          },
        });
      }
    });

    await this.auditService.log({
      actorId: userId,
      action: 'CLASS_DIVISIONS_SAVED',
      resourceType: 'user_institution_subscription',
      resourceId: userId,
      metadata: { count: resolvedConfigs.length },
    });

    return this.getFollowedInstitutionClasses(userId);
  }

  async updateInstitutionClasses(
    institutionId: string,
    actorId: string,
    dto: UpdateInstitutionClassesDto,
  ) {
    const inst = await this.prisma.institution.findFirst({
      where: { id: institutionId, deletedAt: null },
    });
    if (!inst) {
      throw new NotFoundException({
        code: 'INSTITUTION_NOT_FOUND',
        message: 'Institution not found.',
      });
    }

    const uniqueClasses = [...new Set(dto.classes.map((c) => c.trim()).filter(Boolean))];
    const uniqueDivisions = [
      ...new Set(dto.divisions.map((d) => d.trim()).filter(Boolean)),
    ];

    await this.prisma.$transaction(async (tx) => {
      await tx.institutionClass.updateMany({
        where: { institutionId },
        data: { isActive: false },
      });
      for (let i = 0; i < uniqueClasses.length; i++) {
        await tx.institutionClass.upsert({
          where: {
            institutionId_name: { institutionId, name: uniqueClasses[i] },
          },
          update: { isActive: true, sortOrder: i + 1 },
          create: {
            institutionId,
            name: uniqueClasses[i],
            sortOrder: i + 1,
            isActive: true,
          },
        });
      }

      await tx.institutionDivision.updateMany({
        where: { institutionId },
        data: { isActive: false },
      });
      for (let i = 0; i < uniqueDivisions.length; i++) {
        await tx.institutionDivision.upsert({
          where: {
            institutionId_name: { institutionId, name: uniqueDivisions[i] },
          },
          update: { isActive: true, sortOrder: i + 1 },
          create: {
            institutionId,
            name: uniqueDivisions[i],
            sortOrder: i + 1,
            isActive: true,
          },
        });
      }
    });

    await this.auditService.log({
      actorId,
      action: 'INSTITUTION_CLASSES_UPDATED',
      resourceType: 'institution',
      resourceId: institutionId,
    });

    return this.getInstitutionClassesById(institutionId);
  }
}
