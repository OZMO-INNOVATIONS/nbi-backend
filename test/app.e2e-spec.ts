import { INestApplication, RequestMethod, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { UserRole, UserStatus } from '@prisma/client';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { SMS_PROVIDER_TOKEN } from '../src/modules/auth/sms/sms-provider.interface';
import { PrismaService } from '../src/prisma/prisma.service';

describe('NBI Backend HTTP E2E Smoke & Auth/RBAC Contracts', () => {
  let app: INestApplication;

  const mockPrisma = {
    $connect: jest.fn(),
    $disconnect: jest.fn(),
    $queryRaw: jest.fn().mockResolvedValue([{ '?column?': 1 }]),
    $transaction: jest.fn(),
    appConfiguration: {
      findMany: jest.fn().mockResolvedValue([]),
      findUnique: jest.fn().mockResolvedValue(null),
    },
    otpVerification: {
      count: jest.fn().mockResolvedValue(0),
      findFirst: jest.fn().mockResolvedValue(null),
      create: jest.fn().mockResolvedValue({ id: '550e8400-e29b-41d4-a716-446655440000' }),
    },
    user: {
      findUnique: jest.fn().mockResolvedValue(null),
    },
    authSession: {
      findUnique: jest.fn(),
    },
    rolePermission: {
      count: jest.fn().mockResolvedValue(0),
    },
  };

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.JWT_SECRET = 'e2e-test-jwt-secret-at-least-32-characters-long';
    process.env.JWT_REFRESH_SECRET = 'e2e-test-refresh-secret-at-least-32-chars';

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(mockPrisma)
      .overrideProvider(SMS_PROVIDER_TOKEN)
      .useValue({ sendOtp: jest.fn().mockResolvedValue(undefined) })
      .compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('v1', {
      exclude: [{ path: '', method: RequestMethod.GET }],
    });
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET / returns API info instead of 404', async () => {
    const res = await request(app.getHttpServer()).get('/').expect(200);
    expect(res.body.status).toBe('success');
    expect(res.body.data.apiBasePath).toBe('/v1');
    expect(res.body.data.swaggerDocs).toBe('/api/docs');
  });

  it('GET /v1/health returns standard success envelope', async () => {
    const res = await request(app.getHttpServer()).get('/v1/health').expect(200);
    expect(res.body.status).toBe('success');
    expect(res.body.data.service).toBe('nbi-backend');
    expect(res.body.meta.timestamp).toBeDefined();
  });

  it('GET /v1/roles returns onboarding roles', async () => {
    const res = await request(app.getHttpServer()).get('/v1/roles').expect(200);
    expect(res.body.status).toBe('success');
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.map((r: { role: string }) => r.role)).toEqual([
      'institution',
      'teacher',
      'parent',
    ]);
  });

  it('POST /v1/auth/send-otp rejects invalid phone & super_admin signup with standard error envelope', async () => {
    const res = await request(app.getHttpServer())
      .post('/v1/auth/send-otp')
      .send({
        fullName: 'Test User',
        email: 'test@example.com',
        phone: '123',
        role: 'super_admin',
        termsAgreed: true,
      })
      .expect(400);

    expect(res.body.status).toBe('error');
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('POST /v1/auth/send-otp succeeds for valid payload without exposing OTP', async () => {
    const res = await request(app.getHttpServer())
      .post('/v1/auth/send-otp')
      .send({
        fullName: 'Rahul Sharma',
        email: 'rahul@example.com',
        phone: '9876543210',
        role: 'institution',
        termsAgreed: true,
      })
      .expect(200);

    expect(res.body.status).toBe('success');
    expect(res.body.data.otpSessionId).toBeDefined();
    expect(res.body.data.otp).toBeUndefined();
  });

  it('GET /v1/user/profile rejects unauthenticated requests with 401', async () => {
    const res = await request(app.getHttpServer())
      .get('/v1/user/profile')
      .expect(401);

    expect(res.body.status).toBe('error');
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('GET /v1/admin/dashboard/stats rejects non-super_admin token with 403', async () => {
    const jwt = app.get(require('@nestjs/jwt').JwtService);
    const parentToken = jwt.sign(
      {
        sub: 'usr-parent-1',
        email: 'parent@example.com',
        phone: '9876543210',
        role: UserRole.parent,
        sessionId: 'sess-parent-1',
        type: 'access',
      },
      { secret: process.env.JWT_SECRET },
    );

    mockPrisma.authSession.findUnique.mockResolvedValue({
      id: 'sess-parent-1',
      userId: 'usr-parent-1',
      revokedAt: null,
      expiresAt: new Date(Date.now() + 60000),
      user: {
        id: 'usr-parent-1',
        email: 'parent@example.com',
        phone: '9876543210',
        fullName: 'Parent User',
        role: UserRole.parent,
        status: UserStatus.active,
        deletedAt: null,
      },
    });

    const res = await request(app.getHttpServer())
      .get('/v1/admin/dashboard/stats')
      .set('Authorization', `Bearer ${parentToken}`)
      .expect(403);

    expect(res.body.status).toBe('error');
    expect(res.body.error.code).toBe('FORBIDDEN_ROLE');
  });
});
