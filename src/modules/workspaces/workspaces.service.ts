import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { MediaPurpose, UserRole, WorkspaceMemberRole } from '@prisma/client';
import { slugifyWorkspaceName } from '../../common/utils/sanitize.util';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { MediaService } from '../media/media.service';
import {
  AddWorkspaceMemberDto,
  CreateWorkspaceDto,
} from './dto/workspaces.dto';
import { WorkspacesRepository } from './workspaces.repository';

@Injectable()
export class WorkspacesService {
  constructor(
    private readonly workspacesRepository: WorkspacesRepository,
    private readonly mediaService: MediaService,
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  getMetadata() {
    return {
      institutionTypes: [
        'Higher Secondary School',
        'High School & Primary',
        'Degree College / University',
        'Coaching & Entrance Academy',
        'International School',
      ],
      designations: [
        'Principal / Headmaster',
        'Director / Chairperson',
        'Dean / Administrator',
        'Vice Principal',
        'IT Admin / Technical Officer',
        'Trustee / Correspondent',
      ],
    };
  }

  async checkSubdomain(rawWorkspaceName: string) {
    const workspaceName = slugifyWorkspaceName(rawWorkspaceName);
    const existing =
      await this.workspacesRepository.findByWorkspaceName(workspaceName);

    if (!existing) {
      return {
        workspaceName,
        available: true,
        suggestedAlternatives: [],
      };
    }

    const candidates = [
      `${workspaceName}-official`,
      `${workspaceName}-india`,
      `${workspaceName}-1`,
    ];

    const conflicts = await this.prisma.workspace.findMany({
      where: { workspaceName: { in: candidates } },
      select: { workspaceName: true },
    });
    const taken = new Set(conflicts.map((c) => c.workspaceName));

    return {
      workspaceName,
      available: false,
      suggestedAlternatives: candidates.filter((c) => !taken.has(c)),
    };
  }

  async listUserWorkspaces(userId: string) {
    const workspaces = await this.workspacesRepository.findUserWorkspaces(userId);
    return workspaces.map((w) => this.formatWorkspace(w));
  }

  async getWorkspaceDetails(workspaceId: string, userId: string, userRole: UserRole) {
    const workspace = await this.workspacesRepository.findWorkspaceById(workspaceId);
    if (!workspace) {
      throw new NotFoundException({
        code: 'WORKSPACE_NOT_FOUND',
        message: 'Workspace not found.',
      });
    }

    const isMember =
      workspace.ownerUserId === userId ||
      workspace.members.some((m) => m.userId === userId);
    if (!isMember && userRole !== UserRole.super_admin) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'You do not have access to this workspace.',
      });
    }

    return {
      ...this.formatWorkspace(workspace),
      members: workspace.members.map((m) => ({
        id: m.id,
        userId: m.userId,
        memberRole: m.memberRole,
        designation: m.designation,
        fullName: m.user.fullName,
        email: m.user.email,
        phone: m.user.phone,
        role: m.user.role,
      })),
    };
  }

  async createWorkspace(
    userId: string,
    dto: CreateWorkspaceDto,
    logoFile?: Express.Multer.File,
  ) {
    const normalizedSlug = slugifyWorkspaceName(dto.workspaceName);
    const [existingSlug, existingCode] = await Promise.all([
      this.workspacesRepository.findByWorkspaceName(normalizedSlug),
      this.workspacesRepository.findByInstitutionCode(dto.institutionCode),
    ]);

    if (existingSlug) {
      throw new ConflictException({
        code: 'WORKSPACE_SLUG_TAKEN',
        message: `Workspace slug "${normalizedSlug}" is already taken.`,
      });
    }

    if (existingCode) {
      throw new ConflictException({
        code: 'INSTITUTION_CODE_EXISTS',
        message: `Institution code "${dto.institutionCode}" already exists.`,
      });
    }

    let schoolLogoUrl = dto.schoolLogoUrl ?? null;
    if (logoFile) {
      const uploaded = await this.mediaService.uploadFile(
        userId,
        logoFile,
        MediaPurpose.school_logo,
      );
      schoolLogoUrl = uploaded.url;
    }

    const workspace = await this.workspacesRepository.createWorkspaceWithInstitution({
      ownerUserId: userId,
      institutionName: dto.institutionName,
      workspaceName: normalizedSlug,
      institutionType: dto.institutionType,
      institutionCode: dto.institutionCode,
      schoolLogoUrl,
      adminFullName: dto.adminFullName,
      adminDesignation: dto.adminDesignation,
      adminEmail: dto.adminEmail,
      adminMobile: dto.adminMobile,
      location: dto.location || 'India',
      city: dto.city || 'India',
      pincode: dto.pincode || '000000',
    });

    await this.auditService.log({
      actorId: userId,
      action: 'WORKSPACE_CREATED',
      resourceType: 'workspace',
      resourceId: workspace.id,
      metadata: {
        institutionId: workspace.institutionId,
        workspaceName: workspace.workspaceName,
      },
    });

    return this.formatWorkspace(workspace);
  }

  async addMember(
    workspaceId: string,
    actorId: string,
    actorRole: UserRole,
    dto: AddWorkspaceMemberDto,
  ) {
    const workspace = await this.workspacesRepository.findWorkspaceById(workspaceId);
    if (!workspace) {
      throw new NotFoundException({
        code: 'WORKSPACE_NOT_FOUND',
        message: 'Workspace not found.',
      });
    }

    const isAdmin =
      actorRole === UserRole.super_admin ||
      workspace.ownerUserId === actorId ||
      workspace.members.some(
        (m) =>
          m.userId === actorId &&
          (m.memberRole === WorkspaceMemberRole.owner ||
            m.memberRole === WorkspaceMemberRole.admin),
      );

    if (!isAdmin) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Only workspace owners or admins can manage members.',
      });
    }

    const targetUser = await this.prisma.user.findUnique({
      where: { phone: dto.phone },
    });
    if (!targetUser || targetUser.deletedAt !== null) {
      throw new NotFoundException({
        code: 'USER_NOT_FOUND',
        message: 'No active user found with that mobile number.',
      });
    }

    const member = await this.prisma.workspaceMember.upsert({
      where: {
        workspaceId_userId: {
          workspaceId,
          userId: targetUser.id,
        },
      },
      update: {
        memberRole: dto.memberRole,
        designation: dto.designation ?? null,
        isActive: true,
      },
      create: {
        workspaceId,
        userId: targetUser.id,
        memberRole: dto.memberRole,
        designation: dto.designation ?? null,
      },
      include: {
        user: {
          select: { id: true, fullName: true, email: true, phone: true, role: true },
        },
      },
    });

    await this.auditService.log({
      actorId,
      action: 'WORKSPACE_MEMBER_ADDED',
      resourceType: 'workspace_member',
      resourceId: member.id,
      metadata: { workspaceId, targetUserId: targetUser.id, memberRole: dto.memberRole },
    });

    return member;
  }

  async removeMember(
    workspaceId: string,
    memberId: string,
    actorId: string,
    actorRole: UserRole,
  ) {
    const workspace = await this.workspacesRepository.findWorkspaceById(workspaceId);
    if (!workspace) {
      throw new NotFoundException({
        code: 'WORKSPACE_NOT_FOUND',
        message: 'Workspace not found.',
      });
    }

    const isAdmin =
      actorRole === UserRole.super_admin || workspace.ownerUserId === actorId;
    if (!isAdmin) {
      throw new ForbiddenException({
        code: 'FORBIDDEN',
        message: 'Only the workspace owner or super admin can remove members.',
      });
    }

    const member = await this.prisma.workspaceMember.findUnique({
      where: { id: memberId },
    });
    if (!member || member.workspaceId !== workspaceId) {
      throw new NotFoundException({
        code: 'MEMBER_NOT_FOUND',
        message: 'Workspace member not found.',
      });
    }
    if (member.userId === workspace.ownerUserId) {
      throw new ConflictException({
        code: 'CANNOT_REMOVE_OWNER',
        message: 'Workspace owner cannot be removed.',
      });
    }

    await this.prisma.workspaceMember.update({
      where: { id: memberId },
      data: { isActive: false },
    });

    return { removed: true };
  }

  private formatWorkspace(w: {
    id: string;
    institutionId: string;
    institutionName: string;
    workspaceName: string;
    institutionType: string;
    institutionCode: string;
    schoolLogoUrl: string | null;
    adminFullName: string;
    adminDesignation: string;
    adminEmail: string;
    adminMobile: string;
    statusLabel: string;
    createdAt: Date;
  }) {
    return {
      id: w.id,
      institutionId: w.institutionId,
      institutionName: w.institutionName,
      workspaceName: w.workspaceName,
      workspaceUrl: `nbi.in/${w.workspaceName}`,
      institutionType: w.institutionType,
      institutionCode: w.institutionCode,
      schoolLogoUrl: w.schoolLogoUrl,
      adminFullName: w.adminFullName,
      adminDesignation: w.adminDesignation,
      adminEmail: w.adminEmail,
      adminMobile: w.adminMobile,
      status: w.statusLabel,
      createdDate: w.createdAt.toISOString(),
    };
  }
}
