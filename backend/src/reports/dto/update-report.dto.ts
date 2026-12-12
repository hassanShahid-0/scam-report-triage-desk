import { PartialType } from '@nestjs/swagger';
import { CreateReportDto } from './create-report.dto';

/** Reporter edit (only while SUBMITTED). status/role/etc. are rejected by the whitelist. */
export class UpdateReportDto extends PartialType(CreateReportDto) {}
