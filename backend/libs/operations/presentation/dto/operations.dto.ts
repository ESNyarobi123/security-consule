import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { ShiftStatus } from '@prisma/client';

import { ALERTNESS_FREQUENCY_CHOICES } from '../../application/shift-policy';

export { ALERTNESS_FREQUENCY_CHOICES };

export class CreateShiftDto {
  @ApiProperty() @IsString() siteId!: string;
  @ApiProperty({ example: 'Night Shift A' }) @IsString() name!: string;
  @ApiProperty() @IsDateString() startAt!: string;
  @ApiProperty() @IsDateString() endAt!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() instructions?: string;
  @ApiProperty({
    type: [String],
    description: 'Guard profile IDs (guards and staff together must not be empty)',
  })
  @IsArray()
  @IsString({ each: true })
  guardIds!: string[];

  @ApiPropertyOptional({
    type: [String],
    description:
      'Employee IDs for non-guard staff. Roles excluded from rostering are rejected.',
  })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  employeeIds?: string[];

  @ApiPropertyOptional() @IsOptional() @IsString() supervisorId?: string;

  @ApiPropertyOptional({
    description: 'Alertness cadence for this shift, in minutes',
    enum: ALERTNESS_FREQUENCY_CHOICES,
  })
  @IsOptional()
  @IsInt()
  @IsIn(ALERTNESS_FREQUENCY_CHOICES as unknown as number[])
  alertnessFrequencyMinutes?: number;

  @ApiPropertyOptional({
    description:
      'JavaScript getTimezoneOffset() for the shift start; used to compare off-day calendar dates',
  })
  @IsOptional()
  @IsInt()
  @Min(-720)
  @Max(840)
  utcOffsetMinutes?: number;
}

export class UpdateShiftDto {
  @ApiPropertyOptional() @IsOptional() @IsString() name?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() startAt?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() endAt?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() instructions?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() supervisorId?: string;
  @ApiPropertyOptional({ enum: ShiftStatus })
  @IsOptional()
  @IsEnum(ShiftStatus)
  status?: ShiftStatus;
  @ApiPropertyOptional({
    description: 'Alertness cadence for this shift, in minutes',
    enum: ALERTNESS_FREQUENCY_CHOICES,
  })
  @IsOptional()
  @IsInt()
  @IsIn(ALERTNESS_FREQUENCY_CHOICES as unknown as number[])
  alertnessFrequencyMinutes?: number;
}

/** One generated shift window in a month roster. */
export class MonthRosterWindowDto {
  @ApiPropertyOptional({ description: 'Use one of the selected guards for this date' })
  @IsOptional() @IsString()
  primaryGuardId?: string;

  @ApiProperty({
    example: '2026-12-01',
    description: 'Calendar date this shift starts (YYYY-MM-DD)',
  })
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  date!: string;

  @ApiProperty() @IsDateString() startAt!: string;
  @ApiProperty() @IsDateString() endAt!: string;

  @ApiProperty({
    description:
      'JavaScript getTimezoneOffset() for this window; used to compare off-day calendar dates',
  })
  @IsInt()
  @Min(-720)
  @Max(840)
  utcOffsetMinutes!: number;
}

/** Generate one shift per window (month roster). */
export class GenerateMonthRosterDto {
  @ApiProperty() @IsString() siteId!: string;
  @ApiProperty({ example: 'Day Shift' }) @IsString() name!: string;
  @ApiProperty({ example: '2026-12', description: 'Calendar month YYYY-MM' })
  @IsString()
  @Matches(/^\d{4}-\d{2}$/)
  month!: string;

  @ApiProperty({
    type: [MonthRosterWindowDto],
    description: 'Windows to create; one shift per window (max 31 days).',
  })
  @IsArray()
  @ArrayMaxSize(31)
  @ValidateNested({ each: true })
  @Type(() => MonthRosterWindowDto)
  windows!: MonthRosterWindowDto[];

  @ApiProperty({ type: [String] })
  @IsArray()
  @IsString({ each: true })
  guardIds!: string[];

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  employeeIds?: string[];

  @ApiPropertyOptional() @IsOptional() @IsString() supervisorId?: string;

  @ApiPropertyOptional({
    description: 'Alertness cadence for every generated shift, in minutes',
    enum: ALERTNESS_FREQUENCY_CHOICES,
  })
  @IsOptional()
  @IsInt()
  @IsIn(ALERTNESS_FREQUENCY_CHOICES as unknown as number[])
  alertnessFrequencyMinutes?: number;

  @ApiPropertyOptional() @IsOptional() @IsString() instructions?: string;
}

