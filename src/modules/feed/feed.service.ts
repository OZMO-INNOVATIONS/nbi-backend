import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AdEventType,
  BadgeType,
  MediaPurpose,
  PostCategory,
  PostStatus,
  UserRole,
} from '@prisma/client';
import { PaginatedPayload } from '../../common/interfaces/api-response.interface';
import { formatRelativeTime } from '../../common/utils/sanitize.util';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { MediaService } from '../media/media.service';
import { NotificationsService } from '../notifications/notifications.service';
import {
  CreatePostDto,
  FeedPostsQueryDto,
  ReportPostDto,
  ToggleBookmarkDto,
  ToggleLikeDto,
  ToggleMuteSchoolDto,
  TogglePinDto,
  UpdatePostDto,
} from './dto/feed.dto';
import { FeedRepository } from './feed.repository';

@Injectable()
export class FeedService {
  constructor(
    private readonly feedRepository: FeedRepository,
    private readonly prisma: PrismaService,
    private readonly mediaService: MediaService,
    private readonly notificationsService: NotificationsService,
    private readonly auditService: AuditService,
  ) {}

  async getFeedPosts(
    userId: string,
    userRole: UserRole,
    query: FeedPostsQueryDto,
  ): Promise<PaginatedPayload<unknown>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;

    const { total, items, mutedSet, nextCursor } =
      await this.feedRepository.findFeedPosts({
        userId,
        userRole,
        query,
      });

    const formattedItems = await Promise.all(
      items.map((post) =>
        this.formatPost(post, mutedSet.has(post.institutionId)),
      ),
    );

