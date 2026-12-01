import { Injectable } from '@nestjs/common';
import { Prisma, UserRole } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class AuthRepository {
  constructor(private readonly prisma: PrismaService) {}

  async createOtpSession(data: {
    userId?: string | null;
    phone: string;
    countryCode: string;
    email?: string | null;
    fullName?: string | null;
    role?: UserRole | null;
    purpose: string;
    otpHash: string;
    maxAttempts: number;
    expiresAt: Date;
    resendAvailableAt: Date;
  }) {
    return this.prisma.otpVerification.create({
      data: {
        userId: data.userId ?? null,
        phone: data.phone,
        countryCode: data.countryCode,
        email: data.email ?? null,
        fullName: data.fullName ?? null,
        role: data.role ?? null,
        purpose: data.purpose,
        otpHash: data.otpHash,
        maxAttempts: data.maxAttempts,
        expiresAt: data.expiresAt,
        resendAvailableAt: data.resendAvailableAt,
      },
    });
  }

  async findOtpSession(params: {
    otpSessionId?: string;
    phone: string;
    purpose?: string;
  }) {
    if (params.otpSessionId) {
      return this.prisma.otpVerification.findUnique({
        where: { id: params.otpSessionId },
      });
    }
    return this.prisma.otpVerification.findFirst({
      where: {
        phone: params.phone,
        purpose: params.purpose || 'auth',
        verifiedAt: null,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findLatestOtpForPhone(phone: string, purpose = 'auth') {
    return this.prisma.otpVerification.findFirst({
      where: { phone, purpose },
      orderBy: { createdAt: 'desc' },
    });
  }

  async countRecentOtpsForPhone(phone: string, since: Date): Promise<number> {
    return this.prisma.otpVerification.count({
      where: {
        phone,
        createdAt: { gte: since },
      },
    });
  }

  async incrementOtpAttempts(id: string) {
    return this.prisma.otpVerification.update({
      where: { id },
      data: { attempts: { increment: 1 } },
    });
  }

  async updateOtpForResend(
    id: string,
    data: {
      otpHash: string;
      expiresAt: Date;
      resendAvailableAt: Date;
    },
  ) {
    return this.prisma.otpVerification.update({
      where: { id },
      data: {
        otpHash: data.otpHash,
        attempts: 0,
        expiresAt: data.expiresAt,
        resendAvailableAt: data.resendAvailableAt,
      },
    });
  }

  async findUserByPhoneOrEmail(phone: string, email?: string) {
    return this.prisma.user.findFirst({
      where: {
        OR: [{ phone }, ...(email ? [{ email }] : [])],
      },
    });
  }

  async createSession(data: {
    id?: string;
    userId: string;
    refreshTokenHash: string;
    expiresAt: Date;
    ipAddress?: string;
    userAgent?: string;
  }) {
    return this.prisma.authSession.create({
      data: {
        id: data.id,
        userId: data.userId,
        refreshTokenHash: data.refreshTokenHash,
        expiresAt: data.expiresAt,
        ipAddress: data.ipAddress ?? null,
        userAgent: data.userAgent ?? null,
      },
    });
  }

  async findSessionById(id: string) {
    return this.prisma.authSession.findUnique({
      where: { id },
      include: { user: true },
    });
  }

  async revokeSession(id: string, replacedBySessionId?: string) {
    return this.prisma.authSession.update({
      where: { id },
      data: {
        revokedAt: new Date(),
        ...(replacedBySessionId ? { replacedBySessionId } : {}),
      },
    });
  }

  async revokeAllUserSessions(userId: string) {
    return this.prisma.authSession.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async runInTransaction<T>(
    fn: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    return this.prisma.$transaction(fn);
  }
}
