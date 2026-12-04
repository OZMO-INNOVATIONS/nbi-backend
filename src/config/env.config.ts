import { randomBytes } from 'crypto';

export interface AppEnvironment {
  nodeEnv: string;
  port: number;
  apiPrefix: string;
  corsOrigins: string[];
  allowLocalhostCors: boolean;
  database: {
    url: string;
    directUrl: string;
  };
  supabase: {
    url: string;
    anonKey: string;
    publishableKey: string;
    serviceRoleKey: string;
    secretKey: string;
    jwksUrl: string;
    publicBucket: string;
    privateBucket: string;
  };
  jwt: {
    secret: string;
    accessExpiresIn: string;
    refreshSecret: string;
    refreshExpiresIn: string;
    usingEphemeralSecret: boolean;
  };
  otp: {
    smsProvider: 'dev' | 'msg91' | 'twilio';
    smsApiKey: string;
    smsSenderId: string;
    smsTemplateId: string;
    twilioAccountSid: string;
    twilioFromNumber: string;
    expirySeconds: number;
    resendCooldownSeconds: number;
    maxAttempts: number;
    enableDevOtp: boolean;
    devOtpFixedCode?: string;
    requireLiveSms: boolean;
  };
  firebaseServiceAccount: string;
  redisUrl: string;
  throttle: {
    ttlSeconds: number;
    limit: number;
    otpLimit: number;
  };
  maxUploadSizeBytes: number;
}

const DEV_JWT_FALLBACK = 'dev-only-jwt-secret-change-in-production';
const DEV_REFRESH_FALLBACK = 'dev-only-refresh-secret-change-in-production';
const ALLOWED_NODE_ENVS = ['development', 'test', 'production'] as const;
const ALLOWED_SMS_PROVIDERS = ['dev', 'msg91', 'twilio'] as const;

// Process-scoped cryptographically random fallback secrets if JWT_* env vars
// are not yet configured in production (prevents crash loops without ever
// using a predictable hardcoded secret).
let ephemeralJwtSecret: string | null = null;
let ephemeralRefreshSecret: string | null = null;

function getEphemeralJwtSecret(): string {
  if (!ephemeralJwtSecret) {
    ephemeralJwtSecret = randomBytes(48).toString('hex');
  }
  return ephemeralJwtSecret;
}

function getEphemeralRefreshSecret(): string {
  if (!ephemeralRefreshSecret) {
    ephemeralRefreshSecret = randomBytes(48).toString('hex');
  }
  return ephemeralRefreshSecret;
}

function parsePositiveInt(
  raw: unknown,
  fallback: number,
  varName: string,
): number {
  if (raw === undefined || raw === null || raw === '') {
    return fallback;
  }
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`${varName} must be a positive integer (received "${String(raw)}").`);
  }
  return parsed;
}