    return {
      items: formattedItems,
      pagination: {
        page,
        limit,
        total,
        hasNext: page * limit < total,
        nextCursor,
      },
    };
  }

  getCategories() {
    return [
      { key: 'all', label: 'All' },
      { key: 'announcements', label: 'Announcements' },
      { key: 'homework', label: 'Homework' },
      { key: 'events', label: 'Events' },
      { key: 'fees', label: 'Fees' },
    ];
  }

  async getPostById(postId: string, userId: string) {
    const post = await this.prisma.post.findFirst({
      where: { id: postId, deletedAt: null },
      include: {
        institution: { select: { id: true, name: true, crestUrl: true } },
        author: { select: { id: true, fullName: true, role: true } },
        attachments: { orderBy: { createdAt: 'asc' } },
        likes: { where: { userId }, select: { id: true } },
        bookmarks: { where: { userId }, select: { id: true } },
        pins: { where: { userId }, select: { id: true } },
      },
    });

    if (!post) {
      throw new NotFoundException({
        code: 'POST_NOT_FOUND',
        message: 'Post not found.',
      });
    }

    const muted = await this.prisma.mutedInstitution.findUnique({
      where: { userId_institutionId: { userId, institutionId: post.institutionId } },
    });

    return this.formatPost(post, Boolean(muted));
  }

  async createPost(
    userId: string,
    userRole: UserRole,
    dto: CreatePostDto,
    attachmentFile?: Express.Multer.File,
  ) {
    const institution = await this.prisma.institution.findFirst({
      where: { id: dto.institutionId, deletedAt: null },
      include: {
        classes: { where: { isActive: true } },
        divisions: { where: { isActive: true } },
      },
    });

    if (!institution) {
      throw new NotFoundException({
        code: 'INSTITUTION_NOT_FOUND',
        message: 'Institution not found.',
      });
    }

    if (dto.targetClass) {
      const validClass = institution.classes.some(
        (c) => c.name.toLowerCase() === dto.targetClass!.toLowerCase(),
      );
      if (!validClass) {
        throw new BadRequestException({
          code: 'INVALID_TARGET_CLASS',
          message: `Class "${dto.targetClass}" does not exist for ${institution.name}.`,
        });
      }
    }

    if (dto.targetDivision) {
      const validDivision = institution.divisions.some(
        (d) => d.name.toLowerCase() === dto.targetDivision!.toLowerCase(),
      );
      if (!validDivision) {
        throw new BadRequestException({
          code: 'INVALID_TARGET_DIVISION',
          message: `Division "${dto.targetDivision}" does not exist for ${institution.name}.`,
        });
      }
    }

    let uploadedAttachment: {
      url: string | null;
      storagePath: string;
      fileName: string;
      fileSizeLabel: string;
      fileSizeBytes: number;
      mimeType: string;
    } | null = null;

    if (attachmentFile) {
      uploadedAttachment = await this.mediaService.uploadFile(
        userId,
        attachmentFile,
        MediaPurpose.post_attachment,
      );
    }

    const badgeType =
      dto.badgeType ??
      (dto.isUrgent
        ? BadgeType.urgent
        : this.defaultBadgeTypeForCategory(dto.category));
    const badgeText =
      dto.badgeText ?? this.defaultBadgeTextForType(badgeType);

    const status = dto.status ?? PostStatus.published;
    const publishedAt =
      status === PostStatus.scheduled && dto.scheduledFor
        ? new Date(dto.scheduledFor)
        : new Date();

    const canAdminPin =
      userRole === UserRole.institution || userRole === UserRole.super_admin;

    const created = await this.prisma.post.create({
      data: {
        institutionId: dto.institutionId,
        authorId: userId,
        category: dto.category,
        badgeType,
        badgeText,
        title: dto.title,
        content: dto.content,
        targetClass: dto.targetClass ?? null,
        targetDivision: dto.targetDivision ?? null,
        isUrgent: Boolean(dto.isUrgent || badgeType === BadgeType.urgent),
        isPinnedByAdmin: canAdminPin ? Boolean(dto.isPinnedByAdmin) : false,
        status,
        publishedAt,
        scheduledFor: dto.scheduledFor ? new Date(dto.scheduledFor) : null,
        ...(uploadedAttachment && uploadedAttachment.url
          ? {
              attachments: {
                create: {
                  fileUrl: uploadedAttachment.url,
                  storagePath: uploadedAttachment.storagePath,
                  fileName: uploadedAttachment.fileName,
                  fileSizeLabel: uploadedAttachment.fileSizeLabel,
                  fileSizeBytes: uploadedAttachment.fileSizeBytes,
                  mimeType: uploadedAttachment.mimeType,
                },
              },
            }
          : dto.attachmentUrl
            ? {
                attachments: {
                  create: {
                    fileUrl: dto.attachmentUrl,
                    fileName: dto.attachmentName || 'Attachment',
                    fileSizeLabel: dto.attachmentSize || '1.0 MB',
                    mimeType: dto.attachmentMimeType || 'application/pdf',
                  },
                },
              }
            : {}),
      },
      include: {
        institution: { select: { id: true, name: true, crestUrl: true } },
        author: { select: { id: true, fullName: true, role: true } },
        attachments: true,
        likes: { where: { userId }, select: { id: true } },
        bookmarks: { where: { userId }, select: { id: true } },
        pins: { where: { userId }, select: { id: true } },
      },
    });

    await this.auditService.log({
      actorId: userId,
      action: 'POST_CREATED',
      resourceType: 'post',
      resourceId: created.id,
      metadata: {
        institutionId: created.institutionId,
        category: created.category,
        status: created.status,
      },
    });

    if (created.status === PostStatus.published) {
      await this.notificationsService.enqueuePostNotification({
        postId: created.id,
        institutionId: created.institutionId,
        institutionName: created.institution.name,
        authorId: userId,
        category: created.category,
        title: created.title,
        content: created.content,
        targetClass: created.targetClass,
        targetDivision: created.targetDivision,
      });
    }

    return this.formatPost(created, false);
  }

  async updatePost(
    postId: string,
    userId: string,
    userRole: UserRole,
    dto: UpdatePostDto,
  ) {
    const post = await this.prisma.post.findFirst({
      where: { id: postId, deletedAt: null },
    });
    if (!post) {
      throw new NotFoundException({
        code: 'POST_NOT_FOUND',
        message: 'Post not found.',
      });
    }

    await this.assertCanManagePost(post.institutionId, post.authorId, userId, userRole);

    const updated = await this.prisma.post.update({
      where: { id: postId },
      data: {
        ...(dto.category !== undefined ? { category: dto.category } : {}),
        ...(dto.badgeType !== undefined ? { badgeType: dto.badgeType } : {}),
        ...(dto.badgeText !== undefined ? { badgeText: dto.badgeText } : {}),
        ...(dto.title !== undefined ? { title: dto.title } : {}),
        ...(dto.content !== undefined ? { content: dto.content } : {}),
        ...(dto.targetClass !== undefined ? { targetClass: dto.targetClass } : {}),
        ...(dto.targetDivision !== undefined
          ? { targetDivision: dto.targetDivision }
          : {}),
        ...(dto.isUrgent !== undefined ? { isUrgent: dto.isUrgent } : {}),
        ...(dto.isPinnedByAdmin !== undefined &&
        (userRole === UserRole.institution || userRole === UserRole.super_admin)
          ? { isPinnedByAdmin: dto.isPinnedByAdmin }
          : {}),
        ...(dto.status !== undefined ? { status: dto.status } : {}),
      },
      include: {
        institution: { select: { id: true, name: true, crestUrl: true } },
        author: { select: { id: true, fullName: true, role: true } },
        attachments: true,
        likes: { where: { userId }, select: { id: true } },
        bookmarks: { where: { userId }, select: { id: true } },
        pins: { where: { userId }, select: { id: true } },
      },
    });

    await this.auditService.log({
      actorId: userId,
      action: 'POST_UPDATED',
      resourceType: 'post',
      resourceId: postId,
    });

    return this.formatPost(updated, false);
  }

  async deletePost(postId: string, userId: string, userRole: UserRole) {
    const post = await this.prisma.post.findFirst({
      where: { id: postId, deletedAt: null },
    });
    if (!post) {
      throw new NotFoundException({
        code: 'POST_NOT_FOUND',
        message: 'Post not found.',
      });
    }

    await this.assertCanManagePost(post.institutionId, post.authorId, userId, userRole);

    await this.prisma.post.update({
      where: { id: postId },
      data: {
        status: PostStatus.archived,
        deletedAt: new Date(),
      },
    });

    await this.auditService.log({
      actorId: userId,
      action: 'POST_DELETED',
      resourceType: 'post',
      resourceId: postId,
    });

    return { deleted: true, postId };
  }

  async toggleLike(userId: string, dto: ToggleLikeDto) {
    const post = await this.prisma.post.findFirst({
      where: { id: dto.postId, deletedAt: null },
      select: { id: true, likesCount: true },
    });
    if (!post) {
      throw new NotFoundException({
        code: 'POST_NOT_FOUND',
        message: 'Post not found.',
      });
    }

    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.postLike.findUnique({
        where: { postId_userId: { postId: dto.postId, userId } },
      });

      const targetState =
        dto.isLiked !== undefined ? dto.isLiked : !Boolean(existing);

      let likesCount = post.likesCount;

      if (targetState && !existing) {
        await tx.postLike.create({
          data: { postId: dto.postId, userId },
        });
        const updated = await tx.post.update({
          where: { id: dto.postId },
          data: { likesCount: { increment: 1 } },
          select: { likesCount: true },
        });
        likesCount = updated.likesCount;
      } else if (!targetState && existing) {
        await tx.postLike.delete({
          where: { postId_userId: { postId: dto.postId, userId } },
        });
        const updated = await tx.post.update({
          where: { id: dto.postId },
          data: {
            likesCount: { decrement: post.likesCount > 0 ? 1 : 0 },
          },
          select: { likesCount: true },
        });
        likesCount = Math.max(0, updated.likesCount);
      }

      return {
        postId: dto.postId,
        isLiked: targetState,
        likesCount,
      };
    });
  }

  async toggleBookmark(userId: string, dto: ToggleBookmarkDto) {
    const post = await this.prisma.post.findFirst({
      where: { id: dto.postId, deletedAt: null },
      select: { id: true },
    });
    if (!post) {
      throw new NotFoundException({
        code: 'POST_NOT_FOUND',
        message: 'Post not found.',
      });
    }

    const existing = await this.prisma.postBookmark.findUnique({
      where: { postId_userId: { postId: dto.postId, userId } },
    });

    const targetState =
      dto.isBookmarked !== undefined ? dto.isBookmarked : !Boolean(existing);

    if (targetState && !existing) {
      await this.prisma.postBookmark.create({
        data: { postId: dto.postId, userId },
      });
    } else if (!targetState && existing) {
      await this.prisma.postBookmark.delete({
        where: { postId_userId: { postId: dto.postId, userId } },
      });
    }

    return {
      postId: dto.postId,
      isBookmarked: targetState,
    };
  }

  async togglePin(userId: string, userRole: UserRole, dto: TogglePinDto) {
    const post = await this.prisma.post.findFirst({
      where: { id: dto.postId, deletedAt: null },
      select: { id: true, institutionId: true, authorId: true, isPinnedByAdmin: true },
    });
    if (!post) {
      throw new NotFoundException({
        code: 'POST_NOT_FOUND',
        message: 'Post not found.',
      });
    }

    if (dto.scope === 'admin') {
      if (userRole !== UserRole.institution && userRole !== UserRole.super_admin) {
        throw new ForbiddenException({
          code: 'FORBIDDEN_ROLE',
          message: 'Only institution admins can pin posts globally for an institution.',
        });
      }
      await this.assertCanManagePost(
        post.institutionId,
        post.authorId,
        userId,
        userRole,
      );

      const nextPinned =
        dto.isPinned !== undefined ? dto.isPinned : !post.isPinnedByAdmin;
      await this.prisma.post.update({
        where: { id: dto.postId },
        data: { isPinnedByAdmin: nextPinned },
      });

      return { postId: dto.postId, isPinned: nextPinned, scope: 'admin' };
    }

    const existing = await this.prisma.postPin.findUnique({
      where: { postId_userId: { postId: dto.postId, userId } },
    });
    const targetState =
      dto.isPinned !== undefined ? dto.isPinned : !Boolean(existing);

    if (targetState && !existing) {
      await this.prisma.postPin.create({
        data: { postId: dto.postId, userId },
      });
    } else if (!targetState && existing) {
      await this.prisma.postPin.delete({
        where: { postId_userId: { postId: dto.postId, userId } },
      });
    }

    return {
      postId: dto.postId,
      isPinned: targetState,
    };
  }

  async toggleMuteSchool(userId: string, dto: ToggleMuteSchoolDto) {
    const inst = await this.prisma.institution.findFirst({
      where: { id: dto.institutionId, deletedAt: null },
      select: { id: true },
    });
    if (!inst) {
      throw new NotFoundException({
        code: 'INSTITUTION_NOT_FOUND',
        message: 'Institution not found.',
      });
    }

    const existing = await this.prisma.mutedInstitution.findUnique({
      where: {
        userId_institutionId: { userId, institutionId: dto.institutionId },
      },
    });
    const targetState =
      dto.isMuted !== undefined ? dto.isMuted : !Boolean(existing);

    if (targetState && !existing) {
      await this.prisma.mutedInstitution.create({
        data: { userId, institutionId: dto.institutionId },
      });
    } else if (!targetState && existing) {
      await this.prisma.mutedInstitution.delete({
        where: {
          userId_institutionId: { userId, institutionId: dto.institutionId },
        },
      });
    }

    return {
      institutionId: dto.institutionId,
      isMuted: targetState,
    };
  }

  async reportPost(userId: string, dto: ReportPostDto) {
    const post = await this.prisma.post.findFirst({
      where: { id: dto.postId, deletedAt: null },
      select: { id: true },
    });
    if (!post) {
      throw new NotFoundException({
        code: 'POST_NOT_FOUND',
        message: 'Post not found.',
      });
    }

    const report = await this.prisma.postReport.create({
      data: {
        postId: dto.postId,
        reporterId: userId,
        reason: dto.reason,
      },
    });

    await this.auditService.log({
      actorId: userId,
      action: 'POST_REPORTED',
      resourceType: 'post_report',
      resourceId: report.id,
      metadata: { postId: dto.postId },
    });

    return {
      reportId: report.id,
      status: report.status,
    };
  }

  async getSponsoredAds() {
    const ads = await this.prisma.sponsoredAd.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    });

    return ads.map((ad) => ({
      id: ad.id,
      title: ad.title,
      description: ad.description,
      mediaUrl: ad.mediaUrl,
      thumbnailUrl: ad.thumbnailUrl,
      isVideo: ad.isVideo,
      actionText: ad.actionText,
      actionUrl: ad.actionUrl,
      discountTag: ad.discountTag,
    }));
  }

  async trackAdEvent(adId: number, userId: string | undefined, event: AdEventType) {
    const ad = await this.prisma.sponsoredAd.findUnique({ where: { id: adId } });
    if (!ad) {
      throw new NotFoundException({
        code: 'AD_NOT_FOUND',
        message: 'Sponsored advertisement not found.',
      });
    }

    await this.prisma.$transaction([
      this.prisma.adEvent.create({
        data: {
          adId,
          userId: userId ?? null,
          eventType: event,
        },
      }),
      this.prisma.sponsoredAd.update({
        where: { id: adId },
        data:
          event === AdEventType.impression
            ? { impressionsCount: { increment: 1 } }
            : { clicksCount: { increment: 1 } },
      }),
    ]);

    return { tracked: true, adId, event };
  }

  private async assertCanManagePost(
    institutionId: string,
    authorId: string,
    actorId: string,
    actorRole: UserRole,
  ): Promise<void> {
    if (actorRole === UserRole.super_admin) return;

    if (actorRole === UserRole.institution) {
      const ws = await this.prisma.workspace.findFirst({
        where: {
          institutionId,
          OR: [
            { ownerUserId: actorId },
            { members: { some: { userId: actorId, isActive: true } } },
          ],
        },
        select: { id: true },
      });
      if (!ws) {
        throw new ForbiddenException({
          code: 'INSTITUTION_ACCESS_DENIED',
          message: 'You do not have permission to manage posts for this institution.',
        });
      }
      return;
    }

    if (actorRole === UserRole.teacher && authorId === actorId) {
      return;
    }

    throw new ForbiddenException({
      code: 'FORBIDDEN',
      message: 'You are not authorized to modify or delete this post.',
    });
  }

  private defaultBadgeTypeForCategory(category: PostCategory): BadgeType {
    switch (category) {
      case PostCategory.homework:
        return BadgeType.homework;
      case PostCategory.events:
        return BadgeType.events;
      case PostCategory.fees:
        return BadgeType.fees;
      default:
        return BadgeType.announcement;
    }
  }

  private defaultBadgeTextForType(badgeType: BadgeType): string {
    switch (badgeType) {
      case BadgeType.urgent:
        return '📌 URGENT';
      case BadgeType.homework:
        return 'HOMEWORK';
      case BadgeType.events:
        return '🏆 EVENTS';
      case BadgeType.fees:
        return '💳 FEES';
      default:
        return '📢 ANNOUNCEMENT';
    }
  }

  private async formatPost(
    post: {
      id: string;
      institutionId: string;
      category: PostCategory;
      badgeText: string;
      badgeType: BadgeType;
      title: string;
      content: string;
      targetClass: string | null;
      targetDivision: string | null;
      isUrgent: boolean;
      isPinnedByAdmin: boolean;
      status: PostStatus;
      likesCount: number;
      publishedAt: Date;
      createdAt: Date;
      institution: { id: string; name: string; crestUrl: string | null };
      author: { id: string; fullName: string; role: UserRole };
      attachments: Array<{
        id: string;
        fileUrl: string;
        storagePath?: string | null;
        fileName: string;
        fileSizeLabel: string;
        mimeType: string;
      }>;
      likes: Array<{ id: string }>;
      bookmarks: Array<{ id: string }>;
      pins: Array<{ id: string }>;
    },
    isMuted: boolean,
  ) {
    const resolvedAttachments = await Promise.all(
      post.attachments.map(async (att) => {
        if (
          att.storagePath &&
          typeof this.mediaService.resolveAttachmentUrl === 'function'
        ) {
          const freshUrl = await this.mediaService.resolveAttachmentUrl(
            att.storagePath,
            att.fileUrl,
          );
          return { ...att, fileUrl: freshUrl };
        }
        return att;
      }),
    );

    const primaryAttachment = resolvedAttachments[0] ?? null;
    const roleLabel =
      post.author.role === UserRole.institution
        ? 'Admin'
        : post.author.role === UserRole.teacher
          ? post.author.fullName
          : 'Staff';

    return {
      id: post.id,
      institutionId: post.institutionId,
      schoolName: post.institution.name,
      schoolLogo: post.institution.crestUrl,
      authorMeta: `${roleLabel} • ${formatRelativeTime(post.publishedAt)}`,
      category: post.category,
      badgeText: post.badgeText,
      badgeType: post.badgeType,
      title: post.title,
      content: post.content,
      targetClass: post.targetClass,
      targetDivision: post.targetDivision,
      isUrgent: post.isUrgent,
      attachmentName: primaryAttachment?.fileName ?? null,
      attachmentSize: primaryAttachment?.fileSizeLabel ?? null,
      attachmentUrl: primaryAttachment?.fileUrl ?? null,
      attachments: resolvedAttachments,
      likesCount: post.likesCount,
      isLiked: post.likes.length > 0,
      isBookmarked: post.bookmarks.length > 0,
      isPinned: post.pins.length > 0 || post.isPinnedByAdmin,
      isMuted,
      status: post.status,
      createdAt: post.publishedAt.toISOString(),
    };
  }
}
