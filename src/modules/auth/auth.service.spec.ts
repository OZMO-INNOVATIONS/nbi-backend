import { BadRequestException, GoneException, HttpException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { UserRole, UserStatus } from '@prisma/client';
import { createHash, createHmac } from 'crypto';
import { AuthService } from './auth.service';
import { SignupUserRole } from './dto/auth.dto';

describe('AuthService', () => {
  let service: AuthService;
  const mockAuthRepo = {
    countRecentOtpsForPhone: jest.fn(),
    findLatestOtpForPhone: jest.fn(),
    createOtpSession: jest.fn(),
    findOtpSession: jest.fn(),
    incrementOtpAttempts: jest.fn(),
    updateOtpForResend: jest.fn(),
    findSessionById: jest.fn(),
    revokeAllUserSessions: jest.fn(),
    revokeSession: jest.fn(),
    runInTransaction: jest.fn(),
  };
  const mockPrisma = {
    user: { findUnique: jest.fn() },
    workspace: { findFirst: jest.fn() },
    userInstitutionSubscription: { count: jest.fn() },
  };
  const mockJwtService = {
    sign: jest.fn().mockReturnValue('signed-jwt-token'),
    verify: jest.fn(),
  };
  const mockConfigService = {
    get: jest.fn((key: string) => {
      const map: Record<string, unknown> = {
        nodeEnv: 'test',
        'otp.expirySeconds': 300,
        'otp.resendCooldownSeconds': 30,
        'otp.maxAttempts': 5,
        'otp.enableDevOtp': true,
        'otp.devOtpFixedCode': '7942',
        'jwt.secret': 'test-jwt-secret-key-at-least-32-chars-long',
        'jwt.accessExpiresIn': '1h',
        'jwt.refreshSecret': 'test-refresh-secret-key-at-least-32-chars',
        'jwt.refreshExpiresIn': '30d',
      };
      return map[key];
    }),
  };
  const mockAuditService = { log: jest.fn() };
  const mockSmsProvider = { sendOtp: jest.fn() };

  beforeEach(() => {
    jest.clearAllMocks();
    service = new AuthService(
      mockAuthRepo as never,
      mockPrisma as never,
      mockJwtService as unknown as JwtService,
      mockConfigService as unknown as ConfigService,
      mockAuditService as never,
      mockSmsProvider,
    );
  });

  it('sends OTP and never exposes raw OTP in response', async () => {
    mockAuthRepo.countRecentOtpsForPhone.mockResolvedValue(0);
    mockAuthRepo.findLatestOtpForPhone.mockResolvedValue(null);
    mockPrisma.user.findUnique.mockResolvedValue(null);
    mockAuthRepo.createOtpSession.mockResolvedValue({ id: 'otp-sess-1' });

    const res = await service.sendOtp(
      {
        fullName: 'Rahul Sharma',
        email: 'rahul@example.com',
        phone: '9876543210',
        countryCode: '+91',
        role: SignupUserRole.institution,
        termsAgreed: true,
      },
      { ipAddress: '127.0.0.1' },
    );

    expect(res).toEqual({
      otpSessionId: 'otp-sess-1',
      phone: '+919876543210',
      expiresInSeconds: 300,
      resendAfterSeconds: 30,
    });
    expect(res).not.toHaveProperty('otp');
    expect(JSON.stringify(res)).not.toContain('7942');
    expect(mockSmsProvider.sendOtp).toHaveBeenCalledTimes(1);
  });

  it('rejects resend when cooldown is still active', async () => {
    mockAuthRepo.findOtpSession.mockResolvedValue({
      id: 'otp-sess-1',
      phone: '9876543210',
      verifiedAt: null,
      resendAvailableAt: new Date(Date.now() + 20000),
    });

    await expect(
      service.resendOtp({ phone: '9876543210', otpSessionId: 'otp-sess-1' }, {}),
    ).rejects.toThrow(HttpException);
  });

  it('throws 410 Gone when OTP is expired', async () => {
    mockAuthRepo.findOtpSession.mockResolvedValue({
      id: 'otp-sess-1',
      phone: '9876543210',
      verifiedAt: null,
      expiresAt: new Date(Date.now() - 1000),
      attempts: 0,
      maxAttempts: 5,
    });

    await expect(
      service.verifyOtp({ phone: '9876543210', otp: '4321' }, {}),
    ).rejects.toThrow(GoneException);
  });

  it('throws 423 Locked when max OTP attempts exceeded', async () => {
    mockAuthRepo.findOtpSession.mockResolvedValue({
      id: 'otp-sess-1',
      phone: '9876543210',
      verifiedAt: null,
      expiresAt: new Date(Date.now() + 60000),
      attempts: 5,
      maxAttempts: 5,
      otpHash: '0'.repeat(64),
    });

    await expect(
      service.verifyOtp({ phone: '9876543210', otp: '1111' }, {}),
    ).rejects.toThrow(HttpException);
  });

  it('increments attempts on wrong OTP and throws BadRequestException', async () => {
    const validHash = createHmac(
      'sha256',
      'test-jwt-secret-key-at-least-32-chars-long',
    )
      .update('9876543210:7942')
      .digest('hex');

    mockAuthRepo.findOtpSession.mockResolvedValue({
      id: 'otp-sess-1',
      phone: '9876543210',
      verifiedAt: null,
      expiresAt: new Date(Date.now() + 60000),
      attempts: 0,
      maxAttempts: 5,
      otpHash: validHash,
    });
    mockAuthRepo.incrementOtpAttempts.mockResolvedValue({
      attempts: 1,
      maxAttempts: 5,
    });

    await expect(
      service.verifyOtp({ phone: '9876543210', otp: '9999' }, {}),
    ).rejects.toThrow(BadRequestException);
    expect(mockAuthRepo.incrementOtpAttempts).toHaveBeenCalledWith('otp-sess-1');
  });

  it('verifies valid OTP, creates user, and resolves nextStep=create_workspace for institution', async () => {
    const validHash = createHmac(
      'sha256',
      'test-jwt-secret-key-at-least-32-chars-long',
    )
      .update('9876543210:7942')
      .digest('hex');

    mockAuthRepo.findOtpSession.mockResolvedValue({
      id: 'otp-sess-1',
      phone: '9876543210',
      countryCode: '+91',
      email: 'admin@school.edu.in',
      fullName: 'Principal User',
      role: UserRole.institution,
      verifiedAt: null,
      expiresAt: new Date(Date.now() + 60000),
      attempts: 0,
      maxAttempts: 5,
      otpHash: validHash,
    });

    const createdUser = {
      id: 'usr-1',
      fullName: 'Principal User',
      email: 'admin@school.edu.in',
      phone: '9876543210',
      role: UserRole.institution,
      isVerified: true,
      status: UserStatus.active,
      statusLabel: 'Active Member',
      deletedAt: null,
    };

    mockAuthRepo.runInTransaction.mockImplementation(async (cb) => {
      const tx = {
        otpVerification: { update: jest.fn() },
        user: {
          findUnique: jest.fn().mockResolvedValue(null),
          create: jest.fn().mockResolvedValue(createdUser),
        },
        authSession: { create: jest.fn() },
      };
      return cb(tx);
    });
    mockPrisma.workspace.findFirst.mockResolvedValue(null);

    const res = await service.verifyOtp(
      { phone: '9876543210', otpDigits: ['7', '9', '4', '2'] },
      {},
    );

    expect(res.isNewUser).toBe(true);
    expect(res.nextStep).toBe('create_workspace');
    expect(res.user.role).toBe(UserRole.institution);
    expect(res.accessToken).toBe('signed-jwt-token');
  });

  it('revokes all sessions if revoked refresh token reuse is detected', async () => {
    const refreshToken = 'reused-refresh-token';
    mockJwtService.verify.mockReturnValue({
      sub: 'usr-1',
      sessionId: 'sess-1',
      type: 'refresh',
    });
    mockAuthRepo.findSessionById.mockResolvedValue({
      id: 'sess-1',
      userId: 'usr-1',
      revokedAt: new Date(),
      expiresAt: new Date(Date.now() + 100000),
      refreshTokenHash: createHash('sha256').update(refreshToken).digest('hex'),
    });

    await expect(
      service.refreshTokens({ refreshToken }, {}),
    ).rejects.toThrow(UnauthorizedException);
    expect(mockAuthRepo.revokeAllUserSessions).toHaveBeenCalledWith('usr-1');
  });
});
