import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEnum, IsOptional, IsString, Length, MaxLength } from 'class-validator';
import { ReportStatus } from '../../common/enums';

export class UpdateReportStatusDto {
  @ApiPropertyOptional({ enum: ReportStatus })
  @IsOptional()
  @IsEnum(ReportStatus, {
    message: `status must be one of ${Object.values(ReportStatus).join(', ')}`,
  })
  status?: ReportStatus;

  @ApiPropertyOptional({ description: 'Required for REJECTED and CLOSED; shown to the reporter' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(3, 1000, { message: 'statusReason must be 3 to 1000 characters' })
  statusReason?: string;

  @ApiPropertyOptional({ description: 'Internal officer notes, never shown to reporters' })
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  officerNotes?: string;
}
