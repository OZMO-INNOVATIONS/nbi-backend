import { Injectable } from '@nestjs/common';
import { InstitutionStatus, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class InstitutionsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async searchInstitutions(params: {
    userId: string;
    q?: string;
    city?: string;
    pincode?: string;
    page: number;
    limit: number;
  }) {
    const where: Prisma.InstitutionWhereInput = {
      status: InstitutionStatus.active,
      deletedAt: null,
      ...(params.city
        ? { city: { contains: params.city, mode: 'insensitive' } }
        : {}),
      ...(params.pincode ? { pincode: params.pincode } : {}),
      ...(params.q
        ? {
            OR: [
              { name: { contains: params.q, mode: 'insensitive' } },
              { location: { contains: params.q, mode: 'insensitive' } },
              { city: { contains: params.q, mode: 'insensitive' } },
              { pincode: { contains: params.q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [total, items, userSubs] = await this.prisma.$transaction([
      this.prisma.institution.count({ where }),
      this.prisma.institution.findMany({
        where,
        orderBy: [{ isVerified: 'desc' }, { name: 'asc' }],
        skip: (params.page - 1) * params.limit,
        take: params.limit,
      }),
      this.prisma.userInstitutionSubscription.findMany({
        where: { userId: params.userId },
        select: { institutionId: true },
      }),
    ]);

    const followedSet = new Set(userSubs.map((s) => s.institutionId));
    return { total, items, followedSet };
  }

  async findByIdWithClasses(id: string) {
    return this.prisma.institution.findFirst({
      where: { id, deletedAt: null },
      include: {
        classes: {
          where: { isActive: true },
          orderBy: { sortOrder: 'asc' },
        },
        divisions: {
          where: { isActive: true },
          orderBy: { sortOrder: 'asc' },
        },
      },
    });
  }

  async findUserSubscriptionsWithDetails(
    userId: string,
    institutionIdsFilter?: string[],
  ) {
    return this.prisma.userInstitutionSubscription.findMany({
      where: {
        userId,
        ...(institutionIdsFilter && institutionIdsFilter.length > 0
          ? { institutionId: { in: institutionIdsFilter } }
          : {}),
        institution: { deletedAt: null, status: InstitutionStatus.active },
      },
      include: {
        institution: {
          include: {
            classes: {
              where: { isActive: true },
              orderBy: { sortOrder: 'asc' },
            },
            divisions: {
              where: { isActive: true },
              orderBy: { sortOrder: 'asc' },
            },
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    });
  }
}
