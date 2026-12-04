import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  GoneException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { User, UserRole, UserStatus } from '@prisma/client';
import { createHash, createHmac, randomInt, randomUUID, timingSafeEqual } from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { AuthRepository } from './auth.repository';
import {
  JwtAccessPayload,
  JwtRefreshPayload,
  LogoutDto,
  RefreshTokenDto,
  ResendOtpDto,
  SendOtpDto,
  VerifyOtpDto,
} from './dto/auth.dto';
import {
  SMS_PROVIDER_TOKEN,
  SmsProvider,
} from './sms/sms-provider.interface';

@Injectable()
export class AuthService {
  constructor(
    private readonly authRepository: AuthRepository,
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly auditService: AuditService,
    @Inject(SMS_PROVIDER_TOKEN) private readonly smsProvider: SmsProvider,
  ) {}

  async sendOtp(
    dto: SendOtpDto,
    requestMeta: { ipAddress?: string; userAgent?: string },
  ) {
    const countryCode = dto.countryCode || '+91';
    const recentWindow = new Date(Date.now() - 10 * 60 * 1000);
    const recentCount = await this.authRepository.countRecentOtpsForPhone(
      dto.phone,
      recentWindow,
    );

    const maxRequestsPer10Min = 5;
    if (recentCount >= maxRequestsPer10Min) {
      throw new HttpException(
        {
          code: 'OTP_RATE_LIMIT',
          message: 'Too many OTP requests. Please wait before requesting again.',
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const latest = await this.authRepository.findLatestOtpForPhone(dto.phone, 'auth');
    if (latest && !latest.verifiedAt && latest.resendAvailableAt > new Date()) {
      const waitSeconds = Math.ceil(
        (latest.resendAvailableAt.getTime() - Date.now()) / 1000,
      );
      throw new HttpException(
        {
          code: 'RESEND_COOLDOWN_ACTIVE',
          message: `Please wait ${waitSeconds} seconds before requesting a new OTP.`,
          details: { retryAfterSeconds: waitSeconds },
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const existingUser = await this.prisma.user.findUnique({
      where: { phone: dto.phone },
    });

    const expirySeconds = this.configService.get<number>('otp.expirySeconds') || 300;
    const resendCooldown =
      this.configService.get<number>('otp.resendCooldownSeconds') || 30;
    const maxAttempts = this.configService.get<number>('otp.maxAttempts') || 5;

    const otp = this.generateOtpCode();
    const otpHash = this.hashOtp(dto.phone, otp);
    const now = Date.now();

    const session = await this.authRepository.createOtpSession({
      userId: existingUser?.id ?? null,
      phone: dto.phone,
      countryCode,
      email: dto.email,
      fullName: dto.fullName,
      role: dto.role as UserRole,
      purpose: 'auth',
      otpHash,
      maxAttempts,
      expiresAt: new Date(now + expirySeconds * 1000),
      resendAvailableAt: new Date(now + resendCooldown * 1000),
    });

    try {
      await this.smsProvider.sendOtp({
        phone: dto.phone,
        countryCode,
        otp,
        expiryMinutes: Math.max(1, Math.ceil(expirySeconds / 60)),
      });
    } catch (error) {
      await this.prisma.otpVerification
        .delete({ where: { id: session.id } })
        .catch(() => undefined);
      throw error;
    }

    await this.auditService.log({
      actorId: existingUser?.id ?? null,
      action: 'AUTH_OTP_SENT',
      resourceType: 'otp_verification',
      resourceId: session.id,
      ipAddress: requestMeta.ipAddress,
      userAgent: requestMeta.userAgent,
      metadata: { role: dto.role },
    });

    return {
      otpSessionId: session.id,
      phone: `${countryCode}${dto.phone}`,
      expiresInSeconds: expirySeconds,
      resendAfterSeconds: resendCooldown,
    };
  }

  async resendOtp(
    dto: ResendOtpDto,
    requestMeta: { ipAddress?: string; userAgent?: string },
  ) {
    const existing = await this.authRepository.findOtpSession({
      otpSessionId: dto.otpSessionId,
      phone: dto.phone,
      purpose: 'auth',
    });

    if (!existing || existing.phone !== dto.phone || existing.verifiedAt) {
      throw new NotFoundException({
        code: 'OTP_SESSION_NOT_FOUND',
        message: 'Active OTP session not found. Please request a new OTP.',
      });
    }

    if (existing.resendAvailableAt > new Date()) {
      const waitSeconds = Math.ceil(
        (existing.resendAvailableAt.getTime() - Date.now()) / 1000,
      );
      throw new HttpException(
        {
          code: 'RESEND_COOLDOWN_ACTIVE',
          message: `Please wait ${waitSeconds} seconds before resending OTP.`,
          details: { retryAfterSeconds: waitSeconds },
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const expirySeconds = this.configService.get<number>('otp.expirySeconds') || 300;
    const resendCooldown =
      this.configService.get<number>('otp.resendCooldownSeconds') || 30;
    const otp = this.generateOtpCode();
    const otpHash = this.hashOtp(dto.phone, otp);
    const now = Date.now();

    const updated = await this.authRepository.updateOtpForResend(existing.id, {
      otpHash,
      expiresAt: new Date(now + expirySeconds * 1000),
      resendAvailableAt: new Date(now + resendCooldown * 1000),
    });

    await this.smsProvider.sendOtp({
      phone: updated.phone,
      countryCode: updated.countryCode,
      otp,
      expiryMinutes: Math.max(1, Math.ceil(expirySeconds / 60)),
    });

    await this.auditService.log({
      actorId: updated.userId,
      action: 'AUTH_OTP_RESENT',
      resourceType: 'otp_verification',
      resourceId: updated.id,
      ipAddress: requestMeta.ipAddress,
      userAgent: requestMeta.userAgent,
    });

    return {
      otpSessionId: updated.id,
      phone: `${updated.countryCode}${updated.phone}`,
      expiresInSeconds: expirySeconds,
      resendAfterSeconds: resendCooldown,
    };
  }

  async verifyOtp(
    dto: VerifyOtpDto,
    requestMeta: { ipAddress?: string; userAgent?: string },
  ) {
    const otpCode = dto.otp ?? dto.otpDigits?.join('') ?? '';
    if (!/^\d{4}$/.test(otpCode)) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'A valid 4-digit OTP is required.',
      });
    }

    const otpSession = await this.authRepository.findOtpSession({
      otpSessionId: dto.otpSessionId,
      phone: dto.phone,
      purpose: 'auth',
    });

    if (!otpSession || otpSession.phone !== dto.phone || otpSession.verifiedAt) {
      throw new BadRequestException({
        code: 'INVALID_OTP',
        message: 'No active OTP session found for this phone number.',
      });
    }

    if (otpSession.expiresAt < new Date()) {
      throw new GoneException({
        code: 'OTP_EXPIRED',
        message: 'This OTP has expired. Please request a new one.',
      });
    }

    if (otpSession.attempts >= otpSession.maxAttempts) {
      throw new HttpException(
        {
          code: 'MAX_ATTEMPTS_EXCEEDED',
          message: 'Maximum OTP verification attempts exceeded. Please request a new OTP.',
        },
        423,
      );
    }

    const isValid = this.verifyOtpHash(dto.phone, otpCode, otpSession.otpHash);
    if (!isValid) {
      const incremented = await this.authRepository.incrementOtpAttempts(otpSession.id);
      if (incremented.attempts >= incremented.maxAttempts) {
        throw new HttpException(
          {
            code: 'MAX_ATTEMPTS_EXCEEDED',
            message: 'Maximum OTP verification attempts exceeded. Please request a new OTP.',
          },
          423,
        );
      }
      throw new BadRequestException({
        code: 'INVALID_OTP',
        message: 'The entered OTP is incorrect.',
        details: {
          remainingAttempts: Math.max(0, incremented.maxAttempts - incremented.attempts),
        },
      });
    }

    const resolvedRole = (dto.role ?? otpSession.role ?? UserRole.parent) as UserRole;
    if (resolvedRole === UserRole.super_admin) {
      throw new ForbiddenException({
        code: 'FORBIDDEN_ROLE',
        message: 'Cannot self-register as super_admin.',
      });
    }

    const resolvedEmail = (dto.email ?? otpSession.email ?? '').toLowerCase();
    const resolvedFullName = dto.fullName ?? otpSession.fullName ?? 'NBI User';

    const result = await this.authRepository.runInTransaction(async (tx) => {
      await tx.otpVerification.update({
        where: { id: otpSession.id },
        data: { verifiedAt: new Date() },
      });

      let user = await tx.user.findUnique({
        where: { phone: dto.phone },
      });

      let isNewUser = false;

      if (!user) {
        if (!resolvedEmail) {
          throw new BadRequestException({
            code: 'VALIDATION_ERROR',
            message: 'Email is required to complete registration.',
          });
        }

        const emailOwner = await tx.user.findUnique({
          where: { email: resolvedEmail },
        });
        if (emailOwner) {
          throw new ConflictException({
            code: 'EMAIL_ALREADY_IN_USE',
            message: 'An account with this email already exists with another phone number.',
          });
        }

        isNewUser = true;
        user = await tx.user.create({
          data: {
            fullName: resolvedFullName,
            email: resolvedEmail,
            phone: dto.phone,
            countryCode: otpSession.countryCode,
            role: resolvedRole,
            isVerified: true,
            status: UserStatus.active,
            statusLabel: 'Active Member',
            termsAcceptedAt: new Date(),
            profile: { create: {} },
            settings: { create: {} },
            notificationPreference: { create: {} },
          },
        });
      } else {
        if (user.deletedAt !== null || user.status !== UserStatus.active) {
          throw new ForbiddenException({
            code: 'ACCOUNT_INACTIVE',
            message: 'This account has been deactivated or suspended.',
          });
        }

        user = await tx.user.update({
          where: { id: user.id },
          data: {
            isVerified: true,
            ...(resolvedFullName && resolvedFullName !== 'NBI User'
              ? { fullName: resolvedFullName }
              : {}),
          },
        });

        await tx.userProfile.upsert({
          where: { userId: user.id },
          update: {},
          create: { userId: user.id },
        });
        await tx.userSettings.upsert({
          where: { userId: user.id },
          update: {},
          create: { userId: user.id },
        });
        await tx.notificationPreference.upsert({
          where: { userId: user.id },
          update: {},
          create: { userId: user.id },
        });
      }

      const sessionId = randomUUID();
      const { accessToken, refreshToken, expiresIn, refreshExpiresAt } =
        this.issueTokens(user, sessionId);

      await tx.authSession.create({
        data: {
          id: sessionId,
          userId: user.id,
          refreshTokenHash: this.hashToken(refreshToken),
          expiresAt: refreshExpiresAt,
          ipAddress: requestMeta.ipAddress ?? null,
          userAgent: requestMeta.userAgent ?? null,
        },
      });

      return { user, isNewUser, accessToken, refreshToken, expiresIn };
    });

    const nextStep = await this.resolveNextStep(result.user);

    await this.auditService.log({
      actorId: result.user.id,
      action: result.isNewUser ? 'AUTH_REGISTER' : 'AUTH_LOGIN',
      resourceType: 'user',
      resourceId: result.user.id,
      ipAddress: requestMeta.ipAddress,
      userAgent: requestMeta.userAgent,
      metadata: { role: result.user.role, nextStep },
    });

    return {
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
      expiresIn: result.expiresIn,
      isNewUser: result.isNewUser,
      nextStep,
      user: {
        id: result.user.id,
        fullName: result.user.fullName,
        email: result.user.email,
        phone: result.user.phone,
        role: result.user.role,
        isVerified: result.user.isVerified,
        status: result.user.statusLabel,
      },
    };
  }

  async refreshTokens(
    dto: RefreshTokenDto,
    requestMeta: { ipAddress?: string; userAgent?: string },
  ) {
    let payload: JwtRefreshPayload;
    try {
      payload = this.jwtService.verify<JwtRefreshPayload>(dto.refreshToken, {
        secret: this.configService.get<string>('jwt.refreshSecret'),
      });
    } catch {
      throw new UnauthorizedException({
        code: 'INVALID_REFRESH_TOKEN',
        message: 'Refresh token is invalid or expired.',
      });
    }

    if (payload.type !== 'refresh' || !payload.sessionId || !payload.sub) {
      throw new UnauthorizedException({
        code: 'INVALID_REFRESH_TOKEN',
        message: 'Malformed refresh token.',
      });
    }

    const session = await this.authRepository.findSessionById(payload.sessionId);
    if (!session || session.userId !== payload.sub) {
      throw new UnauthorizedException({
        code: 'SESSION_NOT_FOUND',
        message: 'Refresh session does not exist.',
      });
    }

    // Reuse detection: if session was already revoked, revoke all active sessions
    if (session.revokedAt !== null) {
      await this.authRepository.revokeAllUserSessions(session.userId);
      await this.auditService.log({
        actorId: session.userId,
        action: 'AUTH_REFRESH_REUSE_DETECTED',
        resourceType: 'auth_session',
        resourceId: session.id,
        ipAddress: requestMeta.ipAddress,
        userAgent: requestMeta.userAgent,
      });
      throw new UnauthorizedException({
        code: 'REFRESH_TOKEN_REUSED',
        message: 'Refresh token reuse detected. All active sessions have been revoked.',
      });
    }

    if (session.expiresAt < new Date()) {
      throw new UnauthorizedException({
        code: 'REFRESH_TOKEN_EXPIRED',
        message: 'Refresh token has expired. Please sign in again.',
      });
    }

    const incomingHash = this.hashToken(dto.refreshToken);
    if (!this.safeCompareHex(incomingHash, session.refreshTokenHash)) {
      throw new UnauthorizedException({
        code: 'INVALID_REFRESH_TOKEN',
        message: 'Refresh token mismatch.',
      });
    }

    if (session.user.deletedAt !== null || session.user.status !== UserStatus.active) {
      throw new ForbiddenException({
        code: 'ACCOUNT_INACTIVE',
        message: 'Account is inactive or suspended.',
      });
    }

    const newSessionId = randomUUID();
    const { accessToken, refreshToken, expiresIn, refreshExpiresAt } =
      this.issueTokens(session.user, newSessionId);

    await this.authRepository.runInTransaction(async (tx) => {
      await tx.authSession.update({
        where: { id: session.id },
        data: {
          revokedAt: new Date(),
          replacedBySessionId: newSessionId,
        },
      });

      await tx.authSession.create({
        data: {
          id: newSessionId,
          userId: session.user.id,
          refreshTokenHash: this.hashToken(refreshToken),
          expiresAt: refreshExpiresAt,
          ipAddress: requestMeta.ipAddress ?? null,
          userAgent: requestMeta.userAgent ?? null,
        },
      });
    });

    return {
      accessToken,
      refreshToken,
      expiresIn,
    };
  }

  async logout(
    userId: string,
    sessionId: string,
    dto: LogoutDto,
    requestMeta: { ipAddress?: string; userAgent?: string },
  ) {
    if (dto.allDevices) {
      await this.authRepository.revokeAllUserSessions(userId);
    } else {
      await this.authRepository.revokeSession(sessionId);
    }

    await this.auditService.log({
      actorId: userId,
      action: 'AUTH_LOGOUT',
      resourceType: 'auth_session',
      resourceId: sessionId,
      ipAddress: requestMeta.ipAddress,
      userAgent: requestMeta.userAgent,
      metadata: { allDevices: Boolean(dto.allDevices) },
    });

    return { loggedOut: true };
  }

  async getSession(userId: string, sessionId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });
    if (!user || user.deletedAt !== null) {
      throw new UnauthorizedException({
        code: 'USER_NOT_FOUND',
        message: 'Authenticated user not found.',
      });
    }

    const nextStep = await this.resolveNextStep(user);
    return {
      sessionId,
      nextStep,
      user: {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        phone: user.phone,
        role: user.role,
        profileSubRole: user.profileSubRole,
        avatarUrl: user.avatarUrl,
        isVerified: user.isVerified,
        status: user.statusLabel,
      },
    };
  }

  async resolveNextStep(user: User): Promise<string> {
    if (user.role === UserRole.institution) {
      const workspace = await this.prisma.workspace.findFirst({
        where: {
          OR: [
            { ownerUserId: user.id },
            { members: { some: { userId: user.id, isActive: true } } },
          ],
        },
        select: { id: true },
      });
      return workspace ? 'school_feed' : 'create_workspace';
    }

    if (
      user.role === UserRole.teacher ||
      user.role === UserRole.parent ||
      user.role === UserRole.student
    ) {
      const subCount = await this.prisma.userInstitutionSubscription.count({
        where: { userId: user.id },
      });
      return subCount > 0 ? 'school_feed' : 'select_institution';
    }

    return 'school_feed';
  }

  private generateOtpCode(): string {
    const enableDevOtp = this.configService.get<boolean>('otp.enableDevOtp');
    const fixedCode = this.configService.get<string>('otp.devOtpFixedCode');

    if (enableDevOtp && fixedCode && /^\d{4}$/.test(fixedCode)) {
      return fixedCode;
    }

    return String(randomInt(1000, 10000));
  }

  private hashOtp(phone: string, otp: string): string {
    const secret =
      this.configService.get<string>('jwt.secret') ||
      'dev-only-jwt-secret-change-in-production';
    return createHmac('sha256', secret).update(`${phone}:${otp}`).digest('hex');
  }

  private verifyOtpHash(phone: string, otp: string, storedHash: string): boolean {
    const candidate = this.hashOtp(phone, otp);
    return this.safeCompareHex(candidate, storedHash);
  }

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private safeCompareHex(a: string, b: string): boolean {
    if (a.length !== b.length) return false;
    return timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
  }

  private issueTokens(user: User, sessionId: string) {
    const accessSecret = this.configService.get<string>('jwt.secret')!;
    const accessExpiresIn = this.configService.get<string>('jwt.accessExpiresIn') || '1h';
    const refreshSecret = this.configService.get<string>('jwt.refreshSecret')!;
    const refreshExpiresIn =
      this.configService.get<string>('jwt.refreshExpiresIn') || '30d';

    const accessPayload: JwtAccessPayload = {
      sub: user.id,
      email: user.email,
      phone: user.phone,
      role: user.role,
      sessionId,
      type: 'access',
    };

    const refreshPayload: JwtRefreshPayload = {
      sub: user.id,
      sessionId,
      type: 'refresh',
    };

    const accessToken = this.jwtService.sign(accessPayload, {
      secret: accessSecret,
      expiresIn: accessExpiresIn,
    });

    const refreshToken = this.jwtService.sign(refreshPayload, {
      secret: refreshSecret,
      expiresIn: refreshExpiresIn,
    });

    const expiresInSeconds = this.parseDurationToSeconds(accessExpiresIn, 3600);
    const refreshSeconds = this.parseDurationToSeconds(
      refreshExpiresIn,
      30 * 24 * 3600,
    );

    return {
      accessToken,
      refreshToken,
      expiresIn: expiresInSeconds,
      refreshExpiresAt: new Date(Date.now() + refreshSeconds * 1000),
    };
  }

  private parseDurationToSeconds(duration: string, fallback: number): number {
    const match = /^(\d+)([smhd])$/.exec(duration.trim());
    if (!match) return fallback;
    const value = parseInt(match[1], 10);
    switch (match[2]) {
      case 's':
        return value;
      case 'm':
        return value * 60;
      case 'h':
        return value * 3600;
      case 'd':
        return value * 86400;
      default:
        return fallback;
    }
  }
}
