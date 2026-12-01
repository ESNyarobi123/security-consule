import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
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
import { OffDaysService } from '../application/off-days.service';
import {
  BulkOffDayResultDto,
  OffDayResponseDto,
  SetOffDaysBulkDto,
  SetOffDaysDto,
} from './dto/operations.dto';

@ApiTags('Operations')
@ApiBearerAuth()
@UseGuards(PermissionsGuard)
@RequirePermissions('operations.manage')
@Controller('operations/off-days')
export class OffDaysController {
  constructor(private readonly service: OffDaysService) {}

  @Get()
  @ApiOperation({
    summary: 'List a guard month off days (Marekebisho #5)',
  })
  @ApiQuery({ name: 'month', required: true, example: '2026-12' })
  @ApiQuery({ name: 'guardId', required: false })
  @ApiOkResponse({ type: [OffDayResponseDto] })
  list(
    @CurrentUser() user: AuthUser,
    @Query('month') month: string,
    @Query('guardId') guardId?: string,
  ) {
    return this.service.list(user, month, guardId);
  }

  @Post()
  @ApiOperation({
    summary: 'Replace a guard off days for one month (max 4)',
  })
  @ApiOkResponse({ type: [OffDayResponseDto] })
  setMonth(@Body() dto: SetOffDaysDto, @CurrentUser() user: AuthUser) {
    return this.service.setMonth(dto, user);
  }

  @Post('bulk')
  @ApiOperation({
    summary: 'Apply the same off days to several guards (max 4 each)',
  })
  @ApiOkResponse({ type: [BulkOffDayResultDto] })
  setMonthBulk(
    @Body() dto: SetOffDaysBulkDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.setMonthBulk(dto, user);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Remove a single off day' })
  remove(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.service.remove(id, user);
  }
}
