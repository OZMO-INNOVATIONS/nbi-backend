import { Injectable } from '@nestjs/common';
import { InstitutionStatus, WorkspaceMemberRole, WorkspaceStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

const DEFAULT_CLASSES = ['LKG', 'UKG', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10'];
const DEFAULT_DIVISIONS = ['A', 'B', 'C', 'D', 'E'];

@Injectable()
export class WorkspacesRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findByWorkspaceName(workspaceName: string) {
    return this.prisma.workspace.findUnique({
      where: { workspaceName },
      select: { id: true, workspaceName: true },
    });
  }

  async findByInstitutionCode(institutionCode: string) {
    return this.prisma.workspace.findUnique({
      where: { institutionCode },
      select: { id: true, institutionCode: true },
    });
  }

  async findUserWorkspaces(userId: string) {
    return this.prisma.workspace.findMany({
      where: {
        OR: [
          { ownerUserId: userId },
          { members: { some: { userId, isActive: true } } },
        ],
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findWorkspaceById(id: string) {
    return this.prisma.workspace.findUnique({
      where: { id },
      include: {
        members: {
          where: { isActive: true },
          include: {
            user: {
              select: {
                id: true,
                fullName: true,
                email: true,
                phone: true,
                role: true,
              },
            },
          },
        },
      },
    });
  }

  async createWorkspaceWithInstitution(input: {
    ownerUserId: string;
    institutionName: string;
    workspaceName: string;
    institutionType: string;
    institutionCode: string;
    schoolLogoUrl: string | null;
    adminFullName: string;
    adminDesignation: string;
    adminEmail: string;
    adminMobile: string;
    location: string;
    city: string;
    pincode: string;
  }) {
    return this.prisma.$transaction(async (tx) => {
      const institution = await tx.institution.create({
        data: {
          name: input.institutionName,
          location: input.location,
          city: input.city,
          pincode: input.pincode,
          crestUrl: input.schoolLogoUrl,
          institutionType: input.institutionType,
          institutionCode: input.institutionCode,
          isVerified: true,
          status: InstitutionStatus.active,
        },
      });

      await tx.institutionClass.createMany({
        data: DEFAULT_CLASSES.map((name, idx) => ({
          institutionId: institution.id,
          name,
          sortOrder: idx + 1,
        })),
      });

      await tx.institutionDivision.createMany({
        data: DEFAULT_DIVISIONS.map((name, idx) => ({
          institutionId: institution.id,
          name,
          sortOrder: idx + 1,
        })),
      });

      const workspace = await tx.workspace.create({
        data: {
          institutionId: institution.id,
          ownerUserId: input.ownerUserId,
          institutionName: input.institutionName,
          workspaceName: input.workspaceName,
          institutionType: input.institutionType,
          institutionCode: input.institutionCode,
          schoolLogoUrl: input.schoolLogoUrl,
          adminFullName: input.adminFullName,
          adminDesignation: input.adminDesignation,
          adminEmail: input.adminEmail,
          adminMobile: input.adminMobile,
          status: WorkspaceStatus.active,
          statusLabel: 'Active & Verified',
        },
      });

      await tx.workspaceMember.create({
        data: {
          workspaceId: workspace.id,
          userId: input.ownerUserId,
          memberRole: WorkspaceMemberRole.owner,
          designation: input.adminDesignation,
          isActive: true,
        },
      });

      await tx.userInstitutionSubscription.upsert({
        where: {
          userId_institutionId: {
            userId: input.ownerUserId,
            institutionId: institution.id,
          },
        },
        update: {},
        create: {
          userId: input.ownerUserId,
          institutionId: institution.id,
        },
      });

      return workspace;
    });
  }
}
