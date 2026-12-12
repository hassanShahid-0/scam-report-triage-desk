import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CreateActionDto } from '../actions/dto/action.dto';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums';
import { AuthUser } from '../common/types';
import { CasesService } from './cases.service';
import { CaseQueryDto, CreateCaseDto, LinkReportDto, UpdateCaseDto } from './dto/case.dto';

/** Every case route is officer-only; a reporter gets 403 before the handler runs. */
@ApiTags('Cases')
@ApiBearerAuth()
@Roles(Role.OFFICER)
@Controller('cases')
export class CasesController {
  constructor(private readonly cases: CasesService) {}

  @Post()
  create(@Body() dto: CreateCaseDto, @CurrentUser() user: AuthUser) {
    return this.cases.create(dto, user);
  }

  @Get()
  findAll(@Query() query: CaseQueryDto) {
    return this.cases.findAll(query);
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.cases.findOne(id);
  }

  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCaseDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.cases.update(id, dto, user);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ): Promise<void> {
    await this.cases.remove(id, user);
  }

  @Post(':id/reports')
  @HttpCode(HttpStatus.OK)
  link(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: LinkReportDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.cases.linkReport(id, dto.reportId, user);
  }

  @Delete(':id/reports/:reportId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async unlink(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('reportId', ParseUUIDPipe) reportId: string,
    @CurrentUser() user: AuthUser,
  ): Promise<void> {
    await this.cases.unlinkReport(id, reportId, user);
  }

  @Post(':id/actions')
  addAction(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateActionDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.cases.addAction(id, dto, user);
  }
}
