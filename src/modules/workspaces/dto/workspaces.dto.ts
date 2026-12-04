import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { WorkspaceMemberRole } from '@prisma/client';
import { Transform } from 'class-transformer';
import {
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  MaxLength,
} from 'class-validator';
import { normalizeIndianPhone, sanitizeText } from '../../../common/utils/sanitize.util';

export class CheckSubdomainQueryDto {
  @ApiProperty({ example: 'oxford-high-school-workspace' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  workspaceName!: string;
}

export class CreateWorkspaceDto {
  @ApiProperty({ example: 'Oxford High School' })
  @Transform(({ value }) => (typeof value === 'string' ? sanitizeText(value) : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  institutionName!: string;

  @ApiProperty({ example: 'oxford-high-school-workspace' })
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsString()
  @IsNotEmpty()
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
    message: 'workspaceName must be a valid URL slug (lowercase alphanumeric and hyphens).',
  })
  @MaxLength(120)
  workspaceName!: string;

  @ApiProperty({ example: 'Higher Secondary School' })
  @Transform(({ value }) => (typeof value === 'string' ? sanitizeText(value) : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  institutionType!: string;

  @ApiProperty({ example: 'NBI-SCH-8842' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  institutionCode!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUrl({ require_tld: false })
  schoolLogoUrl?: string;

  @ApiProperty({ example: 'Rahul Sharma' })
  @Transform(({ value }) => (typeof value === 'string' ? sanitizeText(value) : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  adminFullName!: string;

  @ApiProperty({ example: 'Principal / Headmaster' })
  @Transform(({ value }) => (typeof value === 'string' ? sanitizeText(value) : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  adminDesignation!: string;

  @ApiProperty({ example: 'principal@oxfordhigh.edu.in' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsEmail()
  adminEmail!: string;

  @ApiProperty({ example: '8787878888' })
  @Transform(({ value }) => normalizeIndianPhone(value))
  @Matches(/^[6-9]\d{9}$/, {
    message: 'Must be a valid 10-digit Indian mobile number',
  })
  adminMobile!: string;

  @ApiPropertyOptional({ example: 'MG Road, Bengaluru' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? sanitizeText(value) : value))
  @IsString()
  @MaxLength(255)
  location?: string;

  @ApiPropertyOptional({ example: 'Bengaluru' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? sanitizeText(value) : value))
  @IsString()
  @MaxLength(120)
  city?: string;

  @ApiPropertyOptional({ example: '560001' })
  @IsOptional()
  @Matches(/^\d{6}$/)
  pincode?: string;
}

export class AddWorkspaceMemberDto {
  @ApiProperty({ example: '9876543210' })
  @Transform(({ value }) => normalizeIndianPhone(value))
  @Matches(/^[6-9]\d{9}$/)
  phone!: string;

  @ApiProperty({ enum: WorkspaceMemberRole, example: WorkspaceMemberRole.teacher })
  @IsEnum(WorkspaceMemberRole)
  memberRole!: WorkspaceMemberRole;

  @ApiPropertyOptional({ example: 'Senior Mathematics Faculty' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? sanitizeText(value) : value))
  @IsString()
  @MaxLength(120)
  designation?: string;
}
