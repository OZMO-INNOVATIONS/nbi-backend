import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { MediaPurpose } from '@prisma/client';
import { IsEnum, IsOptional } from 'class-validator';

export class UploadMediaDto {
  @ApiProperty({ enum: MediaPurpose, example: MediaPurpose.school_logo })
  @IsEnum(MediaPurpose)
  purpose!: MediaPurpose;

  @ApiPropertyOptional({ description: 'Uploaded binary file' })
  @IsOptional()
  file?: unknown;
}
