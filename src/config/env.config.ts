export interface AppEnvironment {
  nodeEnv: string;
  port: number;
  apiPrefix: string;
  corsOrigins: string[];
  supabase: {
    url: string;
    anonKey: string;
    serviceRoleKey: string;
    publicBucket: string;
    privateBucket: string;
  };
  jwt: {
    secret: string;
    accessExpiresIn: string;
    refreshSecret: string;
    refreshExpiresIn: string;
  };
  otp: {
    smsProvider: string;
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

export const envConfig = (): AppEnvironment => {
  const nodeEnv = process.env.NODE_ENV || 'development';
  const corsRaw = process.env.CORS_ORIGINS || 'http://localhost:8080,http://localhost:3000';

  return {
    nodeEnv,
    port: parseInt(process.env.PORT || '3000', 10),
    apiPrefix: process.env.API_PREFIX || 'v1',
    corsOrigins: corsRaw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    supabase: {
      url: process.env.SUPABASE_URL || '',
      anonKey: process.env.SUPABASE_ANON_KEY || '',
      serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY || '',
      publicBucket: process.env.SUPABASE_STORAGE_BUCKET_PUBLIC || 'nbi-public',
      privateBucket: process.env.SUPABASE_STORAGE_BUCKET_PRIVATE || 'nbi-private',
    },
    jwt: {
      secret: process.env.JWT_SECRET || 'dev-only-jwt-secret-change-in-production',
      accessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || '1h',
      refreshSecret:
        process.env.JWT_REFRESH_SECRET || 'dev-only-refresh-secret-change-in-production',
      refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '30d',
    },
    otp: {
      smsProvider: (process.env.SMS_PROVIDER || 'dev').toLowerCase(),
      smsApiKey: process.env.SMS_PROVIDER_API_KEY || '',
      smsSenderId: process.env.SMS_SENDER_ID || 'NBIND',
      smsTemplateId: process.env.SMS_TEMPLATE_ID || '',
      twilioAccountSid: process.env.TWILIO_ACCOUNT_SID || '',
      twilioFromNumber: process.env.TWILIO_FROM_NUMBER || '',
      expirySeconds: parseInt(process.env.OTP_EXPIRY_SECONDS || '300', 10),
      resendCooldownSeconds: parseInt(process.env.OTP_RESEND_COOLDOWN_SECONDS || '30', 10),
      maxAttempts: parseInt(process.env.OTP_MAX_ATTEMPTS || '5', 10),
      enableDevOtp: nodeEnv !== 'production' && process.env.ENABLE_DEV_OTP === 'true',
      devOtpFixedCode:
        nodeEnv !== 'production' && process.env.DEV_OTP_FIXED_CODE
          ? process.env.DEV_OTP_FIXED_CODE
          : undefined,
    },
    firebaseServiceAccount: process.env.FIREBASE_SERVICE_ACCOUNT || '',
    redisUrl: process.env.REDIS_URL || '',
    throttle: {
      ttlSeconds: parseInt(process.env.THROTTLE_TTL_SECONDS || '60', 10),
      limit: parseInt(process.env.THROTTLE_LIMIT || '120', 10),
      otpLimit: parseInt(process.env.OTP_THROTTLE_LIMIT || '5', 10),
    },
    maxUploadSizeBytes: parseInt(process.env.MAX_UPLOAD_SIZE_BYTES || '10485760', 10),
  };
};

export function validateProductionEnv(): void {
  if (process.env.NODE_ENV !== 'production') {
    return;
  }
  const required = [
    'DATABASE_URL',
    'JWT_SECRET',
    'JWT_REFRESH_SECRET',
    'SUPABASE_URL',
    'SUPABASE_SERVICE_ROLE_KEY',
  ];
  const missing = required.filter((key) => !process.env[key]);
  if (missing.length > 0) {
    throw new Error(
      `Missing required production environment variables: ${missing.join(', ')}`,
    );
  }
  if (
    process.env.JWT_SECRET === 'dev-only-jwt-secret-change-in-production' ||
    (process.env.JWT_SECRET && process.env.JWT_SECRET.length < 32)
  ) {
    throw new Error('JWT_SECRET must be at least 32 characters in production.');
  }
}
