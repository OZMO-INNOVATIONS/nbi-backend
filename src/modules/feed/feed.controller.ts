import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiConsumes,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import {
  AuthenticatedUser,
  CurrentUser,
} from '../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { InstitutionAccessGuard } from '../../common/guards/institution-access.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import {
  CreatePostDto,
  FeedPostsQueryDto,
  ReportPostDto,
  ToggleBookmarkDto,
  ToggleLikeDto,
  ToggleMuteSchoolDto,
  TogglePinDto,
  TrackAdEventDto,
  UpdatePostDto,
} from './dto/feed.dto';
import { FeedService } from './feed.service';

@ApiTags('School Feed & Posts')
@ApiBearerAuth()
@Controller('feed')
export class FeedController {
  constructor(private readonly feedService: FeedService) {}

  @Get('posts')
  @ApiOperation({ summary: 'Fetch personalized school feed posts with DB filtering' })
  async getPosts(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: FeedPostsQueryDto,
  ) {
    return this.feedService.getFeedPosts(user.id, user.role, query);
  }

  @Get('categories')
  @ApiOperation({ summary: 'Get active feed category filter chips' })
  getCategories() {
    return this.feedService.getCategories();
  }

  @Get('sponsored')
  @ApiOperation({ summary: 'Get active sponsored store carousel slides' })
  async getSponsoredAds() {
    return this.feedService.getSponsoredAds();
  }

  @Post('sponsored/:adId/track')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Track sponsored ad impression or CTA click' })
  async trackAdEvent(
    @Param('adId', ParseIntPipe) adId: number,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: TrackAdEventDto,
  ) {
    return this.feedService.trackAdEvent(adId, user.id, dto.event);
  }

  @Post('posts')
  @UseGuards(RolesGuard, PermissionsGuard, InstitutionAccessGuard)
  @Roles(UserRole.institution, UserRole.teacher, UserRole.super_admin)
  @RequirePermissions('post:create')
  @UseInterceptors(FileInterceptor('attachment'))
  @ApiConsumes('multipart/form-data', 'application/json')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create and publish/schedule an institution post' })
  async createPost(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreatePostDto,
    @UploadedFile() attachment?: Express.Multer.File,
  ) {
    return this.feedService.createPost(user.id, user.role, dto, attachment);
  }

  @Post('posts/like')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('post:interact')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Like or unlike a post atomically' })
  async toggleLike(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ToggleLikeDto,
  ) {
    return this.feedService.toggleLike(user.id, dto);
  }

  @Post('posts/bookmark')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('post:interact')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Bookmark or unbookmark a post' })
  async toggleBookmark(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ToggleBookmarkDto,
  ) {
    return this.feedService.toggleBookmark(user.id, dto);
  }

  @Post('posts/pin')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('post:interact')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Pin or unpin a post (personal or institution admin scope)' })
  async togglePin(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: TogglePinDto,
  ) {
    return this.feedService.togglePin(user.id, user.role, dto);
  }

  @Post('posts/report')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('post:interact')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Report a post for moderation review' })
  async reportPost(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ReportPostDto,
  ) {
    return this.feedService.reportPost(user.id, dto);
  }

  @Post('schools/mute')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Mute or unmute notifications/alerts for an institution' })
  async toggleMuteSchool(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: ToggleMuteSchoolDto,
  ) {
    return this.feedService.toggleMuteSchool(user.id, dto);
  }

  @Get('posts/:id')
  @ApiOperation({ summary: 'Get a single post by ID' })
  async getPostById(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.feedService.getPostById(id, user.id);
  }

  @Put('posts/:id')
  @UseGuards(RolesGuard, PermissionsGuard)
  @Roles(UserRole.institution, UserRole.teacher, UserRole.super_admin)
  @RequirePermissions('post:update')
  @ApiOperation({ summary: 'Update an existing post' })
  async updatePost(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdatePostDto,
  ) {
    return this.feedService.updatePost(id, user.id, user.role, dto);
  }

  @Delete('posts/:id')
  @UseGuards(RolesGuard, PermissionsGuard)
  @Roles(UserRole.institution, UserRole.teacher, UserRole.super_admin)
  @RequirePermissions('post:delete')
  @ApiOperation({ summary: 'Archive and soft-delete a post' })
  async deletePost(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.feedService.deletePost(id, user.id, user.role);
  }
}
