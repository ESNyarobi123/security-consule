import { Body, Controller, Delete, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import {
  AuthUser,
  CurrentUser,
  PermissionsGuard,
  RequirePermissions,
} from '@pssms/shared';
import { ShiftsService } from '../application/shifts.service';
import {
  SiteReliefDto,
  CreateShiftDto,
  GenerateMonthRosterDto,
  MonthRosterResultDto,
  ReplaceShiftAssignmentDto,
  ShiftResponseDto,
  UpdateShiftDto,
} from './dto/operations.dto';

@ApiTags('Operations')
@ApiBearerAuth()
@UseGuards(PermissionsGuard)
@RequirePermissions('operations.manage')
@Controller('operations/shifts')
export class ShiftsController {
  constructor(private readonly service: ShiftsService) {}

  @Get('relief/:siteId')
  relief(@Param('siteId') siteId: string, @CurrentUser() user: AuthUser) {
    return this.service.relief(siteId, user);
  }

  @Post('relief/:siteId')
  saveRelief(@Param('siteId') siteId: string, @Body() dto: SiteReliefDto, @CurrentUser() user: AuthUser) {
    return this.service.relief(siteId, user, dto.guardIds);
  }

  @Post()
  @ApiOperation({ summary: 'Create shift with guard assignments' })
  @ApiCreatedResponse({ type: ShiftResponseDto })
  create(@Body() dto: CreateShiftDto, @CurrentUser() user: AuthUser) {
    return this.service.create(dto, user);
  }

  @Post('month')
  @ApiOperation({
    summary: 'Generate a month roster (one shift per supplied day window)',
  })
  @ApiCreatedResponse({ type: MonthRosterResultDto })
  generateMonth(
    @Body() dto: GenerateMonthRosterDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.generateMonth(dto, user);
  }

  @Get('shiftable-staff')
  @ApiOperation({
    summary: 'Staff who may be rostered (excluded roles filtered out)',
  })
  listShiftableStaff(@CurrentUser() user: AuthUser) {
    return this.service.listShiftableStaff(user);
  }

  @Get()
  @ApiOperation({ summary: 'List shifts' })
  @ApiQuery({ name: 'siteId', required: false })
  @ApiOkResponse({ type: [ShiftResponseDto] })
  list(@CurrentUser() user: AuthUser, @Query('siteId') siteId?: string) {
    return this.service.list(user.organizationId, user, siteId);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update shift window, name, instructions or alerts' })
  @ApiOkResponse({ type: ShiftResponseDto })
  update(
    @Param('id') id: string,
    @Body() dto: UpdateShiftDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.update(id, dto, user);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete shift (cascades its assignments)' })
  @ApiOkResponse({ description: 'Deleted' })
  remove(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.service.remove(id, user);
  }

  @Post(':id/assignments/:assignmentId/confirm')
  @ApiOperation({
    summary:
      'Confirm a guard is on this shift (assigned guard cannot confirm themselves)',
  })
  @ApiOkResponse({ type: ShiftResponseDto })
  confirmAssignment(
    @Param('id') id: string,
    @Param('assignmentId') assignmentId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.confirmAssignment(id, assignmentId, user);
  }

  @Post(':id/assignments/:assignmentId/replace')
  @ApiOperation({
    summary:
      'Replace a guard on this shift (outgoing guard cannot process their own replace)',
  })
  @ApiOkResponse({ type: ShiftResponseDto })
  replaceAssignment(
    @Param('id') id: string,
    @Param('assignmentId') assignmentId: string,
    @Body() dto: ReplaceShiftAssignmentDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.replaceAssignment(id, assignmentId, dto, user);
  }
}
