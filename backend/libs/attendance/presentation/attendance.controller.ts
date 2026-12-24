import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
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
  RequireAnyPermissions,
  RequirePermissions,
} from '@pssms/shared';
import { AttendanceService } from '../application/attendance.service';
import {
  AttendanceListItemDto,
  AttendanceResponseDto,
  ClockInDto,
  ClockOutDto,
  GuardDutyResponseDto,
  LiveLocationItemDto,
  SupervisorAttendanceResponseDto,
  SupervisorClockInDto,
  SupervisorMySitesResponseDto,
  SupervisorSelfClockInDto,
  SupervisorSelfClockOutDto,
} from './dto/attendance.dto';

@ApiTags('Attendance')
@ApiBearerAuth()
@UseGuards(PermissionsGuard)
@Controller('attendance')
export class AttendanceController {
  constructor(private readonly service: AttendanceService) {}

  @Post('clock-in')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('attendance.manage')
  @ApiOperation({
    summary: 'Guard clock-in with GPS verification',
    description:
      'Records server_received_time and device_time. Geofence validated against site coordinates. Supports offline sync via clientEventId. Self-scoped: service resolves the caller\'s own guard profile.',
  })
  @ApiCreatedResponse({ type: AttendanceResponseDto })
  clockIn(@Body() dto: ClockInDto, @CurrentUser() user: AuthUser) {
    return this.service.clockIn(dto, user);
  }

  @Post('clock-out')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('attendance.manage')
  @ApiOperation({ summary: 'Guard clock-out' })
  @ApiOkResponse({ type: AttendanceResponseDto })
  clockOut(@Body() dto: ClockOutDto, @CurrentUser() user: AuthUser) {
    return this.service.clockOut(dto, user);
  }

  @Get('me/duty')
  @RequireAnyPermissions('attendance.manage', 'operations.manage')
  @ApiOperation({
    summary:
      'My assigned site + current/next shift (Guard Mobile — no staff roster)',
  })
  @ApiOkResponse({ type: GuardDutyResponseDto })
  myDuty(@CurrentUser() user: AuthUser) {
    return this.service.getMyDuty(user);
  }

  @Post('supervisor-clock-in')
  @RequireAnyPermissions('operations.manage', 'attendance.manage')
  @ApiOperation({
    summary: 'Supervisor manual clock-in for a guard',
    description:
      'Records SUPERVISOR method when mobile punch fails. Rejects open attendance duplicate (409). Auto-schedules alertness like guard clock-in.',
  })
  @ApiCreatedResponse({ type: AttendanceResponseDto })
  supervisorClockIn(
    @Body() dto: SupervisorClockInDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.supervisorClockIn(dto, user);
  }

  @Post(':id/approve')
  @RequireAnyPermissions('operations.manage', 'attendance.manage')
  @ApiOperation({
    summary: 'Supervisor approve guard attendance',
    description:
      'Idempotent if already approved. Returns 403 CREATOR_CANNOT_APPROVE when the actor is the guard on the record.',
  })
  @ApiOkResponse({ type: AttendanceListItemDto })
  approve(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.service.approve(id, user);
  }

  /**
   * Supervisor / field officer self clock-in/out at any assigned site —
   * visiting multiple sites per shift is supported (one open visit per site).
   */
  @Post('supervisor/clock-in')
  @RequireAnyPermissions('operations.manage', 'attendance.manage')
  @ApiOperation({
    summary: 'Supervisor self clock-in at an assigned site (geofenced)',
    description:
      'Records a supervisor visit for the signed-in staff user. One open visit per site; returns the existing row with duplicate=true if already clocked in.',
  })
  @ApiCreatedResponse({ type: SupervisorAttendanceResponseDto })
  supervisorSelfClockIn(
    @Body() dto: SupervisorSelfClockInDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.supervisorSelfClockIn(dto, user);
  }

  @Post('supervisor/clock-out')
  @RequireAnyPermissions('operations.manage', 'attendance.manage')
  @ApiOperation({
    summary: 'Supervisor self clock-out at an assigned site (geofenced)',
  })
  @ApiOkResponse({ type: SupervisorAttendanceResponseDto })
  supervisorSelfClockOut(
    @Body() dto: SupervisorSelfClockOutDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.supervisorSelfClockOut(dto, user);
  }

  @Get('supervisor/me')
  @RequireAnyPermissions('operations.manage', 'attendance.manage')
  @ApiOperation({
    summary:
      'Sites assigned to the supervisor plus open visit state and today visit count',
  })
  @ApiOkResponse({ type: SupervisorMySitesResponseDto })
  mySupervisorSites(@CurrentUser() user: AuthUser) {
    return this.service.listMySupervisorSites(user);
  }

  @Get('supervisor-visits')
  @RequireAnyPermissions('operations.manage', 'attendance.manage')
  @ApiOperation({
    summary: 'Supervisor site visit records (attendance board)',
  })
  @ApiQuery({ name: 'siteId', required: false })
  @ApiOkResponse({ type: [SupervisorAttendanceResponseDto] })
  supervisorVisits(
    @CurrentUser() user: AuthUser,
    @Query('siteId') siteId?: string,
  ) {
    return this.service.listSupervisorVisits(user, siteId);
  }

  /**
   * LINDO — guards currently on duty with their last known position and
   * geofence status (supervisor / branch-ops dashboards).
   */
  @Get('live-locations')
  @RequireAnyPermissions('attendance.manage', 'operations.manage')
  @ApiOperation({
    summary: 'Live guard locations + geofence status (guards on duty)',
    description:
      'One row per open attendance. Uses the latest LOCATION_PING, falling ' +
      'back to the clock-in fix. stale=true when no fix in the last 30 minutes.',
  })
  @ApiOkResponse({ type: [LiveLocationItemDto] })
  @ApiQuery({ name: 'siteId', required: false })
  liveLocations(
    @CurrentUser() user: AuthUser,
    @Query('siteId') siteId?: string,
  ) {
    return this.service.liveLocations(user, siteId);
  }

  @Get()
  @RequireAnyPermissions('operations.manage', 'attendance.manage')
  @ApiOperation({
    summary: 'List guard attendance records (org-scoped)',
    description:
      'Requires operations.manage or attendance.manage. Optional from/to filter on clockInAt (ISO).',
  })
  @ApiQuery({ name: 'siteId', required: false })
  @ApiQuery({
    name: 'supervisorApproved',
    required: false,
    enum: ['true', 'false'],
  })
  @ApiQuery({
    name: 'from',
    required: false,
    description: 'ISO datetime — clockInAt >= from',
  })
  @ApiQuery({
    name: 'to',
    required: false,
    description: 'ISO datetime — clockInAt < to',
  })
  @ApiOkResponse({ type: [AttendanceListItemDto] })
  list(
    @CurrentUser() user: AuthUser,
    @Query('siteId') siteId?: string,
    @Query('supervisorApproved') supervisorApproved?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    const approved =
      supervisorApproved === 'true'
        ? true
        : supervisorApproved === 'false'
          ? false
          : undefined;
    return this.service.list(
      user.organizationId,
      user,
      siteId,
      approved,
      from ? new Date(from) : undefined,
      to ? new Date(to) : undefined,
    );
  }
}
