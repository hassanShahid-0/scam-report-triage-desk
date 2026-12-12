import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsEnum, IsOptional, IsString, Length } from 'class-validator';
import { ActionStatus, ActionType } from '../../common/enums';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class CreateActionDto {
  @ApiProperty({ enum: ActionType })
  @IsEnum(ActionType, { message: `type must be one of ${Object.values(ActionType).join(', ')}` })
  type!: ActionType;

  @ApiProperty({ example: 'Freeze request sent to the receiving bank for the reported IBAN.' })
  @Transform(trim)
  @IsString()
  @Length(3, 2000, { message: 'note must be 3 to 2000 characters' })
  note!: string;

  @ApiPropertyOptional({ enum: ActionStatus, default: ActionStatus.PENDING })
  @IsOptional()
  @IsEnum(ActionStatus)
  status?: ActionStatus;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  visibleToReporter?: boolean;
}

export class UpdateActionDto {
  @ApiPropertyOptional({ enum: ActionType })
  @IsOptional()
  @IsEnum(ActionType)
  type?: ActionType;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(3, 2000, { message: 'note must be 3 to 2000 characters' })
  note?: string;

  @ApiPropertyOptional({ enum: ActionStatus })
  @IsOptional()
  @IsEnum(ActionStatus, {
    message: `status must be one of ${Object.values(ActionStatus).join(', ')}`,
  })
  status?: ActionStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  visibleToReporter?: boolean;
}
