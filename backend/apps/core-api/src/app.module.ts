import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { PrismaModule } from '@pssms/shared';
import { IdentityModule } from '@pssms/identity';
import { EnterpriseModule } from '@pssms/enterprise';
import { AuditModule } from '@pssms/audit';
import { ApprovalsModule } from '@pssms/approvals';
import { CustomersModule } from '@pssms/customers';
import { ContractsModule } from '@pssms/contracts';
import { WorkforceModule } from '@pssms/workforce';
import { OperationsModule } from '@pssms/operations';
import { AttendanceModule } from '@pssms/attendance';
import { OccurrenceBookModule } from '@pssms/occurrence-book';
import { IncidentsModule } from '@pssms/incidents';
import { AccessControlModule } from '@pssms/access-control';
import { VisitorsModule } from '@pssms/visitors';
import { ParkingModule } from '@pssms/parking';
import { RecruitmentModule } from '@pssms/recruitment';
import { PayrollModule } from '@pssms/payroll';
import { EmployeeLoansModule } from '@pssms/employee-loans';
import { FinanceModule } from '@pssms/finance';
import { ProcurementModule } from '@pssms/procurement';
import { InventoryModule } from '@pssms/inventory';
import { AssetsModule } from '@pssms/assets';
import { DocumentsModule } from '@pssms/documents';
import { ComplianceModule } from '@pssms/compliance';
import { NotificationsModule } from '@pssms/notifications';
import { DevicesModule } from '@pssms/devices';
import { HealthController } from './health.controller';
import { InternalController } from './internal.controller';
import { DevicesInternalController } from './devices-internal.controller';
import { DeveloperIntegrationsController } from './developer/developer-integrations.controller';
import { DeveloperIntegrationsService } from './developer/developer-integrations.service';
import { join } from 'path';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: [
        join(__dirname, '../../../../.env'),
        join(process.cwd(), '../.env'),
        join(process.cwd(), '.env'),
      ],
    }),
    // Review 2026-11-25 (HIGH): global rate limiting. In-memory tracker is
    // correct for this deployment (single core-api instance). Per-route
    // stricter limits live on auth endpoints (login/refresh/logout).
    ThrottlerModule.forRoot([
      {
        ttl: Number(process.env.CORE_THROTTLE_TTL ?? 60_000),
        limit: Number(process.env.CORE_THROTTLE_LIMIT ?? 240),
      },
    ]),
    PrismaModule,
    AuditModule,
    IdentityModule,
    EnterpriseModule,
    ApprovalsModule,
    CustomersModule,
    ContractsModule,
    WorkforceModule,
    OperationsModule,
    AttendanceModule,
    OccurrenceBookModule,
    IncidentsModule,
    AccessControlModule,
    VisitorsModule,
    ParkingModule,
    RecruitmentModule,
    PayrollModule,
    EmployeeLoansModule,
    FinanceModule,
    ProcurementModule,
    InventoryModule,
    AssetsModule,
    DocumentsModule,
    ComplianceModule,
    NotificationsModule,
    DevicesModule,
  ],
  controllers: [
    HealthController,
    InternalController,
    DevicesInternalController,
    DeveloperIntegrationsController,
  ],
  providers: [
    DeveloperIntegrationsService,
    // Registered in the root module so it runs BEFORE JwtAuthGuard — public
    // routes (login, refresh) are throttled without needing a token.
    { provide: APP_GUARD, useClass: ThrottlerGuard },
  ],
})
export class AppModule {}
