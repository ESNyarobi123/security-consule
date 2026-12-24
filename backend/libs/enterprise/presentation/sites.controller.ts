import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import {
  AuthUser,
  CurrentUser,
  PermissionsGuard,
  RequireAnyPermissions,
} from '@pssms/shared';
import { SitesService } from '../application/sites.service';
import {
  CreateSiteDto,
  SiteResponseDto,
  UpdateSiteDto,
  UpdateSiteGeofenceDto,
} from './dto/enterprise.dto';

@ApiTags('Enterprise')
@ApiBearerAuth()
@UseGuards(PermissionsGuard)
@RequireAnyPermissions('enterprise.manage', 'operations.manage')
@Controller('enterprise/sites')
export class SitesController {
  constructor(private readonly service: SitesService) {}

  @Post()
  @ApiOperation({ summary: 'Create site (customer location / facility)' })
  @ApiCreatedResponse({ type: SiteResponseDto })
  create(@Body() dto: CreateSiteDto, @CurrentUser() user: AuthUser) {
    return this.service.create(dto, user);
  }

  @Get()
  @ApiOperation({ summary: 'List sites' })
  @ApiOkResponse({ type: [SiteResponseDto] })
  list(@CurrentUser() user: AuthUser) {
    return this.service.list(user.organizationId, user);
  }

  @Patch(':id')
  @ApiOperation({
    summary: 'Update site (code, name, customer, address, status, LINDO pin and radius)',
  })
  @ApiOkResponse({ type: SiteResponseDto })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSiteDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.update(id, dto, user);
  }

  /**
   * Supervisor multi-site spec — narrow geofence-only PATCH. Same guards as
   * the full PATCH; the body accepts only the LINDO pin + radius.
   */
  @Patch(':id/geofence')
  @ApiOperation({
    summary:
      'Update site geofence only — pin (latitude + longitude) and optional radius',
  })
  @ApiOkResponse({ type: SiteResponseDto })
  updateGeofence(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSiteGeofenceDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.updateGeofence(id, dto, user);
  }

  @Delete(':id')
  @ApiOperation({
    summary: 'Delete site with no deployments, shifts, attendance or contract links',
  })
  @ApiOkResponse({ description: 'Deleted' })
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.remove(id, user);
  }
}
