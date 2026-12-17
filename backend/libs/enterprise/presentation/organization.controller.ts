import { Body, Controller, Get, Patch, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import {
  AuthUser,
  CurrentUser,
  PermissionsGuard,
  RequireAnyPermissions,
  RequirePermissions,
} from '@pssms/shared';
import { OrganizationService } from '../application/organization.service';
import {
  OrganizationResponseDto,
  UpdateOrganizationDto,
} from './dto/enterprise.dto';

@ApiTags('Enterprise')
@ApiBearerAuth()
@UseGuards(PermissionsGuard)
@RequireAnyPermissions('enterprise.manage', 'users.manage')
@Controller('enterprise/organization')
export class OrganizationController {
  constructor(private readonly service: OrganizationService) {}

  @Get()
  @ApiOperation({ summary: 'Get current organization (company) profile' })
  @ApiOkResponse({ type: OrganizationResponseDto })
  getMine(@CurrentUser() user: AuthUser) {
    return this.service.getMine(user);
  }

  @Patch()
  @RequirePermissions('enterprise.manage')
  @ApiOperation({
    summary: 'Update company name, TIN and contact details',
  })
  @ApiOkResponse({ type: OrganizationResponseDto })
  update(@Body() dto: UpdateOrganizationDto, @CurrentUser() user: AuthUser) {
    return this.service.update(dto, user);
  }
}
