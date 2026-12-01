import {
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  NotificationDeliveryStatus,
  NotificationType,
  PostCategory,
  Prisma,
} from '@prisma/client';
import { Queue, Worker } from 'bullmq';
import * as admin from 'firebase-admin';
import * as fs from 'fs';
import { PaginatedPayload } from '../../common/interfaces/api-response.interface';
import { PrismaService } from '../../prisma/prisma.service';
import { RegisterDeviceDto } from './dto/notifications.dto';

export interface PostNotificationJob {
  postId: string;
  institutionId: string;
  institutionName: string;
  authorId: string;
  category: PostCategory;
  title: string;
  content: string;
  targetClass: string | null;
  targetDivision: string | null;
}

@Injectable()
export class NotificationsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(NotificationsService.name);
  private fcmEnabled = false;
  private queue: Queue<PostNotificationJob> | null = null;
  private worker: Worker<PostNotificationJob> | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {}

  onModuleInit(): void {
    this.initFirebase();
    this.initQueue();
  }

  async onModuleDestroy(): Promise<void> {
    if (this.worker) await this.worker.close().catch(() => undefined);
    if (this.queue) await this.queue.close().catch(() => undefined);
  }

  private initFirebase(): void {
    const raw = this.configService.get<string>('firebaseServiceAccount');
    if (!raw) {
      this.logger.log(
        'FIREBASE_SERVICE_ACCOUNT not set; FCM push delivery disabled (DB notifications remain active).',
      );
      return;
    }

    try {
      let credentialJson: admin.ServiceAccount;
      if (raw.trim().startsWith('{')) {
        credentialJson = JSON.parse(raw) as admin.ServiceAccount;
      } else if (fs.existsSync(raw)) {
        credentialJson = JSON.parse(
          fs.readFileSync(raw, 'utf8'),
        ) as admin.ServiceAccount;
      } else {
        this.logger.warn('FIREBASE_SERVICE_ACCOUNT path/JSON could not be resolved.');
        return;
      }

      if (admin.apps.length === 0) {
        admin.initializeApp({
          credential: admin.credential.cert(credentialJson),
        });
      }
      this.fcmEnabled = true;
      this.logger.log('Firebase Cloud Messaging initialized');
    } catch (error) {
      this.logger.warn(
        `Failed to initialize Firebase Admin SDK: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }

  private initQueue(): void {
    const redisUrl = this.configService.get<string>('redisUrl');
    if (!redisUrl) {
      return;
    }
    try {
      const parsed = new URL(redisUrl);
      const connection = {
        host: parsed.hostname,
        port: parseInt(parsed.port || '6379', 10),
        password: parsed.password || undefined,
      };

      this.queue = new Queue<PostNotificationJob>('nbi-notifications', {
        connection,
      });

      this.worker = new Worker<PostNotificationJob>(
        'nbi-notifications',
        async (job) => {
          await this.processPostNotificationJob(job.data);
        },
        { connection },
      );

      this.worker.on('failed', (job, err) => {
        this.logger.error(
          `Notification job ${job?.id} failed: ${err.message}`,
        );
      });

      this.logger.log('BullMQ notification queue initialized');
    } catch (error) {
      this.logger.warn(
        `BullMQ initialization skipped (in-process async fallback active): ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      this.queue = null;
      this.worker = null;
    }
  }

  async enqueuePostNotification(job: PostNotificationJob): Promise<void> {
    if (this.queue) {
      await this.queue.add('post-published', job, {
        attempts: 3,
        backoff: { type: 'exponential', delay: 2000 },
        removeOnComplete: true,
      });
      return;
    }

    // In-process non-blocking dispatch when Redis is not configured
    setImmediate(() => {
      this.processPostNotificationJob(job).catch((err) => {
        this.logger.error(
          `Async notification dispatch failed for post ${job.postId}: ${
            err instanceof Error ? err.message : String(err)
          }`,
        );
      });
    });
  }

  async processPostNotificationJob(job: PostNotificationJob): Promise<number> {
    const subscriptions = await this.prisma.userInstitutionSubscription.findMany({
      where: {
        institutionId: job.institutionId,
        userId: { not: job.authorId },
        user: { deletedAt: null, status: 'active' },
        ...(job.targetClass
          ? {
              OR: [
                { selectedClass: null },
                { selectedClass: job.targetClass },
              ],
            }
          : {}),
        ...(job.targetDivision
          ? {
              OR: [
                { selectedDivision: null },
                { selectedDivision: job.targetDivision },
              ],
            }
          : {}),
      },
      include: {
        user: {
          include: {
            settings: true,
            notificationPreference: true,
            devices: { where: { isActive: true } },
          },
        },
      },
    });

    if (subscriptions.length === 0) return 0;

    const mutedRows = await this.prisma.mutedInstitution.findMany({
      where: {
        institutionId: job.institutionId,
        userId: { in: subscriptions.map((s) => s.userId) },
      },
      select: { userId: true },
    });
    const mutedSet = new Set(mutedRows.map((m) => m.userId));

    const notifType = this.mapCategoryToType(job.category);
    const eligibleSubs = subscriptions.filter((sub) => {
      if (mutedSet.has(sub.userId)) return false;
      const pref = sub.user.notificationPreference;
      if (pref) {
        if (job.category === PostCategory.announcements && !pref.announcements) return false;
        if (job.category === PostCategory.homework && !pref.homework) return false;
        if (job.category === PostCategory.events && !pref.events) return false;
        if (job.category === PostCategory.fees && !pref.fees) return false;
      }
      return true;
    });

    if (eligibleSubs.length === 0) return 0;

    const bodySnippet =
      job.content.length > 140 ? `${job.content.slice(0, 137)}...` : job.content;

    const notificationRows: Prisma.NotificationCreateManyInput[] = [];
    const tokensToSend: Array<{ userId: string; token: string }> = [];

    for (const sub of eligibleSubs) {
      const pushAllowed = sub.user.settings?.pushNotifications ?? true;
      const activeTokens = pushAllowed
        ? sub.user.devices.map((d) => d.fcmToken)
        : [];

      const deliveryStatus =
        this.fcmEnabled && activeTokens.length > 0
          ? NotificationDeliveryStatus.pending
          : NotificationDeliveryStatus.skipped;

      notificationRows.push({
        userId: sub.userId,
        institutionId: job.institutionId,
        postId: job.postId,
        type: notifType,
        title: `${job.institutionName}: ${job.title}`,
        body: bodySnippet,
        data: {
          postId: job.postId,
          institutionId: job.institutionId,
          category: job.category,
        },
        deliveryStatus,
      });

      for (const token of activeTokens) {
        tokensToSend.push({ userId: sub.userId, token });
      }
    }

    await this.prisma.notification.createMany({ data: notificationRows });

    if (this.fcmEnabled && tokensToSend.length > 0) {
      await this.sendFcmBatch(
        tokensToSend.map((t) => t.token),
        `${job.institutionName}: ${job.title}`,
        bodySnippet,
        {
          postId: job.postId,
          institutionId: job.institutionId,
          category: job.category,
        },
        job.postId,
      );
    }

    return notificationRows.length;
  }

  private async sendFcmBatch(
    tokens: string[],
    title: string,
    body: string,
    data: Record<string, string>,
    postId: string,
  ): Promise<void> {
    const uniqueTokens = [...new Set(tokens)];
    for (let i = 0; i < uniqueTokens.length; i += 500) {
      const chunk = uniqueTokens.slice(i, i + 500);
      try {
        const res = await admin.messaging().sendEachForMulticast({
          tokens: chunk,
          notification: { title, body },
          data,
        });

        const invalidTokens: string[] = [];
        res.responses.forEach((resp, idx) => {
          if (
            !resp.success &&
            (resp.error?.code === 'messaging/registration-token-not-registered' ||
              resp.error?.code === 'messaging/invalid-registration-token')
          ) {
            invalidTokens.push(chunk[idx]);
          }
        });

        if (invalidTokens.length > 0) {
          await this.prisma.userDevice.updateMany({
            where: { fcmToken: { in: invalidTokens } },
            data: { isActive: false },
          });
        }

        await this.prisma.notification.updateMany({
          where: {
            postId,
            deliveryStatus: NotificationDeliveryStatus.pending,
          },
          data: {
            deliveryStatus:
              res.failureCount === 0
                ? NotificationDeliveryStatus.sent
                : res.successCount > 0
                  ? NotificationDeliveryStatus.partial
                  : NotificationDeliveryStatus.failed,
            sentAt: new Date(),
          },
        });
      } catch (error) {
        this.logger.error(
          `FCM batch send failed: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }
  }

  async listForUser(
    userId: string,
    page: number,
    limit: number,
    unreadOnly?: boolean,
  ): Promise<PaginatedPayload<unknown>> {
    const where: Prisma.NotificationWhereInput = {
      userId,
      ...(unreadOnly ? { isRead: false } : {}),
    };

    const [total, unreadCount, items] = await this.prisma.$transaction([
      this.prisma.notification.count({ where }),
      this.prisma.notification.count({ where: { userId, isRead: false } }),
      this.prisma.notification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    return {
      items: items.map((n) => ({
        ...n,
        unreadCount,
      })),
      pagination: {
        page,
        limit,
        total,
        hasNext: page * limit < total,
      },
    };
  }

  async registerDevice(userId: string, dto: RegisterDeviceDto) {
    return this.prisma.userDevice.upsert({
      where: { fcmToken: dto.fcmToken },
      update: {
        userId,
        platform: dto.platform || 'web',
        deviceName: dto.deviceName ?? null,
        isActive: true,
        lastSeenAt: new Date(),
      },
      create: {
        userId,
        fcmToken: dto.fcmToken,
        platform: dto.platform || 'web',
        deviceName: dto.deviceName ?? null,
      },
    });
  }

  async unregisterDevice(userId: string, fcmToken: string) {
    await this.prisma.userDevice.updateMany({
      where: { userId, fcmToken },
      data: { isActive: false },
    });
    return { unregistered: true };
  }

  async markRead(userId: string, notificationId: string) {
    const existing = await this.prisma.notification.findFirst({
      where: { id: notificationId, userId },
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'NOTIFICATION_NOT_FOUND',
        message: 'Notification not found.',
      });
    }

    return this.prisma.notification.update({
      where: { id: notificationId },
      data: { isRead: true, readAt: existing.readAt ?? new Date() },
    });
  }

  async markAllRead(userId: string) {
    const result = await this.prisma.notification.updateMany({
      where: { userId, isRead: false },
      data: { isRead: true, readAt: new Date() },
    });
    return { updatedCount: result.count };
  }

  private mapCategoryToType(category: PostCategory): NotificationType {
    switch (category) {
      case PostCategory.homework:
        return NotificationType.homework;
      case PostCategory.events:
        return NotificationType.event;
      case PostCategory.fees:
        return NotificationType.fee;
      default:
        return NotificationType.announcement;
    }
  }
}
