import { envConfig, validateEnvironment } from './env.config';

describe('Environment Configuration & Validation', () => {
  const validProdBase: Record<string, unknown> = {
    NODE_ENV: 'production',
    PORT: '10000',
    DATABASE_URL: 'postgresql://postgres:pass@db.example.supabase.co:6543/postgres?pgbouncer=true',
    DIRECT_URL: 'postgresql://postgres:pass@db.example.supabase.co:5432/postgres',
    SUPABASE_URL: 'https://demo.supabase.co',
    SUPABASE_SERVICE_ROLE_KEY: 'service-role-key-value',
    JWT_SECRET: 'prod-access-secret-key-at-least-32-characters-123',
    JWT_REFRESH_SECRET: 'prod-refresh-secret-key-at-least-32-characters-456',
    ENABLE_DEV_OTP: 'false',
    SMS_PROVIDER: 'msg91',
  };

  it('passes valid production environment variables', () => {
    expect(() => validateEnvironment({ ...validProdBase })).not.toThrow();
  });

  it('allows booting in production without optional/deferred env vars so health & docs stay live', () => {
    expect(() => validateEnvironment({ NODE_ENV: 'production' })).not.toThrow();
  });

  it('generates strong ephemeral runtime JWT secrets in production when omitted', () => {
    const prevEnv = process.env.NODE_ENV;
    const prevSecret = process.env.JWT_SECRET;
    const prevRefresh = process.env.JWT_REFRESH_SECRET;

    process.env.NODE_ENV = 'production';
    delete process.env.JWT_SECRET;
    delete process.env.JWT_REFRESH_SECRET;

    const cfg = envConfig();
    expect(cfg.jwt.usingEphemeralSecret).toBe(true);
    expect(cfg.jwt.secret.length).toBeGreaterThanOrEqual(64);
    expect(cfg.jwt.refreshSecret.length).toBeGreaterThanOrEqual(64);
    expect(cfg.jwt.secret).not.toBe(cfg.jwt.refreshSecret);

    process.env.NODE_ENV = prevEnv;
    if (prevSecret !== undefined) process.env.JWT_SECRET = prevSecret;
    if (prevRefresh !== undefined) process.env.JWT_REFRESH_SECRET = prevRefresh;
  });

  it('supports SUPABASE_SECRET_KEY and NEXT_PUBLIC_SUPABASE_URL aliases', () => {
    expect(() =>
      validateEnvironment({
        ...validProdBase,
        SUPABASE_URL: undefined,
        NEXT_PUBLIC_SUPABASE_URL: 'https://kbfbfromxmlgrhyokdon.supabase.co',
        SUPABASE_SERVICE_ROLE_KEY: undefined,
        SUPABASE_SECRET_KEY: 'sb_secret_example_key',
      }),
    ).not.toThrow();
  });

  it('rejects weak JWT_SECRET when explicitly set in production', () => {
    expect(() =>
      validateEnvironment({
        ...validProdBase,
        JWT_SECRET: 'short',
      }),
    ).toThrow(/JWT_SECRET must be at least 32 characters/);
  });

  it('rejects identical JWT_SECRET and JWT_REFRESH_SECRET in production', () => {
    expect(() =>
      validateEnvironment({
        ...validProdBase,
        JWT_REFRESH_SECRET: validProdBase.JWT_SECRET,
      }),
    ).toThrow(/JWT_REFRESH_SECRET must be different/);
  });

  it('rejects ENABLE_DEV_OTP=true when REQUIRE_LIVE_SMS=true in production', () => {
    expect(() =>
      validateEnvironment({
        ...validProdBase,
        REQUIRE_LIVE_SMS: 'true',
        ENABLE_DEV_OTP: 'true',
      }),
    ).toThrow(/ENABLE_DEV_OTP must be false when REQUIRE_LIVE_SMS is true/);
  });

  it('defaults to sandbox fixed OTP 1234 when live SMS credentials are omitted', () => {
    const prevEnv = process.env.NODE_ENV;
    const prevProvider = process.env.SMS_PROVIDER;
    const prevKey = process.env.SMS_PROVIDER_API_KEY;
    const prevRequire = process.env.REQUIRE_LIVE_SMS;
    const prevFixed = process.env.DEV_OTP_FIXED_CODE;

    process.env.NODE_ENV = 'production';
    process.env.SMS_PROVIDER = 'msg91';
    delete process.env.SMS_PROVIDER_API_KEY;
    delete process.env.REQUIRE_LIVE_SMS;
    delete process.env.DEV_OTP_FIXED_CODE;

    const cfg = envConfig();
    expect(cfg.otp.enableDevOtp).toBe(true);
    expect(cfg.otp.devOtpFixedCode).toBe('1234');

    process.env.NODE_ENV = prevEnv;
    if (prevProvider !== undefined) process.env.SMS_PROVIDER = prevProvider;
    else delete process.env.SMS_PROVIDER;
    if (prevKey !== undefined) process.env.SMS_PROVIDER_API_KEY = prevKey;
    else delete process.env.SMS_PROVIDER_API_KEY;
    if (prevRequire !== undefined) process.env.REQUIRE_LIVE_SMS = prevRequire;
    else delete process.env.REQUIRE_LIVE_SMS;
    if (prevFixed !== undefined) process.env.DEV_OTP_FIXED_CODE = prevFixed;
    else delete process.env.DEV_OTP_FIXED_CODE;
  });

  it('rejects invalid positive integer values like PORT=abc', () => {
    expect(() =>
      validateEnvironment({
        NODE_ENV: 'development',
        PORT: 'abc',
      }),
    ).toThrow(/PORT must be a positive integer/);
  });

  it('rejects malformed DATABASE_URL', () => {
    expect(() =>
      validateEnvironment({
        NODE_ENV: 'production',
        DATABASE_URL: 'mysql://invalid',
      }),
    ).toThrow(/DATABASE_URL must be a valid PostgreSQL connection URI/);
  });

  it('normalizes trailing slashes from CORS_ORIGINS and SUPABASE_URL', () => {
    const prevCors = process.env.CORS_ORIGINS;
    const prevSupabase = process.env.SUPABASE_URL;
    process.env.CORS_ORIGINS = 'https://noticeboardindia.in/, http://localhost:8080/ ';
    process.env.SUPABASE_URL = 'https://demo.supabase.co/';

    const cfg = envConfig();
    expect(cfg.corsOrigins).toEqual([
      'https://noticeboardindia.in',
      'http://localhost:8080',
    ]);
    expect(cfg.supabase.url).toBe('https://demo.supabase.co');

    process.env.CORS_ORIGINS = prevCors;
    process.env.SUPABASE_URL = prevSupabase;
  });
});
