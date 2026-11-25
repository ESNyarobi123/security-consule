import { Body, Controller, Post } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AuthUser, CurrentUser } from '@pssms/shared';
import { FieldSyncService } from '../application/field-sync.service';
import {
  FieldSyncBatchDto,
  FieldSyncResultDto,
} from './dto/attendance.dto';

@ApiTags('Field Sync')
@ApiBearerAuth()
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
