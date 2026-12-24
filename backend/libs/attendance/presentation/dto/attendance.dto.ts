import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsIn,
  IsInt,
  IsEnum,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { AttendanceMethod, IncidentSeverity } from '@prisma/client';
import { ALERTNESS_FREQUENCY_CHOICES } from '@pssms/shared';

export class GpsDto {
  @ApiProperty() @IsNumber() latitude!: number;
  @ApiProperty() @IsNumber() longitude!: number;
  @ApiPropertyOptional() @IsOptional() @IsDateString() gpsTime?: string;
  // LINDO — horizontal accuracy in metres and where the fix came from.
  // Only `live` fixes count as a verified presence in the geofence.
  @ApiPropertyOptional() @IsOptional() @IsNumber() accuracyMeters?: number;
  @ApiPropertyOptional({ enum: ['live', 'cached', 'fallback_demo'] })
  @IsOptional()
  @IsString()
  source?: string;
}

export class ClockInDto {
  @ApiProperty() @IsString() siteId!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() shiftId?: string;
  @ApiProperty({ enum: AttendanceMethod, default: AttendanceMethod.MOBILE_GPS })
  @IsEnum(AttendanceMethod)
  method!: AttendanceMethod;

  @ApiProperty({ type: GpsDto })
  @ValidateNested()
  @Type(() => GpsDto)
  gps!: GpsDto;

  @ApiPropertyOptional({ description: 'Device-reported time (offline sync)' })
  @IsOptional()
  @IsDateString()
  deviceTime?: string;

  @ApiPropertyOptional({ description: 'Client UUID for idempotent offline sync' })
  @IsOptional()
  @IsString()
  clientEventId?: string;

  @ApiPropertyOptional({
    description: 'Alertness cadence in minutes (30/60/120/180/240)',
    enum: ALERTNESS_FREQUENCY_CHOICES,
  })
  @IsOptional()
  @IsInt()
  @IsIn(ALERTNESS_FREQUENCY_CHOICES as unknown as number[])
  frequencyMinutes?: number;
}

export class SupervisorClockInDto {
  @ApiProperty() @IsString() guardId!: string;
  @ApiProperty() @IsString() siteId!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() shiftId?: string;
  @ApiPropertyOptional({
    description: 'Supervisor note (e.g. mobile punch failure reason)',
  })
  @IsOptional()
  @IsString()
  remarks?: string;

  @ApiPropertyOptional({
    type: GpsDto,
    description: 'Optional GPS; when omitted site coordinates or 0,0 are used',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => GpsDto)
  gps?: GpsDto;

  @ApiPropertyOptional({
    description: 'Alertness cadence in minutes (30/60/120/180/240)',
    enum: ALERTNESS_FREQUENCY_CHOICES,
  })
  @IsOptional()
  @IsInt()
  @IsIn(ALERTNESS_FREQUENCY_CHOICES as unknown as number[])
  frequencyMinutes?: number;
}

export class SupervisorSelfClockInDto {
  @ApiProperty() @IsString() siteId!: string;

  @ApiPropertyOptional({ type: GpsDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => GpsDto)
  gps?: GpsDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  remarks?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  clientEventId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  deviceTime?: string;
}

export class SupervisorSelfClockOutDto {
  @ApiProperty() @IsString() siteId!: string;

