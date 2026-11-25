import {
  Body,
  Controller,
  Get,
  Param,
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
import { Throttle } from '@nestjs/throttler';
import { AppointmentStatus } from '@prisma/client';
import {
  AuthUser,
  CurrentUser,
  PermissionsGuard,
  Public,
  RequireAnyPermissions,
  RequirePermissions,
  resolveCustomerScope,
} from '@pssms/shared';
import { VisitorsService } from '../application/visitors.service';
import {
  CreateVisitorAppointmentDto,
  GateExitDto,
  GateExitResponseDto,
  GateVerifyDto,
  GateVerifyResponseDto,
  IssueCodeResponseDto,
  RejectAppointmentDto,
  VisitorAppointmentResponseDto,
  VisitorEntryResponseDto,
  VisitorPublicConfigDto,
} from './dto/visitor.dto';

@ApiTags('Visitors')
@Controller('visitors')
export class VisitorsController {
  constructor(private readonly service: VisitorsService) {}

  @Get('me')
  @ApiBearerAuth()
  @UseGuards(PermissionsGuard)
  @RequireAnyPermissions('visitors.self', 'consultants.self', 'providers.self')
  @ApiOperation({
    summary:
      'Own visit summary (Portal 35.10 · E4 contractor / E5 consultant / E6 provider)',
  })
  me(@CurrentUser() user: AuthUser) {
    return this.service.getContractorMe(user);
  }

  @Get('me/appointments')
  @ApiBearerAuth()
  @UseGuards(PermissionsGuard)
  @RequireAnyPermissions('visitors.self', 'consultants.self', 'providers.self')
  @ApiOperation({
    summary: 'Own visitor appointments (E4/E5/E6 · no gate code)',
  })
  @ApiOkResponse({ type: [VisitorAppointmentResponseDto] })
  myAppointments(@CurrentUser() user: AuthUser) {
    return this.service.listContractorAppointments(user);
  }

  @Post('me/appointments')
  @ApiBearerAuth()
  @UseGuards(PermissionsGuard)
  @RequireAnyPermissions('visitors.self', 'consultants.self', 'providers.self')
  @ApiOperation({
    summary:
      'Request an appointment as contractor / consultant / provider (Portal 35.10 · binds userId; no gate code)',
  })
  @ApiCreatedResponse({ type: VisitorAppointmentResponseDto })
  createOwnAppointment(
    @Body() dto: CreateVisitorAppointmentDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.createOwnAppointment(dto, user);
  }

  @Get('me/entries')
  @ApiBearerAuth()
  @UseGuards(PermissionsGuard)
  @RequireAnyPermissions('visitors.self', 'consultants.self', 'providers.self')
  @ApiOperation({ summary: 'Own gate verification entries (E4/E5/E6)' })
  @ApiOkResponse({ type: [VisitorEntryResponseDto] })
  myEntries(@CurrentUser() user: AuthUser) {
    return this.service.listContractorEntries(user);
  }

  @Public()
  @Get('public-config')
  @ApiOperation({
    summary: 'Demo public visitor booking config (org/customer/site UUIDs)',
  })
  @ApiOkResponse({ type: VisitorPublicConfigDto })
  publicConfig() {
    return this.service.publicConfig();
  }

  @Public()
  @Post('appointments')
  @ApiOperation({
    summary: 'Pre-register visitor appointment (public or authenticated)',
  })
  @ApiCreatedResponse({ type: VisitorAppointmentResponseDto })
  createAppointment(
    @Body() dto: CreateVisitorAppointmentDto,
    @CurrentUser() user?: AuthUser,
  ) {
    return this.service.createAppointment(dto, user);
  }

  @Get('appointments')
  @ApiBearerAuth()
  @UseGuards(PermissionsGuard)
  @RequirePermissions('visitors.manage')
  @ApiOperation({ summary: 'List visitor appointments' })
  @ApiQuery({ name: 'customerId', required: false })
  @ApiQuery({ name: 'siteId', required: false })
  @ApiQuery({ name: 'status', required: false, enum: AppointmentStatus })
  @ApiOkResponse({ type: [VisitorAppointmentResponseDto] })
  listAppointments(
    @CurrentUser() user: AuthUser,
    @Query('customerId') customerId?: string,
    @Query('siteId') siteId?: string,
    @Query('status') status?: AppointmentStatus,
  ) {
    const scoped = resolveCustomerScope(user, customerId);
    return this.service.listAppointments(user, scoped, siteId, status);
  }

  @Post('appointments/:id/approve')
  @ApiBearerAuth()
  @UseGuards(PermissionsGuard)
  @RequirePermissions('visitors.manage')
  @ApiOperation({
    summary: 'Host approves appointment and issues verification code',
  })
  @ApiOkResponse({ type: IssueCodeResponseDto })
  approve(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.service.approveAppointment(id, user);
  }

  @Post('appointments/:id/resend-code')
  @ApiBearerAuth()
  @UseGuards(PermissionsGuard)
  @RequirePermissions('visitors.manage')
  @ApiOperation({
    summary:
      'Resend (rotate) the gate code after approval and re-queue SMS/email delivery',
  })
  @ApiOkResponse({ type: IssueCodeResponseDto })
  resendCode(@Param('id') id: string, @CurrentUser() user: AuthUser) {
    return this.service.resendVerificationCode(id, user);
  }

  @Post('appointments/:id/reject')
  @ApiBearerAuth()
  @UseGuards(PermissionsGuard)
  @RequirePermissions('visitors.manage')
  @ApiOperation({ summary: 'Host rejects visitor appointment' })
  @ApiOkResponse({ type: VisitorAppointmentResponseDto })
  reject(
    @Param('id') id: string,
    @Body() dto: RejectAppointmentDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.service.rejectAppointment(id, dto, user);
  }

  @Post('gate/verify')
  @ApiBearerAuth()
  @UseGuards(PermissionsGuard)
  @RequirePermissions('visitors.manage')
  // Review 2026-11-25 (HIGH): visitor codes are short and guessable — a
  // tight per-route limit blunts brute force even from a valid gate login.
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({ summary: 'Gate officer verifies visitor code' })
  @ApiOkResponse({ type: GateVerifyResponseDto })
  gateVerify(@Body() dto: GateVerifyDto, @CurrentUser() user: AuthUser) {
    return this.service.gateVerify(dto, user);
  }

  @Post('gate/exit')
  @ApiBearerAuth()
  @UseGuards(PermissionsGuard)
  @RequirePermissions('visitors.manage')
  @ApiOperation({
    summary:
      'Gate officer records visitor exit punch (Module 12-B · completes visit)',
  })
  @ApiOkResponse({ type: GateExitResponseDto })
  gateExit(@Body() dto: GateExitDto, @CurrentUser() user: AuthUser) {
    return this.service.gateExit(dto, user);
  }

  @Get('entries')
  @ApiBearerAuth()
  @UseGuards(PermissionsGuard)
  @RequirePermissions('visitors.manage')
  @ApiOperation({ summary: 'List visitor gate entries' })
  @ApiQuery({ name: 'siteId', required: false })
  @ApiOkResponse({ type: [VisitorEntryResponseDto] })
  listEntries(
    @CurrentUser() user: AuthUser,
    @Query('siteId') siteId?: string,
  ) {
    return this.service.listEntries(user, siteId);
  }
}
