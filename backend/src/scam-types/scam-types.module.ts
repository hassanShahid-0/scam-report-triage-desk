import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ScamType } from './scam-type.entity';
import { ScamTypesController } from './scam-types.controller';
import { ScamTypesService } from './scam-types.service';

@Module({
  imports: [TypeOrmModule.forFeature([ScamType])],
  controllers: [ScamTypesController],
  providers: [ScamTypesService],
  exports: [ScamTypesService, TypeOrmModule],
})
export class ScamTypesModule {}
