import { Controller, DefaultValuePipe, Get, ParseIntPipe, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiQuery, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums';
import { AuthUser } from '../common/types';
import { DashboardService } from './dashboard.service';

@ApiTags('Dashboard')
@ApiBearerAuth()
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  /** Scoped by role: officers get analytics, reporters get their own summary. */
  @Get('summary')
  summary(@CurrentUser() user: AuthUser) {
    return this.dashboard.summary(user);
  }

  @Roles(Role.OFFICER)
  @Get('hotspots')
  @ApiQuery({ name: 'minReports', required: false })
  @ApiQuery({ name: 'weeks', required: false })
  hotspots(
    @Query('minReports', new DefaultValuePipe(3), ParseIntPipe) minReports: number,
    @Query('weeks', new DefaultValuePipe(8), ParseIntPipe) weeks: number,
  ) {
    return this.dashboard.hotspots(
      Math.min(Math.max(minReports, 2), 50),
      Math.min(Math.max(weeks, 1), 52),
    );
  }
}
