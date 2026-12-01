import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/decorators/public.decorator';
import { SupabaseService } from '../../common/services/supabase.service';
import { PrismaService } from '../../prisma/prisma.service';

@ApiTags('System & Metadata')
@Controller()
export class RootController {
  @Public()
  @Get()
  @ApiOperation({ summary: 'Root API information and navigation links' })
  root() {
    return {
      service: 'Notice Board India (NBI) Backend API',
      status: 'ok',
      version: '1.0.0',
      apiBasePath: '/v1',
      healthEndpoint: '/v1/health',
      swaggerDocs: '/api/docs',
    };
  }
}

@ApiTags('System & Metadata')
@Controller()
export class SystemController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly supabaseService: SupabaseService,
  ) {}

  @Public()
  @Get('health')
  @ApiOperation({ summary: 'Health check endpoint for load balancers and readiness probes' })
  async health() {
    let database = 'unknown';
    if (process.env.DATABASE_URL) {
      try {
        await this.prisma.$queryRaw`SELECT 1`;
        database = 'connected';
      } catch {
        database = 'disconnected';
      }
    } else {
      database = 'not_configured';
    }

    const storage = await this.supabaseService.checkStorageHealth();

    return {
      service: 'nbi-backend',
      status: 'ok',
      database,
      storage,
      uptimeSeconds: Math.floor(process.uptime()),
    };
  }

  @Public()
  @Get('app/config')
  @ApiOperation({ summary: 'Get public client application configuration' })
  async getPublicConfig() {
    let configs: Array<{ key: string; value: unknown }> = [];
    if (process.env.DATABASE_URL) {
      try {
        configs = await this.prisma.appConfiguration.findMany({
          where: { isPublic: true },
          select: { key: true, value: true },
        });
      } catch {
        configs = [];
      }
    }

    const configMap = Object.fromEntries(configs.map((c) => [c.key, c.value]));
    return {
      otpConfig: configMap['otp_config'] ?? {
        length: 4,
        expirySeconds: 300,
        resendCooldownSeconds: 30,
      },
      studentRoleEnabled: configMap['student_role_enabled'] ?? false,
      feedCategories: configMap['feed_categories'] ?? [
        { key: 'all', label: 'All' },
        { key: 'announcements', label: 'Announcements' },
        { key: 'homework', label: 'Homework' },
        { key: 'events', label: 'Events' },
        { key: 'fees', label: 'Fees' },
      ],
    };
  }

  @Public()
  @Get('roles')
  @ApiOperation({ summary: 'Get selectable onboarding roles for SelectRoleScreen' })
  async getRoles() {
    let studentEnabled = false;
    if (process.env.DATABASE_URL) {
      try {
        const cfg = await this.prisma.appConfiguration.findUnique({
          where: { key: 'student_role_enabled' },
        });
        if (cfg && typeof cfg.value === 'boolean') {
          studentEnabled = cfg.value;
        }
      } catch {
        studentEnabled = false;
      }
    }

    const roles = [
      {
        role: 'institution',
        title: 'Institution / Admin',
        description:
          'I manage the overall operations, publish official school notices, and configure our workspace.',
        tagText: 'Create Workspace',
      },
      {
        role: 'teacher',
        title: 'Teacher / Faculty',
        description:
          'I manage classes, create posts, share homework, and communicate updates with students & parents.',
        tagText: 'Join Institution',
      },
      {
        role: 'parent',
        title: 'Parent / Guardian',
        description:
          'I want to follow my child’s school, receive timely notices, homework updates, and fee reminders.',
        tagText: 'Follow School',
      },
    ];

    if (studentEnabled) {
      roles.push({
        role: 'student',
        title: 'Student',
        description:
          'I want to view class announcements, homework schedules, and school event updates.',
        tagText: 'Follow School',
      });
    }

    return roles;
  }
}
