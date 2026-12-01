import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  Equals,
  IsArray,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { UserRole } from '@prisma/client';
import { sanitizeText } from '../../../common/utils/sanitize.util';

export enum SignupUserRole {
  institution = 'institution',
  teacher = 'teacher',
  parent = 'parent',
  student = 'student',
}

export class SendOtpDto {
  @ApiProperty({ example: 'Rahul Sharma' })
  @Transform(({ value }) => (typeof value === 'string' ? sanitizeText(value) : value))
  @IsString()
  @IsNotEmpty({ message: 'Full name is required.' })
  @MaxLength(150)
  fullName!: string;

  @ApiProperty({ example: 'rahul.sharma@gmail.com' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsEmail({}, { message: 'Please provide a valid email address.' })
  email!: string;

  @ApiProperty({ example: '8787878888' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @Matches(/^[6-9]\d{9}$/, {
    message: 'Must be a valid 10-digit Indian mobile number',
  })
  phone!: string;

  @ApiPropertyOptional({ example: '+91', default: '+91' })
  @IsOptional()
  @IsString()
  @Matches(/^\+\d{1,4}$/)
  countryCode?: string = '+91';

  @ApiProperty({ enum: SignupUserRole, example: SignupUserRole.institution })
  @IsEnum(SignupUserRole, {
    message: 'Role must be one of: institution, teacher, parent, student.',
  })
  role!: SignupUserRole;

  @ApiProperty({ example: true })
  @IsBoolean()
  @Equals(true, { message: 'You must agree to the terms and conditions.' })
  termsAgreed!: boolean;
}

export class ResendOtpDto {
  @ApiProperty({ example: '8787878888' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @Matches(/^[6-9]\d{9}$/, {
    message: 'Must be a valid 10-digit Indian mobile number',
  })
  phone!: string;

  @ApiPropertyOptional({ example: 'rahul.sharma@gmail.com' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsEmail()
  email?: string;

  @ApiPropertyOptional({ example: '550e8400-e29b-41d4-a716-446655440000' })
  @IsOptional()
  @IsUUID()
  otpSessionId?: string;
}

export class VerifyOtpDto {
  @ApiProperty({ example: '8787878888' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @Matches(/^[6-9]\d{9}$/, {
    message: 'Must be a valid 10-digit Indian mobile number',
  })
  phone!: string;

  @ApiPropertyOptional({ example: '1234', description: '4-digit OTP string' })
  @ValidateIf((o: VerifyOtpDto) => !o.otpDigits)
  @IsString()
  @Matches(/^\d{4}$/, { message: 'OTP must be a 4-digit code.' })
  otp?: string;

  @ApiPropertyOptional({
    example: ['1', '2', '3', '4'],
    description: 'Alternative 4-element digit array from Flutter UI',
  })
  @ValidateIf((o: VerifyOtpDto) => !o.otp)
  @IsArray()
  @ArrayMinSize(4)
  @ArrayMaxSize(4)
  @IsString({ each: true })
  otpDigits?: string[];

  @ApiPropertyOptional({ enum: SignupUserRole })
  @IsOptional()
  @IsEnum(SignupUserRole)
  role?: SignupUserRole;

  @ApiPropertyOptional({ example: 'Rahul Sharma' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? sanitizeText(value) : value))
  @IsString()
  @MaxLength(150)
  fullName?: string;

  @ApiPropertyOptional({ example: 'rahul.sharma@gmail.com' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsEmail()
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  otpSessionId?: string;
}

export class RefreshTokenDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  refreshToken!: string;
}

export class LogoutDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  refreshToken?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  allDevices?: boolean = false;
}

export interface JwtAccessPayload {
  sub: string;
  email: string;
  phone: string;
  role: UserRole;
  sessionId: string;
  type: 'access';
}

export interface JwtRefreshPayload {
  sub: string;
  sessionId: string;
  type: 'refresh';
}
