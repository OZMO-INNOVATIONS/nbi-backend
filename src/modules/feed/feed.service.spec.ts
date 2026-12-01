import { ForbiddenException } from '@nestjs/common';
import { PostCategory, UserRole } from '@prisma/client';
import { FeedService } from './feed.service';

describe('FeedService', () => {
  let service: FeedService;
  const mockRepo = { findFeedPosts: jest.fn() };
  const mockPrisma = {
    institution: { findFirst: jest.fn() },
    post: { findFirst: jest.fn(), create: jest.fn(), update: jest.fn() },
    postLike: { findUnique: jest.fn(), create: jest.fn(), delete: jest.fn() },
    postBookmark: { findUnique: jest.fn(), create: jest.fn(), delete: jest.fn() },
    postPin: { findUnique: jest.fn(), create: jest.fn(), delete: jest.fn() },
    postReport: { create: jest.fn() },
    mutedInstitution: { findUnique: jest.fn(), create: jest.fn(), delete: jest.fn() },
    $transaction: jest.fn(),
  };
  const mockMediaService = { uploadFile: jest.fn() };
  const mockNotificationsService = { enqueuePostNotification: jest.fn() };
  const mockAuditService = { log: jest.fn() };

  beforeEach(() => {
    jest.clearAllMocks();
    service = new FeedService(
      mockRepo as never,
      mockPrisma as never,
      mockMediaService as never,
      mockNotificationsService as never,
      mockAuditService as never,
    );
  });

  it('toggles like atomically and returns updated likesCount', async () => {
    mockPrisma.post.findFirst.mockResolvedValue({ id: 'post-1', likesCount: 10 });
    mockPrisma.$transaction.mockImplementation(async (cb) => {
      const tx = {
        postLike: {
          findUnique: jest.fn().mockResolvedValue(null),
          create: jest.fn(),
        },
        post: {
          update: jest.fn().mockResolvedValue({ likesCount: 11 }),
        },
      };
      return cb(tx);
    });

    const res = await service.toggleLike('usr-1', { postId: 'post-1', isLiked: true });
    expect(res).toEqual({ postId: 'post-1', isLiked: true, likesCount: 11 });
  });

  it('prevents parents from pinning posts at admin scope', async () => {
    mockPrisma.post.findFirst.mockResolvedValue({
      id: 'post-1',
      institutionId: 'inst-1',
      authorId: 'admin-1',
      isPinnedByAdmin: false,
    });

    await expect(
      service.togglePin('parent-1', UserRole.parent, {
        postId: 'post-1',
        isPinned: true,
        scope: 'admin',
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('dispatches notification when a published post is created', async () => {
    mockPrisma.institution.findFirst.mockResolvedValue({
      id: 'inst-1',
      name: 'KV Pangode',
      classes: [{ name: '10' }],
      divisions: [{ name: 'A' }],
    });
    const now = new Date();
    mockPrisma.post.create.mockResolvedValue({
      id: 'post-1',
      institutionId: 'inst-1',
      category: PostCategory.announcements,
      badgeText: '📢 ANNOUNCEMENT',
      badgeType: 'announcement',
      title: 'Holiday Notice',
      content: 'School closed tomorrow',
      targetClass: '10',
      targetDivision: 'A',
      isUrgent: false,
      isPinnedByAdmin: false,
      status: 'published',
      likesCount: 0,
      publishedAt: now,
      createdAt: now,
      institution: { id: 'inst-1', name: 'KV Pangode', crestUrl: null },
      author: { id: 'admin-1', fullName: 'Principal', role: UserRole.institution },
      attachments: [],
      likes: [],
      bookmarks: [],
      pins: [],
    });

    const res = await service.createPost('admin-1', UserRole.institution, {
      institutionId: 'inst-1',
      category: PostCategory.announcements,
      title: 'Holiday Notice',
      content: 'School closed tomorrow',
      targetClass: '10',
      targetDivision: 'A',
    });

    expect(res.title).toBe('Holiday Notice');
    expect(mockNotificationsService.enqueuePostNotification).toHaveBeenCalledTimes(1);
  });
});
