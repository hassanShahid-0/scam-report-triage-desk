import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums';
import { UsersService } from './users.service';

/** Helper endpoint for the "assigned officer" dropdown on the case form. */
@ApiTags('Users')
@ApiBearerAuth()
@Roles(Role.OFFICER)
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get('officers')
  officers() {
    return this.users.listOfficers();
  }
}
