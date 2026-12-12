import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Indicator } from './indicator.entity';
import { IndicatorsService } from './indicators.service';
import { MatchingService } from './matching.service';

@Module({
  imports: [TypeOrmModule.forFeature([Indicator])],
  providers: [IndicatorsService, MatchingService],
  exports: [IndicatorsService, MatchingService],
})
export class IndicatorsModule {}
