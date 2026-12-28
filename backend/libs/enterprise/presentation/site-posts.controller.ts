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
} from '@pssms/shared';
import { SitePostsService } from '../application/site-posts.service';
import {
  CreateSitePostDto,
  SitePostResponseDto,
  UpdateSitePostDto,
} from './dto/enterprise.dto';

@ApiTags('Enterprise')
@ApiBearerAuth()
@UseGuards(PermissionsGuard)
@RequireAnyPermissions('enterprise.manage', 'operations.manage')
@Controller('enterprise/site-posts')
export class SitePostsController {
  constructor(private readonly service: SitePostsService) {}

  @Post()
  @ApiOperation({ summary: 'Create a guard duty post on a site' })
  @ApiCreatedResponse({ type: SitePostResponseDto })
  create(@Body() dto: CreateSitePostDto, @CurrentUser() user: AuthUser) {
    return this.service.create(dto, user);
  }

  @Get()
  @ApiOperation({ summary: 'List guard duty posts (inside sites, not gates)' })
  @ApiQuery({ name: 'siteId', required: false })
  @ApiQuery({
    name: 'active',
    required: false,
    description: 'true|false — omit for all statuses',
  })
  @ApiOkResponse({ type: [SitePostResponseDto] })
  list(
    @CurrentUser() user: AuthUser,
    @Query('siteId') siteId?: string,
    @Query('active') active?: string,
  ) {
    let activeFilter: boolean | undefined;
    if (active === 'true') activeFilter = true;
    else if (active === 'false') activeFilter = false;
    return this.service.list(
      user.organizationId,
      user,
      siteId,
      activeFilter,
    );
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a site post code/name/description/active' })
  @ApiOkResponse({ type: SitePostResponseDto })
  update(
    @Param('id') id: string,
    @Body() dto: UpdateSitePostDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.update(id, dto, user);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a site post (detaches deployments)' })
  @ApiOkResponse({ description: 'Deleted' })
  remove(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.service.remove(id, user);
  }
}