  @ApiPropertyOptional({ type: GpsDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => GpsDto)
  gps?: GpsDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  remarks?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  clientEventId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  deviceTime?: string;
}

export class SupervisorAttendanceResponseDto {
  @ApiProperty() id!: string;
  @ApiProperty() userId!: string;
  @ApiPropertyOptional() employeeId?: string | null;
  @ApiPropertyOptional() fullName?: string | null;
  @ApiProperty() siteId!: string;
  @ApiPropertyOptional() siteCode?: string | null;
  @ApiPropertyOptional() siteName?: string | null;
  @ApiProperty() clockInAt!: Date;
  @ApiPropertyOptional() clockOutAt?: Date | null;
  @ApiPropertyOptional() clockInGeofence?: string | null;
  @ApiPropertyOptional() clockInDistanceM?: number | null;
  @ApiPropertyOptional() clockOutGeofence?: string | null;
  @ApiPropertyOptional() clockOutDistanceM?: number | null;
  @ApiPropertyOptional() remarks?: string | null;
  @ApiPropertyOptional() duplicate?: boolean;
}

export class SupervisorDutySiteDto {
  @ApiProperty() id!: string;
  @ApiProperty() code!: string;
  @ApiProperty() name!: string;
  @ApiPropertyOptional() latitude?: number | null;
  @ApiPropertyOptional() longitude?: number | null;
  @ApiProperty() geofenceRadiusM!: number;
  @ApiPropertyOptional() openAttendanceId?: string | null;
  @ApiPropertyOptional() clockInAt?: Date | null;
  @ApiProperty() todayVisits!: number;
  // Supervisor multi-site spec — additive. True only for a DIRECT
  // UserSiteAccess grant; access inherited via a branch grant is false.
  @ApiProperty({
    description:
      'True when the caller holds a direct UserSiteAccess grant for this site (branch-derived access does not count)',
  })
  dedicated!: boolean;
}

/** Supervisor multi-site spec — additive: one entry per UserBranchAccess grant. */
export class SupervisorBranchScopeDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty({
    type: [String],
    description:
      'ACTIVE site ids of this branch in the caller organization (mirrors the auth branch→site expansion)',
  })
  siteIds!: string[];
}

export class SupervisorMySitesResponseDto {
  @ApiProperty({ type: [SupervisorDutySiteDto] })
  sites!: SupervisorDutySiteDto[];
  @ApiProperty({
    type: [SupervisorBranchScopeDto],
    description:
      'The caller UserBranchAccess grants, each expanded to that branch ACTIVE site ids in the caller organization',
  })
  branchScope!: SupervisorBranchScopeDto[];
}

export class ClockOutDto {
  @ApiProperty() @IsString() attendanceId!: string;
  @ApiProperty({ enum: AttendanceMethod })
  @IsEnum(AttendanceMethod)
  method!: AttendanceMethod;

  @ApiProperty({ type: GpsDto })
  @ValidateNested()
  @Type(() => GpsDto)
  gps!: GpsDto;

