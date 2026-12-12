import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { ContactMethod, IndicatorType } from '../../common/enums';
import { IsNotFutureDate } from '../../common/validators/not-future-date.validator';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class IndicatorInputDto {
  @ApiProperty({ enum: IndicatorType, example: IndicatorType.PHONE })
  @IsEnum(IndicatorType, {
    message: `type must be one of ${Object.values(IndicatorType).join(', ')}`,
  })
  type!: IndicatorType;

  @ApiProperty({ example: '0300-123 4567' })
  @Transform(trim)
  @IsString()
  @Length(3, 255, { message: 'value must be 3 to 255 characters' })
  value!: string;
}

export class CreateReportDto {
  @ApiProperty({ example: 'Fake JazzCash prize call asking for OTP' })
  @Transform(trim)
  @IsString()
  @Length(5, 120, { message: 'title must be 5 to 120 characters' })
  title!: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID('4', { message: 'scamTypeId must be a valid id' })
  scamTypeId!: string;

  @ApiProperty({ minLength: 20, maxLength: 2000 })
  @Transform(trim)
  @IsString()
  @Length(20, 2000, { message: 'description must be 20 to 2000 characters' })
  description!: string;

  @ApiProperty({ example: '2026-12-01' })
  @IsDateString({ strict: true }, { message: 'incidentDate must be a valid date (YYYY-MM-DD)' })
  @IsNotFutureDate({ message: 'incidentDate cannot be in the future' })
  incidentDate!: string;

  @ApiProperty({ enum: ContactMethod })
  @IsEnum(ContactMethod, {
    message: `contactMethod must be one of ${Object.values(ContactMethod).join(', ')}`,
  })
  contactMethod!: ContactMethod;

  @ApiPropertyOptional({ example: 25000, minimum: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber(
    { maxDecimalPlaces: 2 },
    { message: 'amountLost must be a number with up to 2 decimals' },
  )
  @Min(0, { message: 'amountLost cannot be negative' })
  @Max(9_999_999_999.99, { message: 'amountLost is too large' })
  amountLost?: number;

  @ApiPropertyOptional({ type: [IndicatorInputDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20, { message: 'at most 20 indicators per report' })
  @ValidateNested({ each: true })
  @Type(() => IndicatorInputDto)
  indicators?: IndicatorInputDto[];
}