function normalizeOrigins(raw: string | undefined): string[] {
  const source =
    raw && raw.trim().length > 0
      ? raw
      : 'http://localhost:8080,http://localhost:3000';
  return source
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

export const envConfig = (): AppEnvironment => {
  const nodeEnv = process.env.NODE_ENV || 'development';
  const rawProvider = (process.env.SMS_PROVIDER || 'dev').trim().toLowerCase();
  const smsProvider = (
    ALLOWED_SMS_PROVIDERS.includes(rawProvider as (typeof ALLOWED_SMS_PROVIDERS)[number])
      ? rawProvider
      : 'dev'
  ) as 'dev' | 'msg91' | 'twilio';

  const supabaseUrl = (
    process.env.SUPABASE_URL ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    ''
  ).replace(/\/+$/, '');
  const publishableKey =
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    '';
  const secretKey =
    process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  const jwksUrl =
    process.env.SUPABASE_JWKS_URL ||
    (supabaseUrl ? `${supabaseUrl}/auth/v1/.well-known/jwks.json` : '');

  const hasJwtSecret = Boolean(process.env.JWT_SECRET?.trim());
  const hasRefreshSecret = Boolean(process.env.JWT_REFRESH_SECRET?.trim());
  const smsApiKey = process.env.SMS_PROVIDER_API_KEY || '';
  const requireLiveSms = process.env.REQUIRE_LIVE_SMS === 'true';
  const hasLiveSmsCredentials =
    (smsProvider === 'msg91' && Boolean(smsApiKey)) ||
    (smsProvider === 'twilio' &&
      Boolean(smsApiKey) &&
      Boolean(process.env.TWILIO_ACCOUNT_SID) &&
      Boolean(process.env.TWILIO_FROM_NUMBER));

  const explicitDevOtp = process.env.ENABLE_DEV_OTP === 'true';
  const autoSandboxOtp = !requireLiveSms && !hasLiveSmsCredentials;
  const enableDevOtp =
    !requireLiveSms && (explicitDevOtp || autoSandboxOtp || smsProvider === 'dev');
  const rawFixedCode = (process.env.DEV_OTP_FIXED_CODE || '').trim();
  const devOtpFixedCode = /^\d{4}$/.test(rawFixedCode)
    ? rawFixedCode
    : enableDevOtp
      ? '1234'
      : undefined;

  const jwtSecret = hasJwtSecret
    ? process.env.JWT_SECRET!.trim()
    : nodeEnv === 'production'
      ? getEphemeralJwtSecret()
      : DEV_JWT_FALLBACK;

  const jwtRefreshSecret = hasRefreshSecret
    ? process.env.JWT_REFRESH_SECRET!.trim()
    : nodeEnv === 'production'
      ? getEphemeralRefreshSecret()
      : DEV_REFRESH_FALLBACK;

  return {
    nodeEnv,
    port: parsePositiveInt(process.env.PORT, 3000, 'PORT'),
    apiPrefix: (process.env.API_PREFIX || 'v1').replace(/^\/+|\/+$/g, ''),
    corsOrigins: normalizeOrigins(process.env.CORS_ORIGINS),
    allowLocalhostCors: process.env.ALLOW_LOCALHOST_CORS !== 'false',
    database: {
      url: process.env.DATABASE_URL || '',
      directUrl: process.env.DIRECT_URL || '',
    },
    supabase: {
      url: supabaseUrl,
      anonKey: publishableKey,
      publishableKey,
      serviceRoleKey: secretKey,
      secretKey,
      jwksUrl,
      publicBucket: process.env.SUPABASE_STORAGE_BUCKET_PUBLIC || 'nbi-public',
      privateBucket: process.env.SUPABASE_STORAGE_BUCKET_PRIVATE || 'nbi-private',
    },
    jwt: {
      secret: jwtSecret,
      accessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '1h',
      refreshSecret: jwtRefreshSecret,
      refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '30d',
      usingEphemeralSecret:
        nodeEnv === 'production' && (!hasJwtSecret || !hasRefreshSecret),
    },
    otp: {
      smsProvider,
      smsApiKey,
      smsSenderId: process.env.SMS_SENDER_ID || 'NBIND',
      smsTemplateId: process.env.SMS_TEMPLATE_ID || '',
      twilioAccountSid: process.env.TWILIO_ACCOUNT_SID || '',
      twilioFromNumber: process.env.TWILIO_FROM_NUMBER || '',
      expirySeconds: parsePositiveInt(
        process.env.OTP_EXPIRY_SECONDS,
        300,
        'OTP_EXPIRY_SECONDS',
      ),
      resendCooldownSeconds: parsePositiveInt(
        process.env.OTP_RESEND_COOLDOWN_SECONDS,
        30,
        'OTP_RESEND_COOLDOWN_SECONDS',
      ),
      maxAttempts: parsePositiveInt(
        process.env.OTP_MAX_ATTEMPTS,
        5,
        'OTP_MAX_ATTEMPTS',
      ),
      enableDevOtp,
      devOtpFixedCode,
      requireLiveSms,
    },
    firebaseServiceAccount: process.env.FIREBASE_SERVICE_ACCOUNT || '',
    redisUrl: process.env.REDIS_URL || '',
    throttle: {
      ttlSeconds: parsePositiveInt(
        process.env.THROTTLE_TTL_SECONDS,
        60,
        'THROTTLE_TTL_SECONDS',
      ),
      limit: parsePositiveInt(process.env.THROTTLE_LIMIT, 120, 'THROTTLE_LIMIT'),
      otpLimit: parsePositiveInt(
        process.env.OTP_THROTTLE_LIMIT,
        5,
        'OTP_THROTTLE_LIMIT',
      ),
    },
    maxUploadSizeBytes: parsePositiveInt(
      process.env.MAX_UPLOAD_SIZE_BYTES,
      10485760,
      'MAX_UPLOAD_SIZE_BYTES',
    ),
  };
};

export function validateEnvironment(
  config: Record<string, unknown>,
): Record<string, unknown> {
  const nodeEnv = String(config.NODE_ENV || 'development');
  if (!ALLOWED_NODE_ENVS.includes(nodeEnv as (typeof ALLOWED_NODE_ENVS)[number])) {
    throw new Error(
      `NODE_ENV must be one of ${ALLOWED_NODE_ENVS.join(', ')} (received "${nodeEnv}").`,
    );
  }

  parsePositiveInt(config.PORT, 3000, 'PORT');
  parsePositiveInt(config.OTP_EXPIRY_SECONDS, 300, 'OTP_EXPIRY_SECONDS');
  parsePositiveInt(
    config.OTP_RESEND_COOLDOWN_SECONDS,
    30,
    'OTP_RESEND_COOLDOWN_SECONDS',
  );
  parsePositiveInt(config.OTP_MAX_ATTEMPTS, 5, 'OTP_MAX_ATTEMPTS');
  parsePositiveInt(config.THROTTLE_TTL_SECONDS, 60, 'THROTTLE_TTL_SECONDS');
  parsePositiveInt(config.THROTTLE_LIMIT, 120, 'THROTTLE_LIMIT');
  parsePositiveInt(config.OTP_THROTTLE_LIMIT, 5, 'OTP_THROTTLE_LIMIT');
  parsePositiveInt(config.MAX_UPLOAD_SIZE_BYTES, 10485760, 'MAX_UPLOAD_SIZE_BYTES');

  const smsProvider = String(config.SMS_PROVIDER || 'dev').trim().toLowerCase();
  if (
    !ALLOWED_SMS_PROVIDERS.includes(
      smsProvider as (typeof ALLOWED_SMS_PROVIDERS)[number],
    )
  ) {
    throw new Error(
      `SMS_PROVIDER must be one of ${ALLOWED_SMS_PROVIDERS.join(', ')} (received "${smsProvider}").`,
    );
  }

  const supabaseUrl = String(
    config.SUPABASE_URL || config.NEXT_PUBLIC_SUPABASE_URL || '',
  ).trim();
  if (supabaseUrl && !/^https?:\/\/.+/.test(supabaseUrl)) {
    throw new Error('SUPABASE_URL must be a valid http(s) URL.');
  }

  const databaseUrl = config.DATABASE_URL ? String(config.DATABASE_URL).trim() : '';
  if (databaseUrl && !/^postgres(ql)?:\/\/.+/.test(databaseUrl)) {
    throw new Error('DATABASE_URL must be a valid PostgreSQL connection URI.');
  }

  if (nodeEnv !== 'production') {
    return config;
  }

  // Validate explicitly provided production secrets (never allow weak placeholders)
  if (config.JWT_SECRET !== undefined && String(config.JWT_SECRET).trim() !== '') {
    const jwtSecret = String(config.JWT_SECRET).trim();
    if (jwtSecret === DEV_JWT_FALLBACK || jwtSecret.length < 32) {
      throw new Error(
        'JWT_SECRET must be at least 32 characters and not a default placeholder in production.',
      );
    }
  }

  if (
    config.JWT_REFRESH_SECRET !== undefined &&
    String(config.JWT_REFRESH_SECRET).trim() !== ''
  ) {
    const jwtRefreshSecret = String(config.JWT_REFRESH_SECRET).trim();
    if (jwtRefreshSecret === DEV_REFRESH_FALLBACK || jwtRefreshSecret.length < 32) {
      throw new Error(
        'JWT_REFRESH_SECRET must be at least 32 characters and not a default placeholder in production.',
      );
    }
  }

  if (
    config.JWT_SECRET &&
    config.JWT_REFRESH_SECRET &&
    String(config.JWT_SECRET).trim() === String(config.JWT_REFRESH_SECRET).trim()
  ) {
    throw new Error(
      'JWT_REFRESH_SECRET must be different from JWT_SECRET in production.',
    );
  }

  if (
    String(config.REQUIRE_LIVE_SMS || 'false').toLowerCase() === 'true' &&
    String(config.ENABLE_DEV_OTP || 'false').toLowerCase() === 'true'
  ) {
    throw new Error(
      'ENABLE_DEV_OTP must be false when REQUIRE_LIVE_SMS is true in production.',
    );
  }

  return config;
}
