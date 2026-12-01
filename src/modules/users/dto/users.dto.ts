import { ApiPropertyOptional } from '@nestjs/swagger';
import { ProfileSubRole } from '@prisma/client';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  MaxLength,
} from 'class-validator';
import { sanitizeText } from '../../../common/utils/sanitize.util';

export class UpdateProfileDto {
  @ApiPropertyOptional({ example: 'Rahul Dev Sharma' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? sanitizeText(value) : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  fullName?: string;

  @ApiPropertyOptional({ example: 'rahul.sharma@nbi-school.edu.in' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsEmail()
  email?: string;

  @ApiPropertyOptional({
    example: '9876543210',
    description: 'If changing phone number, use /user/phone/request-change + verify-change first',
  })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @Matches(/^[6-9]\d{9}$/, {
    message: 'Must be a valid 10-digit Indian mobile number',
  })
  phone?: string;

  @ApiPropertyOptional({ enum: ProfileSubRole, example: ProfileSubRole.Parent })
  @IsOptional()
  @IsEnum(ProfileSubRole)
  profileSubRole?: ProfileSubRole;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUrl({ require_tld: false })
  avatarUrl?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? sanitizeText(value) : value))
  @IsString()
  @MaxLength(500)
  bio?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? sanitizeText(value) : value))
  @IsString()
  @MaxLength(120)
  designation?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? sanitizeText(value) : value))
  @IsString()
  @MaxLength(100)
  city?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Matches(/^\d{6}$/, { message: 'Pincode must be 6 digits.' })
  pincode?: string;
}

export class RequestPhoneChangeDto {
  @ApiPropertyOptional({ example: '9876543211' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @Matches(/^[6-9]\d{9}$/, {
    message: 'Must be a valid 10-digit Indian mobile number',
  })
  newPhone!: string;
}

export class VerifyPhoneChangeDto {
  @ApiPropertyOptional({ example: '9876543211' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @Matches(/^[6-9]\d{9}$/)
  newPhone!: string;

  @ApiPropertyOptional({ example: '1234' })
  @IsString()
  @Matches(/^\d{4}$/)
  otp!: string;
}

export class UpdateSettingsDto {
  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  pushNotifications?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  smsWeatherAlerts?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  dailyDigestEmail?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  privacySettings?: Record<string, unknown>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  securitySettings?: Record<string, unknown>;

  @ApiPropertyOptional({
    description: 'Category-specific notification preferences',
  })
  @IsOptional()
  @IsObject()
  categoryPreferences?: {
    announcements?: boolean;
    homework?: boolean;
    events?: boolean;
    fees?: boolean;
    quietHoursStart?: string;
    quietHoursEnd?: string;
  };
}
