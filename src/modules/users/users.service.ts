import {
  BadRequestException,
  ConflictException,
  GoneException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import { createHmac, randomInt, timingSafeEqual } from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import {
  SMS_PROVIDER_TOKEN,
  SmsProvider,
} from '../auth/sms/sms-provider.interface';
import {
  RequestPhoneChangeDto,
  UpdateProfileDto,
  UpdateSettingsDto,
  VerifyPhoneChangeDto,
} from './dto/users.dto';
import { UsersRepository } from './users.repository';

@Injectable()
export class UsersService {
  constructor(
    private readonly usersRepository: UsersRepository,
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly auditService: AuditService,
    @Inject(SMS_PROVIDER_TOKEN) private readonly smsProvider: SmsProvider,
  ) {}

  async getProfile(userId: string) {
    const user = await this.usersRepository.findProfileByUserId(userId);
    if (!user || user.deletedAt !== null) {
      throw new NotFoundException({
        code: 'USER_NOT_FOUND',
        message: 'User profile not found.',
      });
    }

    return this.formatProfile(user);
  }

  async updateProfile(userId: string, dto: UpdateProfileDto) {
    const existing = await this.usersRepository.findProfileByUserId(userId);
    if (!existing || existing.deletedAt !== null) {
      throw new NotFoundException({
        code: 'USER_NOT_FOUND',
        message: 'User profile not found.',
      });
    }

    if (dto.email && dto.email !== existing.email) {
      const emailTaken = await this.usersRepository.findByEmailExcludingUser(
        dto.email,
        userId,
      );
      if (emailTaken) {
        throw new ConflictException({
          code: 'EMAIL_ALREADY_IN_USE',
          message: 'This email address is already registered to another account.',
        });
      }
    }

    if (dto.phone && dto.phone !== existing.phone) {
      throw new BadRequestException({
        code: 'PHONE_VERIFICATION_REQUIRED',
        message:
          'Changing your phone number requires OTP verification via /user/phone/request-change and /user/phone/verify-change.',
      });
    }

    const userData: Prisma.UserUpdateInput = {
      ...(dto.fullName !== undefined ? { fullName: dto.fullName } : {}),
      ...(dto.email !== undefined ? { email: dto.email } : {}),
      ...(dto.profileSubRole !== undefined
        ? { profileSubRole: dto.profileSubRole }
        : {}),
      ...(dto.avatarUrl !== undefined ? { avatarUrl: dto.avatarUrl } : {}),
    };

    const profileData: Prisma.UserProfileUpdateInput = {
      ...(dto.bio !== undefined ? { bio: dto.bio } : {}),
      ...(dto.designation !== undefined ? { designation: dto.designation } : {}),
      ...(dto.city !== undefined ? { city: dto.city } : {}),
      ...(dto.pincode !== undefined ? { pincode: dto.pincode } : {}),
    };

    const updated = await this.usersRepository.updateProfile(
      userId,
      userData,
      profileData,
    );

    await this.auditService.log({
      actorId: userId,
      action: 'USER_PROFILE_UPDATED',
      resourceType: 'user',
      resourceId: userId,
    });

    return this.formatProfile(updated!);
  }

  async requestPhoneChange(userId: string, dto: RequestPhoneChangeDto) {
    const phoneTaken = await this.usersRepository.findByPhoneExcludingUser(
      dto.newPhone,
      userId,
    );
    if (phoneTaken) {
      throw new ConflictException({
        code: 'PHONE_ALREADY_IN_USE',
        message: 'This mobile number is already registered.',
      });
    }

    const expirySeconds = this.configService.get<number>('otp.expirySeconds') || 300;
    const resendCooldown =
      this.configService.get<number>('otp.resendCooldownSeconds') || 30;
    const enableDevOtp = this.configService.get<boolean>('otp.enableDevOtp');
    const fixedCode = this.configService.get<string>('otp.devOtpFixedCode');
    const nodeEnv = this.configService.get<string>('nodeEnv');

    const otp =
      nodeEnv !== 'production' && enableDevOtp && fixedCode && /^\d{4}$/.test(fixedCode)
        ? fixedCode
        : String(randomInt(1000, 10000));

    const secret =
      this.configService.get<string>('jwt.secret') ||
      'dev-only-jwt-secret-change-in-production';
    const otpHash = createHmac('sha256', secret)
      .update(`${dto.newPhone}:${otp}`)
      .digest('hex');

    const now = Date.now();
    const record = await this.prisma.otpVerification.create({
      data: {
        userId,
        phone: dto.newPhone,
        countryCode: '+91',
        purpose: 'phone_change',
        otpHash,
        expiresAt: new Date(now + expirySeconds * 1000),
        resendAvailableAt: new Date(now + resendCooldown * 1000),
      },
    });

    await this.smsProvider.sendOtp({
      phone: dto.newPhone,
      countryCode: '+91',
      otp,
      expiryMinutes: Math.max(1, Math.ceil(expirySeconds / 60)),
    });

    return {
      otpSessionId: record.id,
      phone: `+91${dto.newPhone}`,
      expiresInSeconds: expirySeconds,
    };
  }

  async verifyPhoneChange(userId: string, dto: VerifyPhoneChangeDto) {
    const session = await this.prisma.otpVerification.findFirst({
      where: {
        userId,
        phone: dto.newPhone,
        purpose: 'phone_change',
        verifiedAt: null,
      },
      orderBy: { createdAt: 'desc' },
    });

    if (!session) {
      throw new NotFoundException({
        code: 'OTP_SESSION_NOT_FOUND',
        message: 'No pending phone change verification found.',
      });
    }

    if (session.expiresAt < new Date()) {
      throw new GoneException({
        code: 'OTP_EXPIRED',
        message: 'OTP has expired. Please request a new one.',
      });
    }

    const secret =
      this.configService.get<string>('jwt.secret') ||
      'dev-only-jwt-secret-change-in-production';
    const candidate = createHmac('sha256', secret)
      .update(`${dto.newPhone}:${dto.otp}`)
      .digest('hex');

    if (
      candidate.length !== session.otpHash.length ||
      !timingSafeEqual(Buffer.from(candidate, 'hex'), Buffer.from(session.otpHash, 'hex'))
    ) {
      await this.prisma.otpVerification.update({
        where: { id: session.id },
        data: { attempts: { increment: 1 } },
      });
      throw new BadRequestException({
        code: 'INVALID_OTP',
        message: 'Invalid OTP code.',
      });
    }

    const updatedUser = await this.prisma.$transaction(async (tx) => {
      await tx.otpVerification.update({
        where: { id: session.id },
        data: { verifiedAt: new Date() },
      });
      return tx.user.update({
        where: { id: userId },
        data: { phone: dto.newPhone },
      });
    });

    await this.auditService.log({
      actorId: userId,
      action: 'USER_PHONE_CHANGED',
      resourceType: 'user',
      resourceId: userId,
    });

    return { phone: updatedUser.phone, verified: true };
  }

  async getSubscriptions(userId: string) {
    const subs = await this.prisma.userInstitutionSubscription.findMany({
      where: { userId },
      include: {
        institution: {
          select: {
            id: true,
            name: true,
            location: true,
            city: true,
            crestUrl: true,
            badgeColor: true,
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    const muted = await this.prisma.mutedInstitution.findMany({
      where: { userId },
      select: { institutionId: true },
    });
    const mutedSet = new Set(muted.map((m) => m.institutionId));

    return subs.map((s) => ({
      institutionId: s.institutionId,
      name: s.institution.name,
      location: s.institution.location,
      city: s.institution.city,
      crestUrl: s.institution.crestUrl,
      badgeColor: s.institution.badgeColor,
      selectedClass: s.selectedClass,
      selectedDivision: s.selectedDivision,
      isMuted: mutedSet.has(s.institutionId),
    }));
  }

  async getSettings(userId: string) {
    const { settings, notifPref } = await this.usersRepository.getSettings(userId);
    return {
      pushNotifications: settings.pushNotifications,
      smsWeatherAlerts: settings.smsWeatherAlerts,
      dailyDigestEmail: settings.dailyDigestEmail,
      privacySettings: settings.privacySettings ?? {},
      securitySettings: settings.securitySettings ?? {},
      categoryPreferences: {
        announcements: notifPref.announcements,
        homework: notifPref.homework,
        events: notifPref.events,
        fees: notifPref.fees,
        quietHoursStart: notifPref.quietHoursStart,
        quietHoursEnd: notifPref.quietHoursEnd,
      },
    };
  }

  async updateSettings(userId: string, dto: UpdateSettingsDto) {
    const settingsUpdate: Prisma.UserSettingsUpdateInput = {
      ...(dto.pushNotifications !== undefined
        ? { pushNotifications: dto.pushNotifications }
        : {}),
      ...(dto.smsWeatherAlerts !== undefined
        ? { smsWeatherAlerts: dto.smsWeatherAlerts }
        : {}),
      ...(dto.dailyDigestEmail !== undefined
        ? { dailyDigestEmail: dto.dailyDigestEmail }
        : {}),
      ...(dto.privacySettings !== undefined
        ? { privacySettings: dto.privacySettings as Prisma.InputJsonValue }
        : {}),
      ...(dto.securitySettings !== undefined
        ? { securitySettings: dto.securitySettings as Prisma.InputJsonValue }
        : {}),
    };

    const prefUpdate: Prisma.NotificationPreferenceUpdateInput | undefined =
      dto.categoryPreferences
        ? {
            ...(dto.categoryPreferences.announcements !== undefined
              ? { announcements: dto.categoryPreferences.announcements }
              : {}),
            ...(dto.categoryPreferences.homework !== undefined
              ? { homework: dto.categoryPreferences.homework }
              : {}),
            ...(dto.categoryPreferences.events !== undefined
              ? { events: dto.categoryPreferences.events }
              : {}),
            ...(dto.categoryPreferences.fees !== undefined
              ? { fees: dto.categoryPreferences.fees }
              : {}),
            ...(dto.categoryPreferences.quietHoursStart !== undefined
              ? { quietHoursStart: dto.categoryPreferences.quietHoursStart }
              : {}),
            ...(dto.categoryPreferences.quietHoursEnd !== undefined
              ? { quietHoursEnd: dto.categoryPreferences.quietHoursEnd }
              : {}),
          }
        : undefined;

    const { settings, notifPref } = await this.usersRepository.updateSettings(
      userId,
      settingsUpdate,
      prefUpdate,
    );

    await this.auditService.log({
      actorId: userId,
      action: 'USER_SETTINGS_UPDATED',
      resourceType: 'user_settings',
      resourceId: userId,
    });

    return {
      pushNotifications: settings.pushNotifications,
      smsWeatherAlerts: settings.smsWeatherAlerts,
      dailyDigestEmail: settings.dailyDigestEmail,
      privacySettings: settings.privacySettings ?? {},
      securitySettings: settings.securitySettings ?? {},
      categoryPreferences: {
        announcements: notifPref.announcements,
        homework: notifPref.homework,
        events: notifPref.events,
        fees: notifPref.fees,
        quietHoursStart: notifPref.quietHoursStart,
        quietHoursEnd: notifPref.quietHoursEnd,
      },
    };
  }

  async deleteAccount(userId: string) {
    await this.usersRepository.softDeleteUser(userId);
    await this.auditService.log({
      actorId: userId,
      action: 'USER_ACCOUNT_DEACTIVATED',
      resourceType: 'user',
      resourceId: userId,
    });
    return { deactivated: true };
  }

  private formatProfile(
    user: NonNullable<Awaited<ReturnType<UsersRepository['findProfileByUserId']>>>,
  ) {
    return {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      phone: user.phone,
      role: user.role,
      profileSubRole: user.profileSubRole,
      avatarUrl: user.avatarUrl,
      isVerified: user.isVerified,
      status: user.statusLabel,
      bio: user.profile?.bio ?? null,
      designation: user.profile?.designation ?? null,
      city: user.profile?.city ?? null,
      pincode: user.profile?.pincode ?? null,
      followedSchools: user.subscriptions.map((sub) => ({
        institutionId: sub.institutionId,
        name: sub.institution.name,
        crestUrl: sub.institution.crestUrl,
        badgeColor: sub.institution.badgeColor,
        location: sub.institution.location,
        city: sub.institution.city,
        selectedClass: sub.selectedClass,
        selectedDivision: sub.selectedDivision,
      })),
    };
  }
}