  @ApiPropertyOptional() @IsOptional() @IsDateString() deviceTime?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() clientEventId?: string;
}

export class AttendanceResponseDto {
  @ApiProperty() id!: string;
  @ApiProperty() guardId!: string;
  @ApiProperty() siteId!: string;
  @ApiProperty() clockInAt!: Date;
  @ApiPropertyOptional() clockOutAt?: Date | null;
  @ApiProperty() syncStatus!: string;
  @ApiPropertyOptional() geofenceVerified?: boolean;
  // LINDO — structured outcome of the punch (null when not evaluated).
  @ApiPropertyOptional({ enum: ['INSIDE', 'OUTSIDE', 'UNKNOWN'] })
  geofence?: string | null;
  @ApiPropertyOptional({ description: 'Metres from the site centre' })
  distanceM?: number | null;
  @ApiPropertyOptional({
    description:
      'Alertness checks auto-created after this clock-in (interval/random policy)',
  })
  alertnessChecksScheduled?: number;
}

export class AttendanceListItemDto {
  @ApiProperty() id!: string;
  @ApiProperty() guardId!: string;
  @ApiProperty() siteId!: string;
  @ApiPropertyOptional() shiftId?: string | null;
  @ApiProperty() clockInAt!: Date;
  @ApiPropertyOptional() clockOutAt?: Date | null;
  @ApiProperty() clockInMethod!: string;
  @ApiPropertyOptional() clockOutMethod?: string | null;
  @ApiProperty({
    description: 'True when remarks contains GEOFENCE_WARNING',
  })
  geofenceWarning!: boolean;
  // LINDO — structured clock-in geofence outcome for dashboards.
  @ApiPropertyOptional({ enum: ['INSIDE', 'OUTSIDE', 'UNKNOWN'] })
  geofence?: string | null;
  @ApiPropertyOptional({ description: 'Metres from the site centre at clock-in' })
  distanceM?: number | null;
  @ApiPropertyOptional({ description: 'GPS source of the clock-in fix' })
  gpsSource?: string | null;
  @ApiProperty({
    description: 'Computed vs linked shift start; false when no shift',
  })
  isLate!: boolean;
  @ApiProperty({ description: 'Minutes after shift start; 0 when not late' })
  lateMinutes!: number;
  @ApiProperty({
    description: 'Computed vs linked shift end; false when no clock-out or shift',
  })
  isOvertime!: boolean;
  @ApiProperty({ description: 'Minutes after shift end; 0 when none' })
  overtimeMinutes!: number;
  @ApiProperty() supervisorApproved!: boolean;
  @ApiPropertyOptional() remarks?: string | null;
  @ApiProperty() syncStatus!: string;
}

/** LINDO — one row per guard currently on duty (supervisor/ops view). */
export class LiveLocationItemDto {
  @ApiProperty() attendanceId!: string;
  @ApiProperty() guardId!: string;
  @ApiPropertyOptional() employeeNumber?: string | null;
  @ApiPropertyOptional() guardName?: string | null;
  @ApiProperty() siteId!: string;
  @ApiPropertyOptional() siteCode?: string | null;
  @ApiPropertyOptional() siteName?: string | null;
  @ApiProperty() clockInAt!: Date;
  @ApiPropertyOptional({ description: 'Last ping or clock-in time' })
  lastSeenAt?: Date | null;
  @ApiPropertyOptional() latitude?: number | null;
  @ApiPropertyOptional() longitude?: number | null;
  @ApiPropertyOptional() distanceM?: number | null;
  @ApiPropertyOptional({ enum: ['INSIDE', 'OUTSIDE', 'UNKNOWN'] })
  geofence?: string | null;
  @ApiPropertyOptional() gpsSource?: string | null;
  @ApiProperty({ description: 'No fix for more than 30 minutes' })
  stale!: boolean;
}

export class GuardDutySiteDto {
  @ApiProperty() id!: string;
  @ApiProperty() code!: string;
  @ApiProperty() name!: string;
  // LINDO — lets the app evaluate the geofence before it submits a punch.
  @ApiPropertyOptional() latitude?: number | null;
  @ApiPropertyOptional() longitude?: number | null;
  @ApiProperty() geofenceRadiusM!: number;
}

export class GuardDutyShiftDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty() startAt!: Date;
  @ApiProperty() endAt!: Date;
  @ApiProperty() status!: string;
  @ApiPropertyOptional() supervisorId?: string | null;
  @ApiPropertyOptional() supervisorName?: string | null;
}

export class GuardDutyResponseDto {
  @ApiProperty() guardId!: string;
  @ApiProperty() employeeNumber!: string;
  @ApiPropertyOptional() fullName?: string | null;
  @ApiPropertyOptional({ type: GuardDutySiteDto })
  site?: GuardDutySiteDto | null;
  @ApiPropertyOptional({ type: GuardDutyShiftDto })
  shift?: GuardDutyShiftDto | null;
  @ApiPropertyOptional() deploymentId?: string | null;
  @ApiProperty() note!: string;
}

export class CreateGuardEmergencyDto {
  @ApiPropertyOptional() @IsOptional() @IsString() siteId?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  message?: string;
  @ApiPropertyOptional({ type: GpsDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => GpsDto)
  gps?: GpsDto;
}

export class FieldAlertResponseDto {
  @ApiProperty() id!: string;
  @ApiProperty() organizationId!: string;
  @ApiProperty() siteId!: string;
  @ApiPropertyOptional() guardId?: string | null;
  @ApiProperty() alertType!: string;
  @ApiProperty() severity!: string;
  @ApiProperty() message!: string;
  @ApiProperty() acknowledged!: boolean;
  @ApiPropertyOptional() acknowledgedBy?: string | null;
  @ApiProperty({
    description: 'AL1 escalation stage (SUPERVISOR→FIELD→BOM→CONTROL)',
    default: 'SUPERVISOR',
  })
  escalationStage!: string;
  @ApiPropertyOptional() escalatedAt?: Date | null;
  @ApiPropertyOptional() escalatedBy?: string | null;
  @ApiProperty() createdAt!: Date;
}

export class ConfirmAlertnessDto {
  @ApiProperty() @IsString() alertnessCheckId!: string;
  @ApiProperty({ enum: AttendanceMethod })
  @IsEnum(AttendanceMethod)
  method!: AttendanceMethod;

