import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  AdEventType,
  BadgeType,
  PostCategory,
  PostStatus,
} from '@prisma/client';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  MaxLength,
  Min,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto';
import { sanitizeText } from '../../../common/utils/sanitize.util';

export class FeedPostsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    enum: ['all', 'announcements', 'homework', 'events', 'fees'],
    default: 'all',
  })
  @IsOptional()
  @IsString()
  category?: string = 'all';

  @ApiPropertyOptional({ description: 'Search by title, content, or school name' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? sanitizeText(value) : value))
  @IsString()
  @MaxLength(150)
  q?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  institutionId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  bookmarkedOnly?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  excludeMuted?: boolean;

  @ApiPropertyOptional({ description: 'Optional cursor post UUID for keyset pagination' })
  @IsOptional()
  @IsUUID()
  cursor?: string;
}

export class CreatePostDto {
  @ApiProperty()
  @IsUUID()
  institutionId!: string;

  @ApiProperty({ enum: PostCategory, example: PostCategory.announcements })
  @IsEnum(PostCategory)
  category!: PostCategory;

  @ApiPropertyOptional({ enum: BadgeType, example: BadgeType.announcement })
  @IsOptional()
  @IsEnum(BadgeType)
  badgeType?: BadgeType;

  @ApiPropertyOptional({ example: '📢 ANNOUNCEMENT' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? sanitizeText(value) : value))
  @IsString()
  @MaxLength(60)
  badgeText?: string;

  @ApiProperty({ example: 'School Closed Tomorrow Due to Weather' })
  @Transform(({ value }) => (typeof value === 'string' ? sanitizeText(value) : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  title!: string;

  @ApiProperty({ example: 'Dear Parents, due to severe weather warnings...' })
  @Transform(({ value }) => (typeof value === 'string' ? sanitizeText(value) : value))
  @IsString()
  @IsNotEmpty()
  content!: string;

  @ApiPropertyOptional({ example: '10' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? sanitizeText(value) : value))
  @IsString()
  @MaxLength(40)
  targetClass?: string;

  @ApiPropertyOptional({ example: 'A' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? sanitizeText(value) : value))
  @IsString()
  @MaxLength(20)
  targetDivision?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  isUrgent?: boolean = false;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  isPinnedByAdmin?: boolean = false;

  @ApiPropertyOptional({ enum: PostStatus, default: PostStatus.published })
  @IsOptional()
  @IsEnum(PostStatus)
  status?: PostStatus = PostStatus.published;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  scheduledFor?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUrl({ require_tld: false })
  attachmentUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  attachmentName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(40)
  attachmentSize?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  attachmentMimeType?: string;
}

export class UpdatePostDto {
  @ApiPropertyOptional({ enum: PostCategory })
  @IsOptional()
  @IsEnum(PostCategory)
  category?: PostCategory;

  @ApiPropertyOptional({ enum: BadgeType })
  @IsOptional()
  @IsEnum(BadgeType)
  badgeType?: BadgeType;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? sanitizeText(value) : value))
  @IsString()
  @MaxLength(60)
  badgeText?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? sanitizeText(value) : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? sanitizeText(value) : value))
  @IsString()
  @IsNotEmpty()
  content?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(40)
  targetClass?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(20)
  targetDivision?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isUrgent?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isPinnedByAdmin?: boolean;

  @ApiPropertyOptional({ enum: PostStatus })
  @IsOptional()
  @IsEnum(PostStatus)
  status?: PostStatus;
}

export class ToggleLikeDto {
  @ApiProperty()
  @IsUUID()
  postId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isLiked?: boolean;
}

export class ToggleBookmarkDto {
  @ApiProperty()
  @IsUUID()
  postId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isBookmarked?: boolean;
}

export class TogglePinDto {
  @ApiProperty()
  @IsUUID()
  postId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isPinned?: boolean;

  @ApiPropertyOptional({ enum: ['personal', 'admin'], default: 'personal' })
  @IsOptional()
  @IsString()
  scope?: 'personal' | 'admin' = 'personal';
}

export class ToggleMuteSchoolDto {
  @ApiProperty()
  @IsUUID()
  institutionId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isMuted?: boolean;
}

export class ReportPostDto {
  @ApiProperty()
  @IsUUID()
  postId!: string;

  @ApiProperty({ example: 'Incorrect information' })
  @Transform(({ value }) => (typeof value === 'string' ? sanitizeText(value) : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  reason!: string;
}

export class TrackAdEventDto {
  @ApiProperty({ enum: AdEventType, example: AdEventType.impression })
  @IsEnum(AdEventType)
  event!: AdEventType;
}

export class AdIdParamDto {
  @IsInt()
  @Min(1)
  adId!: number;
}
