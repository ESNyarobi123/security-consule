import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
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
import { OccurrenceService } from '../application/occurrence.service';
import {
  CorrectOccurrenceDto,
  CreateOccurrenceDto,
  EobCategoryOptionDto,
  OccurrenceHistoryVersionDto,
  OccurrenceResponseDto,
  UpdateOccurrenceDto,
} from './dto/occurrence.dto';

@ApiTags('Occurrence Book')
@ApiBearerAuth()
@UseGuards(PermissionsGuard)
@Controller('occurrence-book')
export class OccurrenceController {
  constructor(private readonly service: OccurrenceService) {}

  @Post()
  // Marekebisho #2 — `inspection.report` lets CEO/CMD and other inspecting
  // officers file without the broad operations.manage capability.
  @RequireAnyPermissions('operations.manage', 'attendance.manage', 'inspection.report')
  @ApiOperation({
    summary: 'Create occurrence book entry (append-only)',
    description: 'Original entries are never edited — use correct endpoint.',
  })
  @ApiCreatedResponse({ type: OccurrenceResponseDto })
  create(@Body() dto: CreateOccurrenceDto, @CurrentUser() user: AuthUser) {
    return this.service.create(dto, user);
  }

  @Post(':id/correct')
  @RequireAnyPermissions('operations.manage', 'attendance.manage')
  @ApiOperation({
    summary: 'Create corrected version (reason required; append-only)',
  })
  @ApiCreatedResponse({ type: OccurrenceResponseDto })
  correct(
    @Param('id') id: string,
    @Body() dto: CorrectOccurrenceDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.correct(id, dto, user);
  }

  @Post(':id/approve')
  @RequirePermissions('operations.manage')
  @ApiOperation({
    summary: 'Second-person approve current entry (recorder ≠ approver)',
    description:
      'Sets approvedBy on the current version. Originals and corrections are both approvable. Creator/corrector cannot self-approve.',
  })
  @ApiCreatedResponse({ type: OccurrenceResponseDto })
  approve(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.service.approve(id, user);
  }

  @Patch(':id')
  @RequireAnyPermissions('operations.manage', 'attendance.manage')
  @ApiOperation({
    summary: 'Edit current occurrence entry (category, description, time)',
  })
  @ApiOkResponse({ type: OccurrenceResponseDto })
  update(
    @Param('id') id: string,
    @Body() dto: UpdateOccurrenceDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.update(id, dto, user);
  }

  @Delete(':id')
  @RequireAnyPermissions('operations.manage', 'attendance.manage')
  @ApiOperation({ summary: 'Delete occurrence entry and its correction chain' })
  @ApiOkResponse({ description: 'Deleted' })
  remove(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.service.remove(id, user);
  }

  @Get('category-options')
  @RequireAnyPermissions('operations.manage', 'attendance.manage')
  @ApiOperation({
    summary: 'EOB event category catalog (design §30 taxonomy)',
  })
  @ApiOkResponse({ type: [EobCategoryOptionDto] })
  categoryOptions() {
    return this.service.categoryOptions();
  }

  @Get()
  @RequireAnyPermissions('operations.manage', 'attendance.manage')
  @ApiOperation({
    summary: 'List current occurrence entries (site- or self-scoped)',
  })
  @ApiQuery({ name: 'siteId', required: false })
  @ApiOkResponse({ type: [OccurrenceResponseDto] })
  list(@CurrentUser() user: AuthUser, @Query('siteId') siteId?: string) {
    return this.service.list(user.organizationId, user, siteId);
  }

  @Get(':id/history')
  @RequireAnyPermissions('operations.manage', 'attendance.manage')
  @ApiOperation({
    summary: 'Version lineage for an occurrence entry',
    description:
      'Accepts any id in the chain (current or superseded). Returns root→current ordered by version asc.',
  })
  @ApiOkResponse({ type: [OccurrenceHistoryVersionDto] })
  history(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.service.history(id, user);
  }
}