export class MonthRosterDayDto {
  @ApiProperty({ example: '2026-12-01' }) date!: string;
  @ApiProperty({ enum: ['CREATED', 'SKIPPED'] })
  status!: 'CREATED' | 'SKIPPED';
  @ApiPropertyOptional() shiftId?: string;
  @ApiPropertyOptional() reason?: string;
  @ApiPropertyOptional({ type: [String] }) guardIds?: string[];
  @ApiPropertyOptional({ type: [String] }) employeeIds?: string[];
}

export class MonthRosterResultDto {
  @ApiProperty() month!: string;
  @ApiProperty() created!: number;
  @ApiProperty() skipped!: number;
  @ApiProperty({ type: [MonthRosterDayDto] })
  days!: MonthRosterDayDto[];
}

export class ShiftAssignmentDto {
  @ApiProperty() id!: string;
  @ApiPropertyOptional({ description: 'Guard profile id (null for staff)' })
  guardId?: string | null;
  @ApiPropertyOptional({ description: 'Employee id (null for guards)' })
  employeeId?: string | null;
  @ApiPropertyOptional() employeeNumber?: string | null;
  @ApiPropertyOptional() fullName?: string | null;
  @ApiProperty() status!: string;
  @ApiPropertyOptional() supervisorId?: string | null;
  @ApiProperty() assignedAt!: Date;
}

export class ShiftResponseDto {
  @ApiProperty() id!: string;
  @ApiProperty() siteId!: string;
  @ApiProperty() name!: string;
  @ApiProperty() startAt!: Date;
  @ApiProperty() endAt!: Date;
  @ApiProperty({ enum: ShiftStatus }) status!: ShiftStatus;
  @ApiPropertyOptional() durationHours?: number | null;
  @ApiPropertyOptional() alertnessFrequencyMinutes?: number | null;
  @ApiPropertyOptional() instructions?: string | null;
  @ApiPropertyOptional({ type: [ShiftAssignmentDto] })
  assignments?: ShiftAssignmentDto[];
}

/** Marekebisho #5 — replace a guard's off days for one calendar month. */
export class SetOffDaysDto {
  @ApiProperty({ description: 'Guard profile id' })
  @IsString()
  guardId!: string;

  @ApiProperty({ example: '2026-12', description: 'Calendar month YYYY-MM' })
  @IsString()
  month!: string;

  @ApiProperty({
    type: [Number],
    description: 'Days of the month (1–31). At most 4.',
  })
  @IsArray()
  @IsInt({ each: true })
  days!: number[];

  @ApiPropertyOptional() @IsOptional() @IsString() note?: string;
}

/** Apply the same off days to several guards in one request. */
export class SetOffDaysBulkDto {
  @ApiProperty({ type: [String], description: 'Guard profile IDs (max 200)' })
  @IsArray()
  @IsString({ each: true })
  guardIds!: string[];

  @ApiProperty({ example: '2026-12', description: 'Calendar month YYYY-MM' })
  @IsString()
  month!: string;

  @ApiProperty({
    type: [Number],
    description: 'Days of the month (1–31). At most 4.',
  })
  @IsArray()
  @IsInt({ each: true })
  days!: number[];

  @ApiPropertyOptional() @IsOptional() @IsString() note?: string;
}

export class BulkOffDayResultDto {
  @ApiProperty() guardId!: string;
  @ApiPropertyOptional() employeeNumber?: string | null;
  @ApiProperty({ type: [Number] }) days!: number[];
  @ApiPropertyOptional() error?: string;
}

export class OffDayResponseDto {
  @ApiProperty() id!: string;
  @ApiProperty() guardId!: string;
  @ApiPropertyOptional() employeeNumber?: string | null;
  @ApiProperty({ example: '2026-12-04' }) date!: string;
  @ApiPropertyOptional() note?: string | null;
}

export class SiteReliefDto {
  @IsArray()
  @IsString({ each: true })
  guardIds!: string[];
}

export class ReplaceShiftAssignmentDto {
  @IsOptional() @IsInt() @Min(-840) @Max(840)
  utcOffsetMinutes?: number;

  @ApiProperty({ description: 'Guard profile that takes the post' })
  @IsString()
  replacementGuardId!: string;
}

export class CreateCheckpointDto {
  @ApiProperty() @IsString() siteId!: string;
  @ApiProperty({ example: 'CP-GATE-01' }) @IsString() code!: string;
  @ApiProperty() @IsString() name!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() zone?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() qrCode?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() nfcTagId?: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() latitude?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() longitude?: number;
}

export class CheckpointResponseDto {
  @ApiProperty() id!: string;
  @ApiProperty() siteId!: string;
  @ApiPropertyOptional() siteCode?: string;
  @ApiPropertyOptional() siteName?: string;
  @ApiProperty() code!: string;
  @ApiProperty() name!: string;
  @ApiPropertyOptional() zone?: string | null;
  @ApiPropertyOptional() qrCode?: string | null;
  @ApiPropertyOptional() nfcTagId?: string | null;
  @ApiPropertyOptional() latitude?: number | null;
  @ApiPropertyOptional() longitude?: number | null;
  @ApiProperty() isActive!: boolean;
  @ApiPropertyOptional() createdAt?: Date;
}

