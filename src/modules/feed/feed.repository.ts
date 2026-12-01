import { Injectable } from '@nestjs/common';
import { PostCategory, PostStatus, Prisma, UserRole } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { FeedPostsQueryDto } from './dto/feed.dto';

@Injectable()
export class FeedRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findFeedPosts(params: {
    userId: string;
    userRole: UserRole;
    query: FeedPostsQueryDto;
  }) {
    const page = params.query.page ?? 1;
    const limit = params.query.limit ?? 20;

    // Fetch user's subscriptions and managed institutions + muted schools in parallel
    const [subscriptions, managedWorkspaces, mutedRows, userPinnedRows] =
      await Promise.all([
        this.prisma.userInstitutionSubscription.findMany({
          where: { userId: params.userId },
          select: {
            institutionId: true,
            selectedClass: true,
            selectedDivision: true,
          },
        }),
        params.userRole === UserRole.institution ||
        params.userRole === UserRole.teacher
          ? this.prisma.workspace.findMany({
              where: {
                OR: [
                  { ownerUserId: params.userId },
                  { members: { some: { userId: params.userId, isActive: true } } },
                ],
              },
              select: { institutionId: true },
            })
          : Promise.resolve([]),
        this.prisma.mutedInstitution.findMany({
          where: { userId: params.userId },
          select: { institutionId: true },
        }),
        this.prisma.postPin.findMany({
          where: { userId: params.userId },
          select: { postId: true },
        }),
      ]);

    const mutedSet = new Set(mutedRows.map((m) => m.institutionId));
    const userPinnedIds = userPinnedRows.map((p) => p.postId);
    const managedInstitutionIds = new Set(
      managedWorkspaces.map((w) => w.institutionId),
    );

    const allowedInstitutionFilters: Prisma.PostWhereInput[] = [];

    if (params.userRole === UserRole.super_admin) {
      // Super admin can view all active posts or filter by institutionId
    } else {
      for (const instId of managedInstitutionIds) {
        allowedInstitutionFilters.push({ institutionId: instId });
      }

      for (const sub of subscriptions) {
        if (managedInstitutionIds.has(sub.institutionId)) continue;
        if (params.query.excludeMuted && mutedSet.has(sub.institutionId)) continue;

        const classClause: Prisma.PostWhereInput = sub.selectedClass
          ? {
              OR: [
                { targetClass: null },
                { targetClass: sub.selectedClass },
              ],
            }
          : {};

        const divisionClause: Prisma.PostWhereInput = sub.selectedDivision
          ? {
              OR: [
                { targetDivision: null },
                { targetDivision: sub.selectedDivision },
              ],
            }
          : {};

        allowedInstitutionFilters.push({
          AND: [{ institutionId: sub.institutionId }, classClause, divisionClause],
        });
      }

      if (allowedInstitutionFilters.length === 0) {
        return { total: 0, items: [], mutedSet, nextCursor: null };
      }
    }

    const now = new Date();
    const categoryFilter =
      params.query.category && params.query.category !== 'all'
        ? (params.query.category as PostCategory)
        : undefined;

    const where: Prisma.PostWhereInput = {
      deletedAt: null,
      AND: [
        {
          OR: [
            { status: PostStatus.published },
            { status: PostStatus.scheduled, scheduledFor: { lte: now } },
          ],
        },
        ...(allowedInstitutionFilters.length > 0
          ? [{ OR: allowedInstitutionFilters }]
          : []),
        ...(params.query.institutionId
          ? [{ institutionId: params.query.institutionId }]
          : []),
        ...(categoryFilter ? [{ category: categoryFilter }] : []),
        ...(params.query.bookmarkedOnly
          ? [{ bookmarks: { some: { userId: params.userId } } }]
          : []),
        ...(params.query.excludeMuted && mutedSet.size > 0
          ? [{ institutionId: { notIn: [...mutedSet] } }]
          : []),
        ...(params.query.q
          ? [
              {
                OR: [
                  { title: { contains: params.query.q, mode: 'insensitive' as const } },
                  { content: { contains: params.query.q, mode: 'insensitive' as const } },
                  {
                    institution: {
                      name: { contains: params.query.q, mode: 'insensitive' as const },
                    },
                  },
                ],
              },
            ]
          : []),
      ],
    };

    const [total, posts] = await this.prisma.$transaction([
      this.prisma.post.count({ where }),
      this.prisma.post.findMany({
        where,
        include: {
          institution: {
            select: { id: true, name: true, crestUrl: true },
          },
          author: {
            select: { id: true, fullName: true, role: true },
          },
          attachments: {
            orderBy: { createdAt: 'asc' },
          },
          likes: {
            where: { userId: params.userId },
            select: { id: true },
          },
          bookmarks: {
            where: { userId: params.userId },
            select: { id: true },
          },
          pins: {
            where: { userId: params.userId },
            select: { id: true },
          },
        },
        orderBy: [{ isPinnedByAdmin: 'desc' }, { publishedAt: 'desc' }, { id: 'desc' }],
        ...(params.query.cursor
          ? { cursor: { id: params.query.cursor }, skip: 1 }
          : { skip: (page - 1) * limit }),
        take: limit,
      }),
    ]);

    // Prioritize user-pinned posts at the top of the current page while keeping DB sort
    const pinnedSet = new Set(userPinnedIds);
    const sorted = [...posts].sort((a, b) => {
      const aPinned = pinnedSet.has(a.id) || a.isPinnedByAdmin ? 1 : 0;
      const bPinned = pinnedSet.has(b.id) || b.isPinnedByAdmin ? 1 : 0;
      return bPinned - aPinned;
    });

    const nextCursor =
      posts.length === limit ? posts[posts.length - 1]?.id ?? null : null;

    return { total, items: sorted, mutedSet, nextCursor };
  }
}