  @ApiProperty({ type: GpsDto })
  @ValidateNested()
  @Type(() => GpsDto)
  gps!: GpsDto;

  @ApiPropertyOptional() @IsOptional() @IsDateString() deviceTime?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() clientEventId?: string;
}

export class ScheduleAlertnessDto {
  @ApiProperty() @IsString() guardId!: string;
  @ApiProperty() @IsString() siteId!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() shiftId?: string;
  /** Required only when frequencyMinutes is not given. */
  @ApiPropertyOptional() @IsOptional() @IsDateString() scheduledAt?: string;
  @ApiPropertyOptional({
    description: 'Alertness cadence in minutes (30/60/120/180/240)',
    enum: ALERTNESS_FREQUENCY_CHOICES,
  })
  @IsOptional()
  @IsInt()
  @IsIn(ALERTNESS_FREQUENCY_CHOICES as unknown as number[])
  frequencyMinutes?: number;
}

/** Module 10-B — optional supervisor note when marking missed. */
export class MarkAlertnessMissedDto {
  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  supervisorRemarks?: string;
}

export class PatrolScanDto {
  @ApiProperty() @IsString() siteId!: string;
  @ApiProperty() @IsString() checkpointId!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() routeId?: string;
  @ApiProperty({ enum: AttendanceMethod })
  @IsEnum(AttendanceMethod)
  method!: AttendanceMethod;

  @ApiProperty({ type: GpsDto })
  @ValidateNested()
  @Type(() => GpsDto)
  gps!: GpsDto;

  @ApiPropertyOptional() @IsOptional() @IsDateString() deviceTime?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() clientEventId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() qrOrNfcCode?: string;
}

/** Module 20-A — guard-reported issue while executing a patrol route. */
export class PatrolIssueDto {
  @ApiProperty() @IsString() siteId!: string;
  @ApiProperty() @IsString() routeId!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() checkpointId?: string;

  @ApiProperty({ example: 'Broken perimeter light' })
  @IsString()
  @MaxLength(160)
  title!: string;

  @ApiProperty({ example: 'Light near the north fence is not working.' })
  @IsString()
  @MaxLength(2000)
  description!: string;

  @ApiProperty({ enum: IncidentSeverity, default: IncidentSeverity.MEDIUM })
  @IsEnum(IncidentSeverity)
  severity!: IncidentSeverity;

  @ApiProperty({ type: GpsDto })
  @ValidateNested()
  @Type(() => GpsDto)
  gps!: GpsDto;

  @ApiPropertyOptional() @IsOptional() @IsDateString() deviceTime?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() clientEventId?: string;
}

export class FieldSyncEventDto {
  @ApiProperty({ example: 'CLOCK_IN' })
  @IsString()
  type!: string;

  @ApiProperty({ description: 'Client-generated UUID for idempotency' })
  @IsString()
  clientEventId!: string;

  @ApiProperty() @IsDateString() deviceTime!: string;

  /** Event body (siteId, gps, …). Must have a class-validator decorator for whitelist. */
  @ApiProperty({ type: 'object', additionalProperties: true })
  @IsObject()
  payload!: Record<string, unknown>;
}

export class FieldSyncBatchDto {
  // Review 2026-11-25 (HIGH): a batch is processed inside ONE 30s request
  // transaction, so an unbounded backlog could never drain. Cap it; the app
  // sends chunks of 50 and retries what is left.
  @ApiProperty({ type: [FieldSyncEventDto], maximum: 200 })
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => FieldSyncEventDto)
  events!: FieldSyncEventDto[];
}

export class FieldSyncResultDto {
  @ApiProperty() clientEventId!: string;
  @ApiProperty() status!: 'ACCEPTED' | 'DUPLICATE' | 'REJECTED';
  @ApiPropertyOptional() serverId?: string;
  @ApiPropertyOptional() message?: string;
}
