import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEnum, IsOptional, IsString, IsUUID, Length, MaxLength } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination-query.dto';
import { CaseSeverity, CaseStatus } from '../../common/enums';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class CreateCaseDto {
  @ApiProperty({ example: 'JazzCash prize-call ring using 0300-1234567' })
  @Transform(trim)
  @IsString()
  @Length(5, 150, { message: 'title must be 5 to 150 characters' })
  title!: string;

  @ApiProperty({ enum: CaseSeverity })
  @IsEnum(CaseSeverity, {
    message: `severity must be one of ${Object.values(CaseSeverity).join(', ')}`,
  })
  severity!: CaseSeverity;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  summary?: string;

  @ApiPropertyOptional({ description: 'Defaults to the officer creating the case' })
  @IsOptional()
  @IsUUID('4', { message: 'assignedOfficerId must be a valid id' })
  assignedOfficerId?: string;

  @ApiPropertyOptional({ description: 'Link this report while creating the case' })
  @IsOptional()
  @IsUUID('4', { message: 'fromReportId must be a valid id' })
  fromReportId?: string;
}

export class UpdateCaseDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(5, 150, { message: 'title must be 5 to 150 characters' })
  title?: string;

  @ApiPropertyOptional({ enum: CaseSeverity })
  @IsOptional()
  @IsEnum(CaseSeverity)
  severity?: CaseSeverity;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  summary?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID('4')
  assignedOfficerId?: string;

  @ApiPropertyOptional({ enum: CaseStatus })
  @IsOptional()
  @IsEnum(CaseStatus, { message: `status must be one of ${Object.values(CaseStatus).join(', ')}` })
  status?: CaseStatus;
}

export class LinkReportDto {
  @ApiProperty()
  @IsUUID('4', { message: 'reportId must be a valid id' })
  reportId!: string;
}

export class CaseQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: CaseStatus })
  @IsOptional()
  @IsEnum(CaseStatus)
  status?: CaseStatus;

  @ApiPropertyOptional({ enum: CaseSeverity })
  @IsOptional()
  @IsEnum(CaseSeverity)
  severity?: CaseSeverity;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  assignedOfficerId?: string;
}
