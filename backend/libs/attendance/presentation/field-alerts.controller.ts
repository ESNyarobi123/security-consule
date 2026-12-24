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
} from '@pssms/shared';
import { FieldAlertsService } from '../application/field-alerts.service';
import {
  CreateGuardEmergencyDto,
  FieldAlertResponseDto,
} from './dto/attendance.dto';
import { FIELD_ALERT_ESCALATION_STAGES } from '../domain/field-alert.constants';

@ApiTags('Field Alerts')
@ApiBearerAuth()
@UseGuards(PermissionsGuard)
@RequireAnyPermissions('operations.manage', 'attendance.manage')
@Controller('attendance/field-alerts')
export class FieldAlertsController {
  constructor(private readonly service: FieldAlertsService) {}

  @Get()
  @ApiOperation({ summary: 'List field alerts (HIGH severity first)' })
  @ApiQuery({
    name: 'siteId',
    required: false,
    description:
      "Single site filter (must be inside the caller's site allowlist). Clamps the page to the 100 most recent alerts.",
  })
  @ApiQuery({
    name: 'siteIds',
    required: false,
    description:
      "Comma-separated site ids — narrows the listing to these sites, intersected with the caller's site allowlist (can only narrow, never expand; org-wide callers just filter). Ignored when siteId is given. Page size: up to 500 most recent alerts when no siteId is given (allowlist-wide clamp); a siteId clamp of 100 applies otherwise.",
  })
  @ApiQuery({
    name: 'acknowledged',
    required: false,
    enum: ['true', 'false'],
  })
  @ApiQuery({
    name: 'escalationStage',
    required: false,
    enum: FIELD_ALERT_ESCALATION_STAGES,
  })
  @ApiOkResponse({ type: [FieldAlertResponseDto] })
  list(
    @CurrentUser() user: AuthUser,
    @Query('siteId') siteId?: string,
    @Query('siteIds') siteIds?: string,
    @Query('acknowledged') acknowledged?: string,
    @Query('escalationStage') escalationStage?: string,
  ) {
    const acked =
      acknowledged === 'true'
        ? true
        : acknowledged === 'false'
          ? false
          : undefined;
    const stage =
      escalationStage &&
      (FIELD_ALERT_ESCALATION_STAGES as readonly string[]).includes(
        escalationStage,
      )
        ? (escalationStage as (typeof FIELD_ALERT_ESCALATION_STAGES)[number])
        : undefined;
    const parsedSiteIds = (siteIds ?? '')
      .split(',')
      .map((id) => id.trim())
      .filter((id) => id.length > 0);
    return this.service.list(
      user.organizationId,
      user,
      siteId,
      acked,
      stage,
      parsedSiteIds,
    );
  }

  @Post()
  @ApiOperation({
    summary:
      'Guard emergency FieldAlert (HIGH → SUPERVISOR). Creator cannot ack this row.',
  })
  @ApiCreatedResponse({ type: FieldAlertResponseDto })
  raiseEmergency(
    @Body() dto: CreateGuardEmergencyDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.raiseGuardEmergency(dto, user);
  }

  @Post(':id/escalate')
  @ApiOperation({
    summary:
      'Advance field-alert escalation (SUPERVISOR→FIELD→BOM→CONTROL; stage-gated: Supervisor / Field Officer / BOM+)',
  })
  @ApiOkResponse({ type: FieldAlertResponseDto })
  escalate(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.service.escalate(id, user);
  }

  @Post(':id/acknowledge')
  @ApiOperation({ summary: 'Acknowledge a field alert (idempotent)' })
  @ApiOkResponse({ type: FieldAlertResponseDto })
  acknowledge(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.service.acknowledge(id, user);
  }
}
