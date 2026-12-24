import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
  AuthUser,
  CurrentUser,
  PermissionsGuard,
  RequirePermissions,
} from '@pssms/shared';
import { FieldSyncService } from '../application/field-sync.service';
import {
  FieldSyncBatchDto,
  FieldSyncResultDto,
} from './dto/attendance.dto';

/**
 * Guard Mobile App offline batch sync (Portal 35.6 gate: attendance.manage).
 * Each event is routed to the self/site-scoped attendance, alertness, patrol
 * or incident service — the caller can only ever act as themselves.
 */
@ApiTags('Field Sync')
@ApiBearerAuth()
@UseGuards(PermissionsGuard)
@RequirePermissions('attendance.manage')
@Controller('field/sync')
export class FieldSyncController {
  constructor(private readonly service: FieldSyncService) {}

  @Post()
  // Review 2026-11-25 (HIGH): each event opens a transaction; cap the rate a
  // single device can drive. 60 batches/min = 3000 events/min at chunk size 50.
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Offline-first batch sync (guard mobile app)',
    description:
      'Accepts queued events with clientEventId (UUID) for idempotency. Stores deviceTime + serverReceivedTime. Event types: CLOCK_IN, CLOCK_OUT, ALERTNESS_CONFIRM, PATROL_SCAN, PATROL_ISSUE.',
  })
  @ApiOkResponse({ type: [FieldSyncResultDto] })
  sync(@Body() dto: FieldSyncBatchDto, @CurrentUser() user: AuthUser) {
    return this.service.syncBatch(dto, user);
  }
}