export class CreatePatrolRouteDto {
  @ApiProperty() @IsString() siteId!: string;
  @ApiProperty({ example: 'Night perimeter loop' }) @IsString() name!: string;
  @ApiProperty({
    type: [String],
    description: 'Ordered checkpoint IDs on this site',
  })
  @IsArray()
  @IsString({ each: true })
  checkpointIds!: string[];

  @ApiPropertyOptional({
    description:
      'Minutes from local midnight when route should be COMPLETED (0–1439). Default 1380 (23:00).',
    example: 1380,
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1439)
  dueMinutesFromMidnight?: number;
}

export class PatrolRouteCheckpointDto {
  @ApiProperty() id!: string;
  @ApiProperty() code!: string;
  @ApiProperty() name!: string;
}

export class PatrolRouteResponseDto {
  @ApiProperty() id!: string;
  @ApiProperty() siteId!: string;
  @ApiPropertyOptional() siteCode?: string;
  @ApiPropertyOptional() siteName?: string;
  @ApiProperty() name!: string;
  @ApiProperty({ type: [String] }) checkpointIds!: string[];
  @ApiProperty({ type: [PatrolRouteCheckpointDto] })
  checkpoints!: PatrolRouteCheckpointDto[];
  @ApiProperty() checkpointCount!: number;
  @ApiProperty({ description: 'Distinct route checkpoints scanned today' })
  scannedToday!: number;
  @ApiProperty({
    enum: ['NOT_STARTED', 'IN_PROGRESS', 'COMPLETED'],
    description: 'Today’s coverage vs route checkpoints',
  })
  coverageStatus!: 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED';
  @ApiProperty({
    enum: ['OK', 'ON_TRACK', 'LATE', 'MISSED'],
    description:
      'OK=completed; ON_TRACK=before due; LATE=past due no alert; MISSED=FieldAlert PATROL_MISSED open',
  })
  slaStatus!: 'OK' | 'ON_TRACK' | 'LATE' | 'MISSED';
  @ApiProperty({ description: 'Minutes from midnight when route is due' })
  dueMinutesFromMidnight!: number;
  @ApiProperty() dueAt!: Date;
  @ApiPropertyOptional({
    nullable: true,
    description: 'Open PATROL_MISSED FieldAlert id for today, if any',
  })
  openPatrolAlertId?: string | null;
  @ApiProperty() isActive!: boolean;
  @ApiProperty() createdAt!: Date;
}

export class PatrolScanMissedResultDto {
  @ApiProperty() markedMissed!: number;
  @ApiProperty({ type: [String] }) routeIds!: string[];
  @ApiProperty({ type: [String] }) routeNames!: string[];
}

export class CreateDeploymentDto {
  @ApiProperty() @IsString() guardId!: string;
  @ApiProperty() @IsString() siteId!: string;
  @ApiProperty({
    description:
      'Billable contract (APPROVED|ACTIVE|EXPIRING) that covers the site via ContractSite',
  })
  @IsString()
  contractId!: string;
  @ApiProperty() @IsDateString() startDate!: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() endDate?: string;
  @ApiPropertyOptional({
    description: 'Optional guard duty post within the site (not a gate)',
    nullable: true,
  })
  @IsOptional()
  @IsString()
  postId?: string | null;
}

export class UpdateDeploymentDto {
  @ApiPropertyOptional() @IsOptional() @IsString() guardId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() siteId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() contractId?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() startDate?: string;
  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsDateString()
  endDate?: string | null;
  @ApiPropertyOptional({
    description: 'Guard duty post within the site; null clears it',
    nullable: true,
  })
  @IsOptional()
  @IsString()
  postId?: string | null;
}

export class DeploymentResponseDto {
  @ApiProperty() id!: string;
  @ApiProperty() guardId!: string;
  @ApiProperty() siteId!: string;
  @ApiPropertyOptional() postId?: string | null;
  @ApiPropertyOptional() postCode?: string | null;
  @ApiPropertyOptional() postName?: string | null;
  @ApiProperty() contractId!: string | null;
  @ApiPropertyOptional() contractNumber?: string | null;
  @ApiPropertyOptional() customerId?: string | null;
  @ApiProperty() status!: string;
  @ApiProperty() startDate!: Date;
  @ApiPropertyOptional() endDate?: Date | null;
}

export class CreateBranchPettyCashDto {
  @ApiProperty()
  @IsNumber()
  @Min(1)
  amount!: number;

  @ApiProperty()
  @IsString()
  purpose!: string;

  @ApiProperty({ example: 'TRANSPORT' })
  @IsString()
  category!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  branchId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  department?: string;
}
