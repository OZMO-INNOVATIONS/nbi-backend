import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);

  constructor() {
    super({
      log:
        process.env.NODE_ENV === 'development'
          ? ['warn', 'error']
          : ['error'],
      transactionOptions: {
        maxWait: 10000,
        timeout: 25000,
      },
    });
  }

  async onModuleInit(): Promise<void> {
    if (!process.env.DATABASE_URL) {
      this.logger.warn(
        'DATABASE_URL is not configured. Database queries will fail until DATABASE_URL is set in environment.',
      );
      return;
    }

    try {
      await this.$connect();
      this.logger.log('Connected to Supabase PostgreSQL via Prisma');
    } catch (error) {
      this.logger.error(
        'Failed to connect to PostgreSQL during startup (check DATABASE_URL). /v1/health will report database=disconnected.',
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
