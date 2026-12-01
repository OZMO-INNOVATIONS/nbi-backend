import { Injectable } from '@nestjs/common';
import { Prisma, UserStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class UsersRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findProfileByUserId(userId: string) {
    return this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        profile: true,
        subscriptions: {
          include: {
            institution: {
              select: {
                id: true,
                name: true,
                crestUrl: true,
                location: true,
                city: true,
                badgeColor: true,
              },
            },
          },
          orderBy: { createdAt: 'asc' },
        },
      },
    });
  }

  async findByEmailExcludingUser(email: string, excludeUserId: string) {
    return this.prisma.user.findFirst({
      where: { email, id: { not: excludeUserId } },
    });
  }

  async findByPhoneExcludingUser(phone: string, excludeUserId: string) {
    return this.prisma.user.findFirst({
      where: { phone, id: { not: excludeUserId } },
    });
  }

  async updateProfile(
    userId: string,
    userData: Prisma.UserUpdateInput,
    profileData: Prisma.UserProfileUpdateInput,
  ) {
    return this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: userData,
      });

      if (Object.keys(profileData).length > 0) {
        await tx.userProfile.upsert({
          where: { userId },
          update: profileData,
          create: {
            userId,
            bio: (profileData.bio as string | undefined) ?? null,
            designation: (profileData.designation as string | undefined) ?? null,
            city: (profileData.city as string | undefined) ?? null,
            pincode: (profileData.pincode as string | undefined) ?? null,
          },
        });
      }

      return tx.user.findUnique({
        where: { id: userId },
        include: {
          profile: true,
          subscriptions: {
            include: {
              institution: {
                select: {
                  id: true,
                  name: true,
                  crestUrl: true,
                  location: true,
                  city: true,
                  badgeColor: true,
                },
              },
            },
          },
        },
      });
    });
  }

  async getSettings(userId: string) {
    return this.prisma.$transaction(async (tx) => {
      const settings = await tx.userSettings.upsert({
        where: { userId },
        update: {},
        create: { userId },
      });
      const notifPref = await tx.notificationPreference.upsert({
        where: { userId },
        update: {},
        create: { userId },
      });
      return { settings, notifPref };
    });
  }

  async updateSettings(
    userId: string,
    settingsData: Prisma.UserSettingsUpdateInput,
    notifPrefData?: Prisma.NotificationPreferenceUpdateInput,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const settings = await tx.userSettings.upsert({
        where: { userId },
        update: settingsData,
        create: {
          userId,
          pushNotifications:
            typeof settingsData.pushNotifications === 'boolean'
              ? settingsData.pushNotifications
              : true,
          smsWeatherAlerts:
            typeof settingsData.smsWeatherAlerts === 'boolean'
              ? settingsData.smsWeatherAlerts
              : true,
          dailyDigestEmail:
            typeof settingsData.dailyDigestEmail === 'boolean'
              ? settingsData.dailyDigestEmail
              : true,
          privacySettings: settingsData.privacySettings as Prisma.InputJsonValue | undefined,
          securitySettings: settingsData.securitySettings as Prisma.InputJsonValue | undefined,
        },
      });

      const notifPref = await tx.notificationPreference.upsert({
        where: { userId },
        update: notifPrefData ?? {},
        create: { userId },
      });

      return { settings, notifPref };
    });
  }

  async softDeleteUser(userId: string) {
    const now = new Date();
    return this.prisma.$transaction(async (tx) => {
      await tx.authSession.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: now },
      });
      await tx.userDevice.updateMany({
        where: { userId, isActive: true },
        data: { isActive: false },
      });
      return tx.user.update({
        where: { id: userId },
        data: {
          status: UserStatus.deleted,
          statusLabel: 'Deactivated',
          deletedAt: now,
        },
      });
    });
  }
}
