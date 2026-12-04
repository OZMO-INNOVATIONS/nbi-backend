import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto';

export class ListNotificationsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) =>
    value === undefined ? undefined : value === 'true' || value === true,
  )
  @IsBoolean()
  unreadOnly?: boolean;
}

export class RegisterDeviceDto {
  @ApiProperty({ description: 'Firebase Cloud Messaging registration token' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(512)
  fcmToken!: string;

  @ApiPropertyOptional({ example: 'web', enum: ['web', 'android', 'ios'] })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  platform?: string = 'web';

  @ApiPropertyOptional({ example: 'Chrome on macOS' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  deviceName?: string;
}
