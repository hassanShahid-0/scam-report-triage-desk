import { Body, Controller, Param, ParseUUIDPipe, Patch } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CasesService } from '../cases/cases.service';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums';
import { AuthUser } from '../common/types';
import { UpdateActionDto } from './dto/action.dto';

@ApiTags('Actions')
@ApiBearerAuth()
@Roles(Role.OFFICER)
@Controller('actions')
export class ActionsController {
  constructor(private readonly cases: CasesService) {}

  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateActionDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.cases.updateAction(id, dto, user);
  }
}
