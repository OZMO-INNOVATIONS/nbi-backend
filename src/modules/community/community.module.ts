import { Controller, Get, Injectable, Module } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class CommunityService {
  constructor(private readonly prisma: PrismaService) {}

  async getActiveLinks() {
    return this.prisma.communityLink.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      select: {
        id: true,
        platform: true,
        title: true,
        subtitle: true,
        url: true,
        iconKey: true,
        sortOrder: true,
      },
    });
  }
}

@ApiTags('Community')
@ApiBearerAuth()
@Controller('community')
export class CommunityController {
  constructor(private readonly communityService: CommunityService) {}

  @Get('links')
  @ApiOperation({ summary: 'Get active NBI Community social channel links' })
  async getLinks() {
    return this.communityService.getActiveLinks();
  }
}

@Module({
  controllers: [CommunityController],
  providers: [CommunityService],
  exports: [CommunityService],
})
export class CommunityModule {}
