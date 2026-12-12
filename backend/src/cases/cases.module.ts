import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ActionsController } from '../actions/actions.controller';
import { CaseAction } from '../actions/action.entity';
import { Case } from './entities/case.entity';
import { CasesController } from './cases.controller';
import { CasesService } from './cases.service';

@Module({
  imports: [TypeOrmModule.forFeature([Case, CaseAction])],
  controllers: [CasesController, ActionsController],
  providers: [CasesService],
  exports: [CasesService],
})
export class CasesModule {}
