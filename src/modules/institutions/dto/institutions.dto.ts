import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto';
import { sanitizeText } from '../../../common/utils/sanitize.util';

export class SearchInstitutionsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ description: 'Search by name, location, city, or pincode' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? sanitizeText(value) : value))
  @IsString()
  @MaxLength(120)
  q?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? sanitizeText(value) : value))
  @IsString()
  @MaxLength(120)
  city?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(12)
  pincode?: string;
}

export class FollowInstitutionDto {
  @ApiPropertyOptional({
    description: 'Single institution UUID (used with `follow` boolean)',
  })
  @ValidateIf((o: FollowInstitutionDto) => !o.institutionIds)
  @IsUUID()
  institutionId?: string;

  @ApiPropertyOptional({ default: true })
  @ValidateIf((o: FollowInstitutionDto) => Boolean(o.institutionId))
  @IsOptional()
  @IsBoolean()
  follow?: boolean = true;

  @ApiPropertyOptional({
    type: [String],
    description: 'Batch list of institution UUIDs to follow (syncs selection)',
  })
  @ValidateIf((o: FollowInstitutionDto) => !o.institutionId)
  @IsArray()
  @ArrayMinSize(1)
  @IsUUID('4', { each: true })
  institutionIds?: string[];
}

export class GetClassesQueryDto {
  @ApiPropertyOptional({
    description: 'Comma-separated list of institution UUIDs',
  })
  @IsOptional()
  @IsString()
  institutionIds?: string;
}

export class ClassDivisionConfigItemDto {
  @ApiProperty()
  @IsUUID()
  institutionId!: string;

  @ApiProperty({ example: '10' })
  @Transform(({ value }) => (typeof value === 'string' ? sanitizeText(value) : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  selectedClass!: string;

  @ApiProperty({ example: 'A' })
  @Transform(({ value }) => (typeof value === 'string' ? sanitizeText(value) : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  selectedDivision!: string;
}

export class SaveClassDivisionConfigsDto {
  @ApiProperty({ type: [ClassDivisionConfigItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => ClassDivisionConfigItemDto)
  configs!: ClassDivisionConfigItemDto[];
}

export class UpdateInstitutionClassesDto {
  @ApiProperty({ example: ['LKG', 'UKG', '1', '2', '3'] })
  @IsArray()
  @ArrayMinSize(1)
  @IsString({ each: true })
  classes!: string[];

  @ApiProperty({ example: ['A', 'B', 'C'] })
  @IsArray()
  @ArrayMinSize(1)
  @IsString({ each: true })
  divisions!: string[];
}
