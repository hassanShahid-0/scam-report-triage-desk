import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsEnum, IsOptional, IsString, Length, MaxLength } from 'class-validator';
import { RiskLevel } from '../../common/enums';

export class CreateScamTypeDto {
  @ApiProperty({ example: 'Fake job offer' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(3, 80, { message: 'name must be 3 to 80 characters' })
  name!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiPropertyOptional({ enum: RiskLevel, default: RiskLevel.MEDIUM })
  @IsOptional()
  @IsEnum(RiskLevel, { message: `riskLevel must be one of ${Object.values(RiskLevel).join(', ')}` })
  riskLevel?: RiskLevel;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateScamTypeDto extends PartialType(CreateScamTypeDto) {}

export class ScamTypeQueryDto {
  @ApiPropertyOptional({ description: 'Officers only: include inactive types' })
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  includeInactive?: boolean;
}
