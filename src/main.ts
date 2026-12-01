import { Logger, RequestMethod, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import compression from 'compression';
import helmet from 'helmet';
import { AppModule } from './app.module';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const configService = app.get(ConfigService);
  const logger = new Logger('Bootstrap');

  const nodeEnv = configService.get<string>('nodeEnv') || 'development';
  const apiPrefix = configService.get<string>('apiPrefix') || 'v1';
  const port = configService.get<number>('port') || 3000;
  const corsOrigins = configService.get<string[]>('corsOrigins') || [];
  const smsProvider = configService.get<string>('otp.smsProvider') || 'dev';
  const smsApiKey = configService.get<string>('otp.smsApiKey') || '';
  const hasDb = Boolean(configService.get<string>('database.url'));
  const hasSupabase = Boolean(
    configService.get<string>('supabase.url') &&
      (configService.get<string>('supabase.secretKey') ||
        configService.get<string>('supabase.serviceRoleKey')),
  );
  const hasFcm = Boolean(configService.get<string>('firebaseServiceAccount'));
  const hasRedis = Boolean(configService.get<string>('redisUrl'));
  const usingEphemeralJwt = Boolean(
    configService.get<boolean>('jwt.usingEphemeralSecret'),
  );

  // Trust Render / reverse-proxy headers (X-Forwarded-For) for accurate IP rate-limiting & audit logs
  app.set('trust proxy', 1);

  app.setGlobalPrefix(apiPrefix, {
    exclude: [{ path: '', method: RequestMethod.GET }],
  });

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", "'unsafe-inline'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:', 'https:'],
        },
      },
    }),
  );
  app.use(compression());

  const allowAllOrigins = corsOrigins.includes('*');
  app.enableCors({
    origin: allowAllOrigins
      ? true
      : corsOrigins.length > 0
        ? corsOrigins
        : false,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: true,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: {
        enableImplicitConversion: false,
      },
    }),
  );

  const swaggerConfig = new DocumentBuilder()
    .setTitle('Notice Board India (NBI) API')
    .setDescription(
      'Production REST API specification for NBI multi-institution communication platform',
    )
    .setVersion('1.0.0')
    .addServer('/', 'Current Host')
    .addServer('https://nbi-backend-140m.onrender.com', 'Render Live')
    .addServer('http://localhost:3000', 'Local Development')
    .addBearerAuth()
    .build();

  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('api/docs', app, document);

  app.enableShutdownHooks();

  await app.listen(port, '0.0.0.0');
  logger.log(
    `NBI Backend [${nodeEnv}] listening on 0.0.0.0:${port} (prefix /${apiPrefix})`,
  );
  logger.log(
    `Config summary -> DB:${hasDb ? 'yes' : 'no'} | Storage:${hasSupabase ? 'yes' : 'no'} | SMS:${smsProvider} | FCM:${hasFcm ? 'yes' : 'off'} | Redis:${hasRedis ? 'yes' : 'memory'} | CORS:${corsOrigins.join(',')}`,
  );
  if (!hasDb || !hasSupabase) {
    const missing: string[] = [];
    if (!hasDb) missing.push('DATABASE_URL');
    if (!hasSupabase) missing.push('SUPABASE_URL & SUPABASE_SECRET_KEY');
    logger.warn(
      `Incomplete environment setup (${missing.join(', ')}). Health/Docs are live, but DB/Storage endpoints require these variables in Render Environment.`,
    );
  }
  if (usingEphemeralJwt) {
    logger.warn(
      'JWT_SECRET / JWT_REFRESH_SECRET not set — using ephemeral runtime secrets. Set both in Environment to persist login sessions across restarts.',
    );
  }
  if (nodeEnv === 'production' && (smsProvider === 'dev' || !smsApiKey)) {
    logger.warn(
      'Production SMS provider API key is not configured. /auth/send-otp will return 503 until SMS_PROVIDER (msg91|twilio) and SMS_PROVIDER_API_KEY are set.',
    );
  }
  logger.log('Swagger documentation available at /api/docs');
}

bootstrap().catch((error) => {
  console.error('Fatal startup error:', error);
  process.exit(1);
});
