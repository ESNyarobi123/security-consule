import { PrismaClient, ContractStatus, Prisma } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { seedDemoVolume } from './demo-volume';

const prisma = new PrismaClient();

async function main() {
  const org = await prisma.organization.upsert({
    where: { code: 'HIGHLINK' },
    update: {},
    create: {
      code: 'HIGHLINK',
      name: 'Highlink Investigation and Security Guard Company Limited',
      email: 'info@highlink.co.tz',
      phone: '+255700000000',
    },
  });

  const permissions = [
    { code: 'users.manage', name: 'Manage users', module: 'identity' },
    { code: 'enterprise.manage', name: 'Manage enterprise data', module: 'enterprise' },
    { code: 'customers.manage', name: 'Manage customers', module: 'customers' },
    {
      code: 'marketing.manage',
      name: 'Manage marketing / BD pipeline',
      module: 'customers',
    },
    { code: 'contracts.manage', name: 'Manage contracts', module: 'contracts' },
    { code: 'approvals.act', name: 'Act on approvals', module: 'approvals' },
    { code: 'audit.read', name: 'Read audit logs', module: 'audit' },
    { code: 'guards.manage', name: 'Manage guards', module: 'workforce' },
    { code: 'operations.manage', name: 'Manage operations', module: 'operations' },
    {
      code: 'inspection.report',
      name: 'File a site inspection / occurrence note (geofenced)',
      module: 'operations',
    },
    { code: 'attendance.manage', name: 'Manage attendance', module: 'attendance' },
    { code: 'incidents.manage', name: 'Manage incidents', module: 'incidents' },
    { code: 'access.manage', name: 'Manage customer access', module: 'access-control' },
    {
      code: 'access.self',
      name: 'Own customer employee access (Portal 35.9)',
      module: 'access-control',
    },
    { code: 'visitors.manage', name: 'Manage visitors', module: 'visitors' },
    {
      code: 'support.manage',
      name: 'Handle customer complaints & support tickets (Portal 35.20)',
      module: 'customers',
    },
    {
      code: 'visitors.self',
      name: 'Own visitor appointments / entries (contractor)',
      module: 'visitors',
    },
    {
      code: 'consultants.self',
      name: 'Own consultant visit appointments / entries',
      module: 'visitors',
    },
    {
      code: 'providers.self',
      name: 'Own service-provider visit appointments / entries',
      module: 'visitors',
    },
    { code: 'parking.manage', name: 'Manage parking', module: 'parking' },
    {
      code: 'parking.self',
      name: 'Own vehicles / permits / entries (owner-driver)',
      module: 'parking',
    },
    { code: 'hr.manage', name: 'Manage HR', module: 'workforce' },
    {
      code: 'hr.branch',
      name: 'Branch staff register + staff files (own branch only)',
      module: 'workforce',
    },
    {
      code: 'ess.access',
      name: 'Employee self-service portal',
      module: 'workforce',
    },
    { code: 'recruitment.manage', name: 'Manage recruitment', module: 'recruitment' },
    {
      code: 'recruitment.b2b',
      name: 'Other security company B2B self-service',
      module: 'recruitment',
    },
    { code: 'payroll.manage', name: 'Manage payroll', module: 'payroll' },
    { code: 'loans.manage', name: 'Manage employee loans', module: 'employee-loans' },
    { code: 'finance.manage', name: 'Manage finance', module: 'finance' },
    { code: 'procurement.manage', name: 'Manage procurement', module: 'procurement' },
    { code: 'inventory.manage', name: 'Manage inventory', module: 'inventory' },
    { code: 'assets.manage', name: 'Manage assets', module: 'assets' },
    { code: 'notifications.manage', name: 'Manage notifications', module: 'notifications' },
    { code: 'reporting.read', name: 'Read executive reports', module: 'reporting' },
    {
      code: 'integrations.manage',
      name: 'Manage integrations & developer portal',
      module: 'integrations',
    },
    {
      code: 'compliance.manage',
      name: 'Manage compliance policy documents',
      module: 'compliance',
    },
    {
      code: 'dpo.manage',
      name: 'Manage DPO data-breach register',
      module: 'compliance',
    },
    {
      code: 'cctv.manage',
      name: 'Manage CCTV mosaic & camera metadata',
      module: 'devices',
    },
    {
      code: 'documents.manage',
      name: 'Upload and read document attachments (MinIO)',
      module: 'documents',
    },
  ];

  for (const p of permissions) {
    await prisma.permission.upsert({
      where: { code: p.code },
      update: { name: p.name },
      create: p,
    });
  }

  const allPerms = await prisma.permission.findMany();

  const roleDefs = [
    { code: 'SUPER_ADMIN', name: 'Super Administrator', isSystem: true },
    { code: 'GENERAL_MANAGER', name: 'General Manager', isSystem: true },
    { code: 'HR_OFFICER', name: 'HR Officer', isSystem: true },
    { code: 'GUARD', name: 'Security Guard', isSystem: true },
    { code: 'GATE_OFFICER', name: 'Gate Officer', isSystem: true },
    { code: 'PARKING_OFFICER', name: 'Parking Officer', isSystem: true },
    { code: 'SUPERVISOR', name: 'Site Supervisor', isSystem: true },
    { code: 'CUSTOMER_PORTAL', name: 'Customer Portal User', isSystem: true },
    {
      code: 'CUSTOMER_EMPLOYEE',
      name: 'Customer Employee Access',
      isSystem: true,
    },
    { code: 'SUPPLIER_PORTAL', name: 'Supplier Portal User', isSystem: true },
    {
      code: 'OTHER_SECURITY_COMPANY',
      name: 'Other Security Company (B2B)',
      isSystem: true,
    },
    {
      code: 'VEHICLE_OWNER',
      name: 'Approved vehicle owner / driver',
      isSystem: true,
    },
    {
      code: 'CONTRACTOR',
      name: 'Site contractor / vendor visitor',
      isSystem: true,
    },
    {
      code: 'CONSULTANT',
      name: 'External consultant / auditor visitor',
      isSystem: true,
    },
    {
      code: 'SERVICE_PROVIDER',
      name: 'External service provider / technician visitor',
      isSystem: true,
    },
    {
      code: 'DEVELOPER',
      name: 'Developer / ICT Integrator',
      isSystem: true,
    },
    {
      code: 'COMPLIANCE_OFFICER',
      name: 'Compliance Officer',
      isSystem: true,
    },
    {
      code: 'DPO',
      name: 'Data Protection Officer',
      isSystem: true,
    },
    {
      code: 'LEGAL',
      name: 'Legal Officer',
      isSystem: true,
    },
    {
      code: 'CEO',
      name: 'Chief Executive Officer',
      isSystem: true,
    },
    {
      code: 'CMD',
      name: 'Chairman / Managing Director',
      isSystem: true,
    },
    {
      code: 'MARKETING',
      name: 'Marketing / Business Development',
      isSystem: true,
    },
    {
      code: 'FIELD_OFFICER',
      name: 'Field Officer',
      isSystem: true,
    },
    {
      code: 'BRANCH_MANAGER',
      name: 'Branch / Operations Manager (BOM)',
      isSystem: true,
    },
    {
      code: 'OPERATIONS_MANAGER',
      name: 'Operations Manager',
      isSystem: true,
    },
    {
      code: 'REGIONAL_MANAGER',
      name: 'Regional Manager',
      isSystem: true,
    },
    {
      code: 'TECHNICAL_MANAGER',
      name: 'Technical Manager',
      isSystem: true,
    },
    {
      code: 'BD_MANAGER',
      name: 'Business Development Manager',
      isSystem: true,
    },
    {
      code: 'ACCOUNTS_OFFICER',
      name: 'Accounts Officer',
      isSystem: true,
    },
    {
      code: 'PAYROLL_OFFICER',
      name: 'Payroll Officer',
      isSystem: true,
    },
    {
      code: 'PROCUREMENT_OFFICER',
      name: 'Procurement Officer',
      isSystem: true,
    },
    {
      code: 'STOREKEEPER',
      name: 'Storekeeper',
      isSystem: true,
    },
    {
      code: 'CCTV_OPERATOR',
      name: 'CCTV Operator',
      isSystem: true,
    },
    {
      code: 'SECURITY_OFFICER',
      name: 'Security Monitoring Officer',
      isSystem: true,
    },
    {
      code: 'CONTROL_ROOM',
      name: 'Control Room Officer',
      isSystem: true,
    },
    {
      code: 'DEPARTMENT_HEAD',
      name: 'Department Head',
      isSystem: true,
    },
    {
      code: 'CISO',
      name: 'Chief Information Security Officer',
      isSystem: true,
    },
    {
      code: 'INTERNAL_AUDITOR',
      name: 'Internal Auditor',
      isSystem: true,
    },
    {
      code: 'CALL_CENTRE',
      name: 'Call Centre Agent',
      isSystem: true,
    },
    {
      code: 'CUSTOMER_SUPPORT',
      name: 'Customer Support Officer',
      isSystem: true,
    },
    {
      code: 'IT_SUPPORT',
      name: 'IT Support Staff',
      isSystem: true,
    },
  ];

  const portalPermCodes = new Set([
    'contracts.manage',
    'finance.manage',
    'visitors.manage',
    'access.manage',
    'parking.manage',
  ]);

  /** Portal 35.9 — own access profile + entries only (not staff roster / CRM). */
  const customerEmployeePermCodes = new Set(['access.self']);

  const supplierPortalPermCodes = new Set(['procurement.manage']);

  /** Portal 35.14 / §15 — own partner profile + guard supply requests only. */
  const otherSecurityPermCodes = new Set(['recruitment.b2b']);

  /** External E3 — own linked vehicles / permits / entries (read). */
  const vehicleOwnerPermCodes = new Set(['parking.self']);

  /** External E4 — own linked visitor appointments / entries (read). */
  const contractorPermCodes = new Set(['visitors.self']);

  /** External E5 — own linked consultant visit appointments / entries (read). */
  const consultantPermCodes = new Set(['consultants.self']);

  /** External E6 — own linked service-provider visit appointments / entries (read). */
  const serviceProviderPermCodes = new Set(['providers.self']);

  const gateOfficerPermCodes = new Set([
    'visitors.manage',
    'access.manage',
    'enterprise.manage', // sites/gates for duty context (not attendance/payroll)
  ]);

  const parkingOfficerPermCodes = new Set([
    'parking.manage',
    'enterprise.manage',
  ]);

  const supervisorPermCodes = new Set([
    'operations.manage',
    'attendance.manage',
    'incidents.manage',
    'enterprise.manage',
    'ess.access',
    'documents.manage',
    // §35.20 — Supervisors see the support desk (complaints/tickets) for their sites
    'support.manage',
    // §4 Harden A5 — leave step 1 (domain approve via approvals.act; no hr.manage)
    'approvals.act',
    // §35.22 — supervisors monitor CCTV / AI alerts / patrols for their own sites
    'cctv.manage',
  ]);

  /** §4 Field Officer — same branch ops surface as supervisor (sites + escalate FIELD). */
  const fieldOfficerPermCodes = new Set([
    'operations.manage',
    'attendance.manage',
    'incidents.manage',
    'enterprise.manage',
    'ess.access',
    'documents.manage',
  ]);

  /** §4 Branch / BOM — branch ops + guard roster admin + light reporting. */
  const branchManagerPermCodes = new Set([
    'operations.manage',
    'guards.manage',
    'attendance.manage',
    'incidents.manage',
    'enterprise.manage',
    'ess.access',
    'documents.manage',
    'reporting.read',
    // Branch HR register: own branch's staff files only (NOT org-wide hr.manage).
    'hr.branch',
    // Branch-level approvals (pending instances the caller's role must satisfy).
    'approvals.act',
  ]);

  /** §4 Operations Manager — ops console + guards + CCTV + reporting (not finance/HR). */
  const operationsManagerPermCodes = new Set([
    'operations.manage',
    'cctv.manage',
    'attendance.manage',
    'incidents.manage',
    'enterprise.manage',
    'guards.manage',
    'ess.access',
    'documents.manage',
    'reporting.read',
  ]);

  /**
   * §35.23 Regional Manager — company-wide field oversight across branches
   * (branch ops + guards + CCTV + reports; no finance/HR admin).
   */
  const regionalManagerPermCodes = new Set([
    'operations.manage',
    'guards.manage',
    'attendance.manage',
    'incidents.manage',
    'enterprise.manage',
    'cctv.manage',
    'ess.access',
    'documents.manage',
    'reporting.read',
  ]);

  /**
   * §35.23 Technical Manager — branch sites/devices + CCTV/security systems and
   * the field boards needed to act on them (no parking/finance/HR mutate).
   */
  const technicalManagerPermCodes = new Set([
    'operations.manage',
    'cctv.manage',
    'attendance.manage',
    'incidents.manage',
    'enterprise.manage',
    'ess.access',
    'documents.manage',
  ]);

  /**
   * §35.23 Business Development Manager — branch performance/site context plus
   * the commercial pipeline (no guards admin, no finance/HR admin).
   */
  const bdManagerPermCodes = new Set([
    'operations.manage',
    'incidents.manage',
    'marketing.manage',
    'customers.manage',
    'contracts.manage',
    'enterprise.manage',
    'ess.access',
    'documents.manage',
    'reporting.read',
  ]);

  /**
   * §4 Harden A3 — Guard: self-service + field punch/incident (no Field ops nav).
   * Own-records enforced in list APIs via isGuardSelfScoped.
   */
  const guardPermCodes = new Set([
    'ess.access',
    'attendance.manage',
    'incidents.manage',
    'documents.manage',
  ]);

  /**
   * §4 Phase 6 — DEVELOPER refine: integrator only (not helpdesk users.manage).
   * operations.manage kept for /developer device summary + health probes.
   */
  const developerPermCodes = new Set([
    'integrations.manage',
    'audit.read',
    'notifications.manage',
    'operations.manage',
  ]);

  /**
   * §35.20 — Helpdesk / Customer Support officers: complaints + support tickets.
   * Visitor gate operations stay with GATE_OFFICER / CALL_CENTRE's visitors.manage.
   */
  const callCentrePermCodes = new Set([
    'visitors.manage',
    'support.manage',
    'documents.manage',
  ]);

  /** §35.20 — Customer Support Officer (`cs1@`): desk only, no visitor gate ops. */
  const customerSupportPermCodes = new Set([
    'support.manage',
    'documents.manage',
  ]);

  /** §4 Phase 6 — IT Support / ICT Mgr: user helpdesk + integration monitoring. */
  const itSupportPermCodes = new Set([
    'users.manage',
    'support.manage',
    'enterprise.manage',
    'notifications.manage',
    'audit.read',
    'documents.manage',
    'integrations.manage',
  ]);

  /** Policies + approve steps; breach register is read-only (DPO owns mutates). */
  const complianceOfficerPermCodes = new Set([
    'compliance.manage',
    'audit.read',
    'approvals.act',
  ]);

  /**
   * §4 Harden A1 — DPO: data-breach register + audit/docs (not policy publish matrix).
   * Consent/DPIA/DR still deferred vs §32.
   */
  const dpoPermCodes = new Set([
    'dpo.manage',
    'audit.read',
    'documents.manage',
  ]);

  /** Contract approvers (Legal / CEO / CMD) — + reporting for Executive portal 35.2. */
  const contractApproverPermCodes = new Set([
    'contracts.manage',
    'approvals.act',
    'audit.read',
    'customers.manage',
    'reporting.read',
  ]);

  const marketingPermCodes = new Set([
    'contracts.manage',
    'customers.manage',
    'documents.manage',
    'marketing.manage',
  ]);

  /** §4 Phase 2 — HR harden (was allPerms). + E2 B2B triage. */
  const hrOfficerPermCodes = new Set([
    'hr.manage',
    'ess.access',
    'approvals.act',
    'documents.manage',
    'loans.manage',
    'recruitment.manage',
    'payroll.manage',
  ]);

  /** §4 Phase 2 — Accounts: invoices / petty cash / vouchers + customer/contract pickers. */
  const accountsOfficerPermCodes = new Set([
    'finance.manage',
    'customers.manage',
    'contracts.manage',
    'documents.manage',
    'approvals.act',
    'payroll.manage',
  ]);

  /** §4 Phase 2 — Payroll cycles / snapshots only (not HR admin / finance). */
  const payrollOfficerPermCodes = new Set([
    'payroll.manage',
    'approvals.act',
    'ess.access',
  ]);

  /** §4 Phase 3 — Procurement: suppliers / POs / GRN + stock visibility. */
  const procurementOfficerPermCodes = new Set([
    'procurement.manage',
    'inventory.manage',
    'approvals.act',
    'documents.manage',
  ]);

  /** §4 Phase 3 — Storekeeper: assets register/assign/returns + stock movements. */
  const storekeeperPermCodes = new Set([
    'assets.manage',
    'inventory.manage',
    'ess.access',
    'documents.manage',
  ]);

  /**
   * §4 Harden A2 — CCTV operator: mosaic + CCTV_CAMERA metadata only (no Field ops nav).
   */
  const cctvOperatorPermCodes = new Set(['cctv.manage', 'documents.manage']);

  /**
   * §35.22 — Security Monitoring Officer: full CCTV/security monitoring desk
   * (alerts triage + incidents from alerts) but no parking/access/payroll mutate.
   */
  const securityOfficerPermCodes = new Set([
    'cctv.manage',
    'documents.manage',
    'ess.access',
  ]);

  /** §4 Phase 4 — Control Room: AL1 CONTROL ack + branch alerts / incidents + CCTV mosaic. */
  const controlRoomPermCodes = new Set([
    'operations.manage',
    'cctv.manage',
    'attendance.manage',
    'incidents.manage',
    'enterprise.manage',
    'documents.manage',
  ]);

  /** §4 Phase 5 — Dept Head: people approvals + limited HR/reporting (not finance god-mode). */
  const departmentHeadPermCodes = new Set([
    'approvals.act',
    'hr.manage',
    'ess.access',
    'reporting.read',
    'enterprise.manage',
    'audit.read',
    'documents.manage',
  ]);

  /** §4 Phase 5 — CISO: security/compliance + DPO oversight + user access (not ops/finance). */
  const cisoPermCodes = new Set([
    'compliance.manage',
    'dpo.manage',
    'audit.read',
    'approvals.act',
    'users.manage',
    'documents.manage',
  ]);

  /** §4 Phase 5 — Internal Auditor: audit + compliance GET (via audit.read); no manage/approvals. */
  const internalAuditorPermCodes = new Set([
    'audit.read',
    'documents.manage',
  ]);

  const restrictedPermSets: Record<string, Set<string>> = {
    CUSTOMER_PORTAL: portalPermCodes,
    CUSTOMER_EMPLOYEE: customerEmployeePermCodes,
    SUPPLIER_PORTAL: supplierPortalPermCodes,
    OTHER_SECURITY_COMPANY: otherSecurityPermCodes,
    VEHICLE_OWNER: vehicleOwnerPermCodes,
    CONTRACTOR: contractorPermCodes,
    CONSULTANT: consultantPermCodes,
    SERVICE_PROVIDER: serviceProviderPermCodes,
    GATE_OFFICER: gateOfficerPermCodes,
    PARKING_OFFICER: parkingOfficerPermCodes,
    SUPERVISOR: supervisorPermCodes,
    FIELD_OFFICER: fieldOfficerPermCodes,
    BRANCH_MANAGER: branchManagerPermCodes,
    OPERATIONS_MANAGER: operationsManagerPermCodes,
    REGIONAL_MANAGER: regionalManagerPermCodes,
    TECHNICAL_MANAGER: technicalManagerPermCodes,
    BD_MANAGER: bdManagerPermCodes,
    GUARD: guardPermCodes,
    DEVELOPER: developerPermCodes,
    COMPLIANCE_OFFICER: complianceOfficerPermCodes,
    DPO: dpoPermCodes,
    LEGAL: contractApproverPermCodes,
    CEO: contractApproverPermCodes,
    CMD: contractApproverPermCodes,
    MARKETING: marketingPermCodes,
    HR_OFFICER: hrOfficerPermCodes,
    ACCOUNTS_OFFICER: accountsOfficerPermCodes,
    PAYROLL_OFFICER: payrollOfficerPermCodes,
    PROCUREMENT_OFFICER: procurementOfficerPermCodes,
    STOREKEEPER: storekeeperPermCodes,
    CCTV_OPERATOR: cctvOperatorPermCodes,
    SECURITY_OFFICER: securityOfficerPermCodes,
    CONTROL_ROOM: controlRoomPermCodes,
    DEPARTMENT_HEAD: departmentHeadPermCodes,
    CISO: cisoPermCodes,
    INTERNAL_AUDITOR: internalAuditorPermCodes,
    CALL_CENTRE: callCentrePermCodes,
    CUSTOMER_SUPPORT: customerSupportPermCodes,
    IT_SUPPORT: itSupportPermCodes,
  };

  for (const r of roleDefs) {
    const role = await prisma.role.upsert({
      where: {
        organizationId_code: { organizationId: org.id, code: r.code },
      },
      update: { name: r.name },
      create: {
        organizationId: org.id,
        code: r.code,
        name: r.name,
        isSystem: r.isSystem,
      },
    });

    const restricted = restrictedPermSets[r.code];
    const permsForRole = restricted
      ? allPerms.filter((p) => restricted.has(p.code))
      : allPerms;

    for (const perm of permsForRole) {
      await prisma.rolePermission.upsert({
        where: {
          roleId_permissionId: { roleId: role.id, permissionId: perm.id },
        },
        update: {},
        create: { roleId: role.id, permissionId: perm.id },
      });
    }

    // Keep restricted roles honest on re-seed (drop stale grants).
    if (restricted) {
      await prisma.rolePermission.deleteMany({
        where: {
          roleId: role.id,
          permissionId: { notIn: permsForRole.map((p) => p.id) },
        },
      });
    }
  }

  const superAdminRole = await prisma.role.findFirstOrThrow({
    where: { organizationId: org.id, code: 'SUPER_ADMIN' },
  });
  const gmRole = await prisma.role.findFirstOrThrow({
    where: { organizationId: org.id, code: 'GENERAL_MANAGER' },
  });
  const guardRole = await prisma.role.findFirstOrThrow({
    where: { organizationId: org.id, code: 'GUARD' },
  });
  const gateOfficerRole = await prisma.role.findFirstOrThrow({
    where: { organizationId: org.id, code: 'GATE_OFFICER' },
  });
  const parkingOfficerRole = await prisma.role.findFirstOrThrow({
    where: { organizationId: org.id, code: 'PARKING_OFFICER' },
  });
  const supervisorRole = await prisma.role.findFirstOrThrow({
    where: { organizationId: org.id, code: 'SUPERVISOR' },
  });
  const complianceOfficerRole = await prisma.role.findFirstOrThrow({
    where: { organizationId: org.id, code: 'COMPLIANCE_OFFICER' },
  });
  const legalRole = await prisma.role.findFirstOrThrow({
    where: { organizationId: org.id, code: 'LEGAL' },
  });
  const ceoRole = await prisma.role.findFirstOrThrow({
    where: { organizationId: org.id, code: 'CEO' },
  });
  const cmdRole = await prisma.role.findFirstOrThrow({
    where: { organizationId: org.id, code: 'CMD' },
  });
  const marketingRole = await prisma.role.findFirstOrThrow({
    where: { organizationId: org.id, code: 'MARKETING' },
  });
  const fieldOfficerRole = await prisma.role.findFirstOrThrow({
    where: { organizationId: org.id, code: 'FIELD_OFFICER' },
  });
  const branchManagerRole = await prisma.role.findFirstOrThrow({
    where: { organizationId: org.id, code: 'BRANCH_MANAGER' },
  });
  const operationsManagerRole = await prisma.role.findFirstOrThrow({
    where: { organizationId: org.id, code: 'OPERATIONS_MANAGER' },
  });
  const regionalManagerRole = await prisma.role.findFirstOrThrow({
    where: { organizationId: org.id, code: 'REGIONAL_MANAGER' },
  });
  const technicalManagerRole = await prisma.role.findFirstOrThrow({
    where: { organizationId: org.id, code: 'TECHNICAL_MANAGER' },
  });
  const bdManagerRole = await prisma.role.findFirstOrThrow({
    where: { organizationId: org.id, code: 'BD_MANAGER' },
  });
  const hrOfficerRole = await prisma.role.findFirstOrThrow({
    where: { organizationId: org.id, code: 'HR_OFFICER' },
  });
  const accountsOfficerRole = await prisma.role.findFirstOrThrow({
    where: { organizationId: org.id, code: 'ACCOUNTS_OFFICER' },
  });
  const payrollOfficerRole = await prisma.role.findFirstOrThrow({
    where: { organizationId: org.id, code: 'PAYROLL_OFFICER' },
  });
  const procurementOfficerRole = await prisma.role.findFirstOrThrow({
    where: { organizationId: org.id, code: 'PROCUREMENT_OFFICER' },
  });
  const storekeeperRole = await prisma.role.findFirstOrThrow({
    where: { organizationId: org.id, code: 'STOREKEEPER' },
  });
  const cctvOperatorRole = await prisma.role.findFirstOrThrow({
    where: { organizationId: org.id, code: 'CCTV_OPERATOR' },
  });
  const securityOfficerRole = await prisma.role.findFirstOrThrow({
    where: { organizationId: org.id, code: 'SECURITY_OFFICER' },
  });
  const controlRoomRole = await prisma.role.findFirstOrThrow({
    where: { organizationId: org.id, code: 'CONTROL_ROOM' },
  });
  const departmentHeadRole = await prisma.role.findFirstOrThrow({
    where: { organizationId: org.id, code: 'DEPARTMENT_HEAD' },
  });
  const cisoRole = await prisma.role.findFirstOrThrow({
    where: { organizationId: org.id, code: 'CISO' },
  });
  const internalAuditorRole = await prisma.role.findFirstOrThrow({
    where: { organizationId: org.id, code: 'INTERNAL_AUDITOR' },
  });
  const callCentreRole = await prisma.role.findFirstOrThrow({
    where: { organizationId: org.id, code: 'CALL_CENTRE' },
  });
  const customerSupportRole = await prisma.role.findFirstOrThrow({
    where: { organizationId: org.id, code: 'CUSTOMER_SUPPORT' },
  });
  const itSupportRole = await prisma.role.findFirstOrThrow({
    where: { organizationId: org.id, code: 'IT_SUPPORT' },
  });
  const developerRole = await prisma.role.findFirstOrThrow({
    where: { organizationId: org.id, code: 'DEVELOPER' },
  });

  const passwordHash = await bcrypt.hash('ChangeMe123!', 12);

  const admin = await prisma.user.upsert({
    where: { email: 'admin@highlink.co.tz' },
    update: {},
    create: {
      email: 'admin@highlink.co.tz',
      fullName: 'System Administrator',
      passwordHash,
      organizationId: org.id,
      roles: { create: [{ roleId: superAdminRole.id }] },
    },
  });

  await prisma.user.upsert({
    where: { email: 'gm@highlink.co.tz' },
    update: {},
    create: {
      email: 'gm@highlink.co.tz',
      fullName: 'General Manager',
      passwordHash,
      organizationId: org.id,
      roles: { create: [{ roleId: gmRole.id }] },
    },
  });

  const guardUser = await prisma.user.upsert({
    where: { email: 'guard1@highlink.co.tz' },
    update: {},
    create: {
      email: 'guard1@highlink.co.tz',
      fullName: 'John Guard',
      passwordHash,
      organizationId: org.id,
      roles: { create: [{ roleId: guardRole.id }] },
    },
  });

  await prisma.user.upsert({
    where: { email: 'gate1@highlink.co.tz' },
    update: {},
    create: {
      email: 'gate1@highlink.co.tz',
      fullName: 'Grace Gate',
      passwordHash,
      organizationId: org.id,
      roles: { create: [{ roleId: gateOfficerRole.id }] },
    },
  });

  await prisma.user.upsert({
    where: { email: 'parking1@highlink.co.tz' },
    update: {},
    create: {
      email: 'parking1@highlink.co.tz',
      fullName: 'Paula Parking',
      passwordHash,
      organizationId: org.id,
      roles: { create: [{ roleId: parkingOfficerRole.id }] },
    },
  });

  // Second parking officer so permit creator ≠ approver (SoD) can be exercised
  // inside the parking portal. Both accounts are ordinary PARKING_OFFICER.
  await prisma.user.upsert({
    where: { email: 'parking2@highlink.co.tz' },
    update: {},
    create: {
      email: 'parking2@highlink.co.tz',
      fullName: 'Peter Parking',
      passwordHash,
      organizationId: org.id,
      roles: { create: [{ roleId: parkingOfficerRole.id }] },
    },
  });

  const supervisorUser = await prisma.user.upsert({
    where: { email: 'supervisor1@highlink.co.tz' },
    update: {},
    create: {
      email: 'supervisor1@highlink.co.tz',
      fullName: 'Sam Supervisor',
      passwordHash,
      organizationId: org.id,
      roles: { create: [{ roleId: supervisorRole.id }] },
    },
  });

  const complianceUser = await prisma.user.upsert({
    where: { email: 'compliance1@highlink.co.tz' },
    update: {},
    create: {
      email: 'compliance1@highlink.co.tz',
      fullName: 'Clara Compliance',
      passwordHash,
      organizationId: org.id,
      roles: { create: [{ roleId: complianceOfficerRole.id }] },
    },
  });

  const dpoRole = await prisma.role.findFirstOrThrow({
    where: { organizationId: org.id, code: 'DPO' },
  });
  await prisma.user.upsert({
    where: { email: 'dpo1@highlink.co.tz' },
    update: {},
    create: {
      email: 'dpo1@highlink.co.tz',
      fullName: 'Diana DPO',
      passwordHash,
      organizationId: org.id,
      roles: { create: [{ roleId: dpoRole.id }] },
    },
  });

  await prisma.user.upsert({
    where: { email: 'legal1@highlink.co.tz' },
    update: {},
    create: {
      email: 'legal1@highlink.co.tz',
      fullName: 'Laura Legal',
      passwordHash,
      organizationId: org.id,
      roles: { create: [{ roleId: legalRole.id }] },
    },
  });

  await prisma.user.upsert({
    where: { email: 'ceo@highlink.co.tz' },
    update: {},
    create: {
      email: 'ceo@highlink.co.tz',
      fullName: 'Charles Executive',
      passwordHash,
      organizationId: org.id,
      roles: { create: [{ roleId: ceoRole.id }] },
    },
  });

  await prisma.user.upsert({
    where: { email: 'cmd@highlink.co.tz' },
    update: {},
    create: {
      email: 'cmd@highlink.co.tz',
      fullName: 'Catherine Managing Director',
      passwordHash,
      organizationId: org.id,
      roles: { create: [{ roleId: cmdRole.id }] },
    },
  });

  await prisma.user.upsert({
    where: { email: 'marketing1@highlink.co.tz' },
    update: {},
    create: {
      email: 'marketing1@highlink.co.tz',
      fullName: 'Mark Marketing',
      passwordHash,
      organizationId: org.id,
      roles: { create: [{ roleId: marketingRole.id }] },
    },
  });

  // Second marketing officer so referral commissions can satisfy creator ≠ accrue.
  const bdOfficer = await prisma.user.upsert({
    where: { email: 'bd1@highlink.co.tz' },
    update: {},
    create: {
      email: 'bd1@highlink.co.tz',
      fullName: 'Bella Business Development',
      passwordHash,
      organizationId: org.id,
      roles: { create: [{ roleId: marketingRole.id }] },
    },
  });

  // §4 Phase 1 — Field / Branch / Ops Manager demos (password ChangeMe123!)
  await prisma.user.upsert({
    where: { email: 'field1@highlink.co.tz' },
    update: {},
    create: {
      email: 'field1@highlink.co.tz',
      fullName: 'Faraji Field',
      passwordHash,
      organizationId: org.id,
      roles: { create: [{ roleId: fieldOfficerRole.id }] },
    },
  });

  await prisma.user.upsert({
    where: { email: 'bom1@highlink.co.tz' },
    update: {},
    create: {
      email: 'bom1@highlink.co.tz',
      fullName: 'Bella Branch Manager',
      passwordHash,
      organizationId: org.id,
      roles: { create: [{ roleId: branchManagerRole.id }] },
    },
  });

  await prisma.user.upsert({
    where: { email: 'ops1@highlink.co.tz' },
    update: {},
    create: {
      email: 'ops1@highlink.co.tz',
      fullName: 'Omar Operations',
      passwordHash,
      organizationId: org.id,
      roles: { create: [{ roleId: operationsManagerRole.id }] },
    },
  });

  // §35.23 — Regional / Technical / Business Development manager demos
  await prisma.user.upsert({
    where: { email: 'regional1@highlink.co.tz' },
    update: {},
    create: {
      email: 'regional1@highlink.co.tz',
      fullName: 'Rehema Regional',
      passwordHash,
      organizationId: org.id,
      roles: { create: [{ roleId: regionalManagerRole.id }] },
    },
  });

  await prisma.user.upsert({
    where: { email: 'tech1@highlink.co.tz' },
    update: {},
    create: {
      email: 'tech1@highlink.co.tz',
      fullName: 'Tumaini Technical',
      passwordHash,
      organizationId: org.id,
      roles: { create: [{ roleId: technicalManagerRole.id }] },
    },
  });

  await prisma.user.upsert({
    where: { email: 'bdm1@highlink.co.tz' },
    update: {},
    create: {
      email: 'bdm1@highlink.co.tz',
      fullName: 'Baraka Business Development',
      passwordHash,
      organizationId: org.id,
      roles: { create: [{ roleId: bdManagerRole.id }] },
    },
  });

  // §4 Phase 2 — HR / Accounts / Payroll demos (password ChangeMe123!)
  await prisma.user.upsert({
    where: { email: 'hr1@highlink.co.tz' },
    update: {},
    create: {
      email: 'hr1@highlink.co.tz',
      fullName: 'Hannah HR',
      passwordHash,
      organizationId: org.id,
      roles: { create: [{ roleId: hrOfficerRole.id }] },
    },
  });

  await prisma.user.upsert({
    where: { email: 'accounts1@highlink.co.tz' },
    update: {},
    create: {
      email: 'accounts1@highlink.co.tz',
      fullName: 'Amina Accounts',
      passwordHash,
      organizationId: org.id,
      roles: { create: [{ roleId: accountsOfficerRole.id }] },
    },
  });

  await prisma.user.upsert({
    where: { email: 'payroll1@highlink.co.tz' },
    update: {},
    create: {
      email: 'payroll1@highlink.co.tz',
      fullName: 'Peter Payroll',
      passwordHash,
      organizationId: org.id,
      roles: { create: [{ roleId: payrollOfficerRole.id }] },
    },
  });

  // §4 Phase 3 — Procurement / Storekeeper demos (password ChangeMe123!)
  await prisma.user.upsert({
    where: { email: 'procurement1@highlink.co.tz' },
    update: {},
    create: {
      email: 'procurement1@highlink.co.tz',
      fullName: 'Pendo Procurement',
      passwordHash,
      organizationId: org.id,
      roles: { create: [{ roleId: procurementOfficerRole.id }] },
    },
  });

  await prisma.user.upsert({
    where: { email: 'store1@highlink.co.tz' },
    update: {},
    create: {
      email: 'store1@highlink.co.tz',
      fullName: 'Salma Storekeeper',
      passwordHash,
      organizationId: org.id,
      roles: { create: [{ roleId: storekeeperRole.id }] },
    },
  });

  // §4 Phase 4 — CCTV / Control Room demos (password ChangeMe123!)
  await prisma.user.upsert({
    where: { email: 'cctv1@highlink.co.tz' },
    update: {},
    create: {
      email: 'cctv1@highlink.co.tz',
      fullName: 'Chris CCTV',
      passwordHash,
      organizationId: org.id,
      roles: { create: [{ roleId: cctvOperatorRole.id }] },
    },
  });

  await prisma.user.upsert({
    where: { email: 'control1@highlink.co.tz' },
    update: {},
    create: {
      email: 'control1@highlink.co.tz',
      fullName: 'Carol Control Room',
      passwordHash,
      organizationId: org.id,
      roles: { create: [{ roleId: controlRoomRole.id }] },
    },
  });

  // §35.22 — Security Monitoring Officer demo (CCTV desk without ops/parking mutate)
  await prisma.user.upsert({
    where: { email: 'monitor1@highlink.co.tz' },
    update: {},
    create: {
      email: 'monitor1@highlink.co.tz',
      fullName: 'Moses Monitoring Officer',
      passwordHash,
      organizationId: org.id,
      roles: { create: [{ roleId: securityOfficerRole.id }] },
    },
  });

  // §4 Phase 5 — Dept Head / CISO / Internal Auditor demos
  await prisma.user.upsert({
    where: { email: 'depthead1@highlink.co.tz' },
    update: {},
    create: {
      email: 'depthead1@highlink.co.tz',
      fullName: 'Diana Department Head',
      passwordHash,
      organizationId: org.id,
      roles: { create: [{ roleId: departmentHeadRole.id }] },
    },
  });

  await prisma.user.upsert({
    where: { email: 'ciso1@highlink.co.tz' },
    update: {},
    create: {
      email: 'ciso1@highlink.co.tz',
      fullName: 'Ivan CISO',
      passwordHash,
      organizationId: org.id,
      roles: { create: [{ roleId: cisoRole.id }] },
    },
  });

  await prisma.user.upsert({
    where: { email: 'auditor1@highlink.co.tz' },
    update: {},
    create: {
      email: 'auditor1@highlink.co.tz',
      fullName: 'Audrey Auditor',
      passwordHash,
      organizationId: org.id,
      roles: { create: [{ roleId: internalAuditorRole.id }] },
    },
  });

  // §4 Phase 6 — Call Centre / IT Support / Developer demos
  await prisma.user.upsert({
    where: { email: 'callcentre1@highlink.co.tz' },
    update: {},
    create: {
      email: 'callcentre1@highlink.co.tz',
      fullName: 'Cathy Call Centre',
      passwordHash,
      organizationId: org.id,
      roles: { create: [{ roleId: callCentreRole.id }] },
    },
  });

  await prisma.user.upsert({
    where: { email: 'cs1@highlink.co.tz' },
    update: {},
    create: {
      email: 'cs1@highlink.co.tz',
      fullName: 'Cynthia Support',
      passwordHash,
      organizationId: org.id,
      roles: { create: [{ roleId: customerSupportRole.id }] },
    },
  });

  await prisma.user.upsert({
    where: { email: 'it1@highlink.co.tz' },
    update: {},
    create: {
      email: 'it1@highlink.co.tz',
      fullName: 'Isaac IT Support',
      passwordHash,
      organizationId: org.id,
      roles: { create: [{ roleId: itSupportRole.id }] },
    },
  });

  await prisma.user.upsert({
    where: { email: 'dev1@highlink.co.tz' },
    update: {},
    create: {
      email: 'dev1@highlink.co.tz',
      fullName: 'Devon Developer',
      passwordHash,
      organizationId: org.id,
      roles: { create: [{ roleId: developerRole.id }] },
    },
  });

  const branch = await prisma.branch.upsert({
    where: {
      organizationId_code: { organizationId: org.id, code: 'DSM-HQ' },
    },
    update: {},
    create: {
      organizationId: org.id,
      code: 'DSM-HQ',
      name: 'Dar es Salaam HQ',
      region: 'Dar es Salaam',
      createdBy: admin.id,
    },
  });

  await prisma.department.upsert({
    where: {
      organizationId_code: { organizationId: org.id, code: 'OPS' },
    },
    update: {},
    create: {
      organizationId: org.id,
      branchId: branch.id,
      code: 'OPS',
      name: 'Operations',
    },
  });

  const site = await prisma.site.upsert({
    where: {
      organizationId_code: { organizationId: org.id, code: 'SITE-WAREHOUSE-A' },
    },
    update: {
      latitude: -6.7924,
      longitude: 39.2083,
    },
    create: {
      organizationId: org.id,
      branchId: branch.id,
      code: 'SITE-WAREHOUSE-A',
      name: 'Warehouse A — Industrial Area',
      address: 'Dar es Salaam Industrial Area',
      latitude: -6.7924,
      longitude: 39.2083,
      createdBy: admin.id,
    },
  });

  const customer = await prisma.customer.upsert({
    where: {
      organizationId_code: { organizationId: org.id, code: 'CUST-DEMO' },
    },
    update: {
      name: 'Demo Manufacturing Ltd',
      tradingName: 'Demo Mfg',
      tin: '100-111-222',
      vrn: '40-111222-A',
      email: 'security@demo-mfg.co.tz',
      billingEmail: 'billing@demo-mfg.co.tz',
      phone: '+255755000001',
      address: 'Plot 45, Industrial Area, Dar es Salaam',
      city: 'Dar es Salaam',
      region: 'Dar es Salaam',
      country: 'Tanzania',
      contactPerson: 'Jane Doe',
      contactDesignation: 'Security Manager',
      category: 'INDUSTRIAL',
      industry: 'Manufacturing',
      ranking: 'IMPORTANT',
      status: 'ACTIVE',
      serviceTypes: ['GUARD', 'CCTV', 'VISITOR', 'PARKING'],
      slaLevel: 'PREMIUM',
      paymentTerms: 'NET_30',
      paymentMethod: 'BANK_TRANSFER',
      currency: 'TZS',
      invoiceFrequency: 'MONTHLY',
    },
    create: {
      organizationId: org.id,
      code: 'CUST-DEMO',
      name: 'Demo Manufacturing Ltd',
      tradingName: 'Demo Mfg',
      tin: '100-111-222',
      vrn: '40-111222-A',
      email: 'security@demo-mfg.co.tz',
      billingEmail: 'billing@demo-mfg.co.tz',
      phone: '+255755000001',
      address: 'Plot 45, Industrial Area, Dar es Salaam',
      city: 'Dar es Salaam',
      region: 'Dar es Salaam',
      country: 'Tanzania',
      contactPerson: 'Jane Doe',
      contactDesignation: 'Security Manager',
      category: 'INDUSTRIAL',
      industry: 'Manufacturing',
      ranking: 'IMPORTANT',
      status: 'ACTIVE',
      serviceTypes: ['GUARD', 'CCTV', 'VISITOR', 'PARKING'],
      slaLevel: 'PREMIUM',
      paymentTerms: 'NET_30',
      paymentMethod: 'BANK_TRANSFER',
      currency: 'TZS',
      invoiceFrequency: 'MONTHLY',
      createdBy: admin.id,
    },
  });

  await prisma.site.update({
    where: { id: site.id },
    data: { customerId: customer.id },
  });

  // Module 6-M — multi-contact directory for CUST-DEMO
  const demoPrimaryContact = await prisma.customerContact.findFirst({
    where: {
      organizationId: org.id,
      customerId: customer.id,
      isPrimary: true,
    },
  });
  if (!demoPrimaryContact) {
    await prisma.customerContact.create({
      data: {
        organizationId: org.id,
        customerId: customer.id,
        fullName: 'Jane Doe',
        designation: 'Security Manager',
        role: 'SECURITY',
        email: 'jane.doe@demo-mfg.co.tz',
        phone: '+255755000001',
        isPrimary: true,
        createdBy: admin.id,
      },
    });
  }
  const marketingOfficer = await prisma.user.findUnique({
    where: { email: 'marketing1@highlink.co.tz' },
  });
  const campaignGuard = await prisma.marketingCampaign.upsert({
    where: {
      organizationId_code: { organizationId: org.id, code: 'CMPG-GUARD-2026' },
    },
    update: { name: 'Guard services Q3', isActive: true },
    create: {
      organizationId: org.id,
      code: 'CMPG-GUARD-2026',
      name: 'Guard services Q3',
      channel: 'EVENT',
      notes: 'Demo campaign for Portal 35.19',
      createdBy: marketingOfficer?.id ?? admin.id,
    },
  });
  await prisma.marketingLead.upsert({
    where: {
      organizationId_code: { organizationId: org.id, code: 'LD-DEMO-001' },
    },
    update: {},
    create: {
      organizationId: org.id,
      code: 'LD-DEMO-001',
      companyName: 'Kilimanjaro Logistics Ltd',
      contactName: 'Amina Juma',
      contactEmail: 'amina@kili-logistics.tz',
      contactPhone: '+255755000301',
      source: 'WALK_IN',
      stage: 'QUALIFIED',
      ownerUserId: marketingOfficer?.id ?? admin.id,
      estimatedValue: 3200000,
      notes: 'Warehouse coverage enquiry',
      createdBy: marketingOfficer?.id ?? admin.id,
    },
  });
  const leadSurvey = await prisma.marketingLead.upsert({
    where: {
      organizationId_code: { organizationId: org.id, code: 'LD-DEMO-002' },
    },
    update: {},
    create: {
      organizationId: org.id,
      code: 'LD-DEMO-002',
      companyName: 'Mikocheni Clinic Group',
      contactName: 'Dr. Hassan',
      contactPhone: '+255755000302',
      source: 'CAMPAIGN',
      stage: 'SURVEY_DONE',
      campaignId: campaignGuard.id,
      ownerUserId: marketingOfficer?.id ?? admin.id,
      estimatedValue: 1800000,
      createdBy: marketingOfficer?.id ?? admin.id,
    },
  });
  if (
    !(await prisma.marketingSiteSurvey.findFirst({
      where: { organizationId: org.id, leadId: leadSurvey.id },
    }))
  ) {
    await prisma.marketingSiteSurvey.create({
      data: {
        organizationId: org.id,
        leadId: leadSurvey.id,
        siteAddress: 'Mikocheni Light Industrial, DSM',
        scheduledAt: new Date('2026-08-10T08:00:00Z'),
        completedAt: new Date('2026-08-10T10:30:00Z'),
        status: 'COMPLETED',
        outcome: 'Viable — 4 posts + CCTV recommended',
        officerName: 'Mark Marketing',
        createdBy: marketingOfficer?.id ?? admin.id,
      },
    });
  }
  const leadWon = await prisma.marketingLead.upsert({
    where: {
      organizationId_code: { organizationId: org.id, code: 'LD-DEMO-003' },
    },
    update: {
      customerId: customer.id,
      customerCode: 'CUST-DEMO',
      stage: 'WON',
    },
    create: {
      organizationId: org.id,
      code: 'LD-DEMO-003',
      companyName: 'Demo Manufacturing Co',
      contactName: 'Jane Doe',
      contactEmail: 'jane.doe@demo-mfg.co.tz',
      source: 'REFERRAL',
      stage: 'WON',
      referrerName: 'Referral — Asha Mwinyi',
      referrerType: 'CUSTOMER',
      ownerUserId: marketingOfficer?.id ?? admin.id,
      estimatedValue: 4500000,
      customerId: customer.id,
      customerCode: 'CUST-DEMO',
      wonAt: new Date('2026-07-01T10:00:00Z'),
      notes: 'Converted to CUST-DEMO (seed showcase)',
      createdBy: marketingOfficer?.id ?? admin.id,
    },
  });
  if (
    !(await prisma.marketingQuote.findFirst({
      where: { organizationId: org.id, quoteNumber: 'QT-DEMO-001' },
    }))
  ) {
    await prisma.marketingQuote.create({
      data: {
        organizationId: org.id,
        leadId: leadWon.id,
        quoteNumber: 'QT-DEMO-001',
        kind: 'PROPOSAL',
        status: 'ACCEPTED',
        amount: 4500000,
        serviceTypes: ['SECURITY_GUARD'],
        sentAt: new Date('2026-06-20T09:00:00Z'),
        decidedAt: new Date('2026-06-28T09:00:00Z'),
        createdBy: marketingOfficer?.id ?? admin.id,
      },
    });
  }
  const existingDemoCommission = await prisma.marketingCommission.findFirst({
    where: { organizationId: org.id, leadId: leadWon.id, beneficiary: 'Asha Mwinyi' },
  });
  if (!existingDemoCommission) {
    await prisma.marketingCommission.create({
      data: {
        organizationId: org.id,
        leadId: leadWon.id,
        beneficiary: 'Asha Mwinyi',
        referrerType: 'CUSTOMER',
        amount: 225000,
        status: 'PENDING',
        notes: 'Referral commission on CUST-DEMO win — accrue in portal; pay via Finance',
        createdBy: bdOfficer?.id ?? marketingOfficer?.id ?? admin.id,
      },
    });
  } else if (
    existingDemoCommission.status === 'PENDING' &&
    existingDemoCommission.createdBy === (marketingOfficer?.id ?? admin.id)
  ) {
    // Demo SoD: a second BD officer created the referral so marketing1 can accrue it.
    await prisma.marketingCommission.update({
      where: { id: existingDemoCommission.id },
      data: { createdBy: bdOfficer?.id ?? existingDemoCommission.createdBy },
    });
  }

  const demoBillingContact = await prisma.customerContact.findFirst({
    where: {
      organizationId: org.id,
      customerId: customer.id,
      role: 'BILLING',
      email: 'billing@demo-mfg.co.tz',
    },
  });
  if (!demoBillingContact) {
    await prisma.customerContact.create({
      data: {
        organizationId: org.id,
        customerId: customer.id,
        fullName: 'Asha Mwinyi',
        designation: 'Accounts Officer',
        role: 'BILLING',
        email: 'billing@demo-mfg.co.tz',
        phone: '+255755000010',
        isPrimary: false,
        createdBy: admin.id,
      },
    });
  }

  const gate = await prisma.gate.upsert({
    where: {
      organizationId_siteId_code: {
        organizationId: org.id,
        siteId: site.id,
        code: 'GATE-MAIN',
      },
    },
    update: {},
    create: {
      organizationId: org.id,
      siteId: site.id,
      code: 'GATE-MAIN',
      name: 'Main Gate',
      gateType: 'MIXED',
      createdBy: admin.id,
    },
  });

  const vehicleGate = await prisma.gate.upsert({
    where: {
      organizationId_siteId_code: {
        organizationId: org.id,
        siteId: site.id,
        code: 'GATE-VEHICLE',
      },
    },
    update: {},
    create: {
      organizationId: org.id,
      siteId: site.id,
      code: 'GATE-VEHICLE',
      name: 'Vehicle Gate',
      gateType: 'VEHICLE',
      createdBy: admin.id,
    },
  });

  const portalRole = await prisma.role.findFirstOrThrow({
    where: { organizationId: org.id, code: 'CUSTOMER_PORTAL' },
  });
  const customerEmployeeRole = await prisma.role.findFirstOrThrow({
    where: { organizationId: org.id, code: 'CUSTOMER_EMPLOYEE' },
  });

  const portalUser = await prisma.user.upsert({
    where: { email: 'portal@demo-mfg.co.tz' },
    update: {
      customerId: customer.id,
      // Module 12-E — host notify smoke (SMS + EMAIL on gate deny)
      phone: '+255755000200',
    },
    create: {
      email: 'portal@demo-mfg.co.tz',
      fullName: 'Demo Manufacturing Portal',
      phone: '+255755000200',
      passwordHash,
      organizationId: org.id,
      customerId: customer.id,
      roles: { create: [{ roleId: portalRole.id }] },
    },
  });

  // Portal 35.9 — Jane Doe self-access login (linked to EMP-1001).
  const janeEmployeeUser = await prisma.user.upsert({
    where: { email: 'jane.doe@demo-mfg.co.tz' },
    update: { customerId: customer.id },
    create: {
      email: 'jane.doe@demo-mfg.co.tz',
      fullName: 'Jane Doe',
      passwordHash,
      organizationId: org.id,
      customerId: customer.id,
      roles: { create: [{ roleId: customerEmployeeRole.id }] },
    },
  });
  // Ensure role binding if user already existed without CUSTOMER_EMPLOYEE.
  await prisma.userRole.upsert({
    where: {
      userId_roleId: {
        userId: janeEmployeeUser.id,
        roleId: customerEmployeeRole.id,
      },
    },
    update: {},
    create: {
      userId: janeEmployeeUser.id,
      roleId: customerEmployeeRole.id,
    },
  });

  const customerEmployee = await prisma.customerEmployee.upsert({
    where: {
      customerId_email: {
        customerId: customer.id,
        email: 'jane.doe@demo-mfg.co.tz',
      },
    },
    update: { userId: janeEmployeeUser.id },
    create: {
      organizationId: org.id,
      customerId: customer.id,
      userId: janeEmployeeUser.id,
      employeeNumber: 'EMP-1001',
      fullName: 'Jane Doe',
      email: 'jane.doe@demo-mfg.co.tz',
      phone: '+255755000100',
      department: 'Logistics',
      accessCardRef: 'CARD-EMP-1001',
      createdBy: admin.id,
    },
  });

  const existingSr = await prisma.customerServiceRequest.findFirst({
    where: {
      organizationId: org.id,
      referenceNumber: 'SR-00001',
    },
  });
  if (!existingSr) {
    await prisma.customerServiceRequest.create({
      data: {
        organizationId: org.id,
        customerId: customer.id,
        referenceNumber: 'SR-00001',
        category: 'COVERAGE',
        urgency: 'SAME_DAY',
        status: 'OPEN',
        title: 'Demo: Extra coverage on night shift',
        description:
          'Warehouse A needs one additional guard on the night shift this week due to inventory stocktake. Callback the site supervisor.',
        siteId: site.id,
        callbackPhone: '+255755000200',
        createdBy: portalUser.id,
      },
    });
  }

  const supportSeeds: Array<{
    referenceNumber: string;
    category: 'PARKING' | 'SUPPLIER' | 'PAYROLL' | 'INCIDENT' | 'VISITOR';
    title: string;
    description: string;
  }> = [
    {
      referenceNumber: 'SR-PARK-001',
      category: 'PARKING',
      title: 'Caller: visitor bay blocked at warehouse',
      description:
        'Inbound call — customer employee cannot park in visitor bays. Log only; parking ledger stays Portal 35.12.',
    },
    {
      referenceNumber: 'SR-SUP-001',
      category: 'SUPPLIER',
      title: 'Caller: uniform PO delivery status',
      description:
        'Inbound supplier inquiry about PO timing. Vendor portal stays 35.17; this is the helpdesk log.',
    },
    {
      referenceNumber: 'SR-PAY-001',
      category: 'PAYROLL',
      title: 'Caller: e-payroll due date for last cycle',
      description:
        'Customer payroll officer asked when payslips release. Calculation stays Portal 35.16.',
    },
    {
      referenceNumber: 'SR-INC-001',
      category: 'INCIDENT',
      title: 'Caller: suspected tailgating at GATE-MAIN',
      description:
        'Call Centre log for Branch Ops incident escalation. Escalate from /callcentre/tickets.',
    },
  ];
  for (const s of supportSeeds) {
    const exists = await prisma.customerServiceRequest.findFirst({
      where: { organizationId: org.id, referenceNumber: s.referenceNumber },
    });
    if (!exists) {
      await prisma.customerServiceRequest.create({
        data: {
          organizationId: org.id,
          customerId: customer.id,
          referenceNumber: s.referenceNumber,
          category: s.category,
          urgency: 'THIS_WEEK',
          status: 'OPEN',
          title: s.title,
          description: s.description,
          siteId: site.id,
          createdBy: portalUser.id,
        },
      });
    }
  }

  // Module 6-B — demo customer complaint (distinct from SR tickets).
  const existingCmp = await prisma.customerComplaint.findFirst({
    where: {
      organizationId: org.id,
      referenceNumber: 'CMP-00001',
    },
  });
  if (!existingCmp) {
    await prisma.customerComplaint.create({
      data: {
        organizationId: org.id,
        customerId: customer.id,
        referenceNumber: 'CMP-00001',
        category: 'SERVICE_QUALITY',
        severity: 'HIGH',
        status: 'OPEN',
        title: 'Demo: Night patrol missed checkpoint',
        description:
          'Customer reports that the night patrol missed the warehouse rear checkpoint twice this week. Request investigation and feedback.',
        siteId: site.id,
        callbackPhone: '+255755000200',
        createdBy: portalUser.id,
      },
    });
  }

  // External E3 — approved owner/driver (separate from Jane CUSTOMER_EMPLOYEE).
  const vehicleOwnerRole = await prisma.role.findFirstOrThrow({
    where: { organizationId: org.id, code: 'VEHICLE_OWNER' },
  });
  const vehicleOwnerUser = await prisma.user.upsert({
    where: { email: 'owner1@highlink.co.tz' },
    update: {},
    create: {
      email: 'owner1@highlink.co.tz',
      fullName: 'Amina Vehicle Owner',
      passwordHash,
      organizationId: org.id,
      roles: { create: [{ roleId: vehicleOwnerRole.id }] },
    },
  });
  await prisma.userRole.upsert({
    where: {
      userId_roleId: {
        userId: vehicleOwnerUser.id,
        roleId: vehicleOwnerRole.id,
      },
    },
    update: {},
    create: {
      userId: vehicleOwnerUser.id,
      roleId: vehicleOwnerRole.id,
    },
  });

  const vehicle = await prisma.vehicle.upsert({
    where: {
      organizationId_plateNumber: {
        organizationId: org.id,
        plateNumber: 'T123ABC',
      },
    },
    update: {
      userId: vehicleOwnerUser.id,
      ownerName: 'Amina Vehicle Owner',
      rfidTagRef: 'RFID-DEMO-T123',
      parkingCategory: 'CUSTOMER',
      driverName: 'Amina Vehicle Owner',
      driverPhone: '+255755000100',
    },
    create: {
      organizationId: org.id,
      customerId: customer.id,
      userId: vehicleOwnerUser.id,
      plateNumber: 'T123ABC',
      vehicleType: 'CAR',
      parkingCategory: 'CUSTOMER',
      make: 'Toyota',
      model: 'Corolla',
      color: 'White',
      ownerName: 'Amina Vehicle Owner',
      ownerPhone: '+255755000100',
      driverName: 'Amina Vehicle Owner',
      driverPhone: '+255755000100',
      rfidTagRef: 'RFID-DEMO-T123',
      createdBy: admin.id,
    },
  });

  const permitValidFrom = new Date();
  const permitValidUntil = new Date();
  permitValidUntil.setFullYear(permitValidUntil.getFullYear() + 1);

  await prisma.parkingPermit.upsert({
    where: {
      organizationId_permitNumber: {
        organizationId: org.id,
        permitNumber: 'PRM-DEMO-001',
      },
    },
    update: {
      status: 'ACTIVE',
      validFrom: permitValidFrom,
      validUntil: permitValidUntil,
      // Module 13-B / 13-O — demo monthly subscription fee
      feeAmount: 150000,
      currency: 'TZS',
      billingPeriod: 'MONTHLY',
      unitRate: 150000,
      quantity: 1,
      discountAmount: null,
      penaltyAmount: null,
    },
    create: {
      organizationId: org.id,
      vehicleId: vehicle.id,
      siteId: site.id,
      permitNumber: 'PRM-DEMO-001',
      permitType: 'EMPLOYEE',
      status: 'ACTIVE',
      validFrom: permitValidFrom,
      validUntil: permitValidUntil,
      feeAmount: 150000,
      currency: 'TZS',
      billingPeriod: 'MONTHLY',
      unitRate: 150000,
      quantity: 1,
      createdBy: admin.id,
    },
  });

  // Module 13-J — demo parking bays at warehouse (manual + AUTO mix)
  const demoSpaces: Array<{
    code: string;
    spaceType:
      | 'EMPLOYEE'
      | 'VISITOR'
      | 'VIP'
      | 'CONTRACTOR'
      | 'SUPPLIER'
      | 'FLEET'
      | 'RESERVED'
      | 'DISABLED'
      | 'TEMPORARY'
      | 'OVERFLOW';
    allocationMode: 'MANUAL' | 'AUTO';
    label: string;
  }> = [
    {
      code: 'W-E01',
      spaceType: 'EMPLOYEE',
      allocationMode: 'AUTO',
      label: 'Employee bay 1',
    },
    {
      code: 'W-E02',
      spaceType: 'EMPLOYEE',
      allocationMode: 'MANUAL',
      label: 'Employee bay 2',
    },
    {
      code: 'W-V01',
      spaceType: 'VISITOR',
      allocationMode: 'AUTO',
      label: 'Visitor bay 1',
    },
    {
      code: 'W-VIP1',
      spaceType: 'VIP',
      allocationMode: 'MANUAL',
      label: 'VIP bay',
    },
    {
      code: 'W-C01',
      spaceType: 'CONTRACTOR',
      allocationMode: 'AUTO',
      label: 'Contractor bay',
    },
    {
      code: 'W-S01',
      spaceType: 'SUPPLIER',
      allocationMode: 'MANUAL',
      label: 'Supplier bay',
    },
    {
      code: 'W-F01',
      spaceType: 'FLEET',
      allocationMode: 'AUTO',
      label: 'Fleet bay',
    },
    {
      code: 'W-R01',
      spaceType: 'RESERVED',
      allocationMode: 'MANUAL',
      label: 'Reserved bay',
    },
    {
      code: 'W-D01',
      spaceType: 'DISABLED',
      allocationMode: 'MANUAL',
      label: 'Accessible bay',
    },
    {
      code: 'W-T01',
      spaceType: 'TEMPORARY',
      allocationMode: 'AUTO',
      label: 'Temporary bay',
    },
    {
      code: 'W-O01',
      spaceType: 'OVERFLOW',
      allocationMode: 'AUTO',
      label: 'Overflow bay',
    },
  ];
  for (const sp of demoSpaces) {
    const sharedTypes = new Set([
      'FLEET',
      'OVERFLOW',
      'DISABLED',
      'TEMPORARY',
    ]);
    const bayCustomerId = sharedTypes.has(sp.spaceType) ? null : customer.id;
    const exists = await prisma.parkingSpace.findFirst({
      where: {
        organizationId: org.id,
        siteId: site.id,
        code: sp.code,
      },
    });
    if (exists) {
      await prisma.parkingSpace.update({
        where: { id: exists.id },
        data: {
          spaceType: sp.spaceType,
          allocationMode: sp.allocationMode,
          label: sp.label,
          customerId: bayCustomerId,
          isActive: true,
        },
      });
    } else {
      await prisma.parkingSpace.create({
        data: {
          organizationId: org.id,
          siteId: site.id,
          customerId: bayCustomerId,
          code: sp.code,
          label: sp.label,
          spaceType: sp.spaceType,
          allocationMode: sp.allocationMode,
          createdBy: admin.id,
        },
      });
    }
  }

  // ── Rich CUST-DEMO data for Customer Portal UI showcase ──
  const siteOffice = await prisma.site.upsert({
    where: {
      organizationId_code: { organizationId: org.id, code: 'SITE-OFFICE-DEMO' },
    },
    update: {
      customerId: customer.id,
      name: 'Demo HQ Offices',
      address: 'Samora Avenue, Dar es Salaam',
      isActive: true,
    },
    create: {
      organizationId: org.id,
      branchId: branch.id,
      customerId: customer.id,
      code: 'SITE-OFFICE-DEMO',
      name: 'Demo HQ Offices',
      address: 'Samora Avenue, Dar es Salaam',
      latitude: -6.8161,
      longitude: 39.2803,
      createdBy: admin.id,
    },
  });

  // §4 Phase 7 — ABAC viewing hierarchy (UserSiteAccess / UserBranchAccess → JWT claims)
  const field1User = await prisma.user.findUniqueOrThrow({
    where: { email: 'field1@highlink.co.tz' },
  });
  const bom1User = await prisma.user.findUniqueOrThrow({
    where: { email: 'bom1@highlink.co.tz' },
  });
  for (const userId of [supervisorUser.id, field1User.id, guardUser.id]) {
    await prisma.userSiteAccess.upsert({
      where: {
        userId_siteId: { userId, siteId: site.id },
      },
      update: {},
      create: { userId, siteId: site.id },
    });
  }
  // BOM: branch ACL only — A7 expands branch→sites at login/refresh (no UserSiteAccess).
  await prisma.userBranchAccess.upsert({
    where: {
      userId_branchId: { userId: bom1User.id, branchId: branch.id },
    },
    update: {},
    create: { userId: bom1User.id, branchId: branch.id },
  });
  // Clear any legacy seed-expanded site rows so branch-only ACL is the truth.
  await prisma.userSiteAccess.deleteMany({
    where: { userId: bom1User.id },
  });

  // §35.23 — Technical / Business Development managers are branch-scoped.
  // (Regional Manager is an org-wide viewer role, no ACL rows needed.)
  for (const email of ['tech1@highlink.co.tz', 'bdm1@highlink.co.tz']) {
    const branchUser = await prisma.user.findUnique({ where: { email } });
    if (!branchUser) continue;
    await prisma.userBranchAccess.upsert({
      where: {
        userId_branchId: { userId: branchUser.id, branchId: branch.id },
      },
      update: {},
      create: { userId: branchUser.id, branchId: branch.id },
    });
    await prisma.userSiteAccess.deleteMany({
      where: { userId: branchUser.id },
    });
  }

  const contractSeeds: {
    contractNumber: string;
    title: string;
    serviceType: string;
    serviceTypes: string[];
    status: ContractStatus;
    monthlyFee: number;
    guardCount: number;
    startOffsetDays: number;
    endOffsetDays: number;
    sla: string;
    paymentTerms: string;
    contractKind?: string;
    noticePeriodDays?: number;
    invoiceFrequency?: string;
    vatApplicable?: boolean;
    slaLevel?: string;
    renewalDaysBeforeEnd?: number;
  }[] = [
    {
      contractNumber: 'CTR-DEMO-GUARD-2026',
      title: 'Armed & unarmed guard deployment — Warehouse A',
      serviceType: 'SECURITY_GUARD',
      serviceTypes: ['SECURITY_GUARD'],
      status: ContractStatus.ACTIVE,
      monthlyFee: 4_800_000,
      guardCount: 12,
      startOffsetDays: -120,
      endOffsetDays: 245,
      sla: '95% post coverage · response ≤ 30 min',
      paymentTerms: 'NET_30',
      contractKind: 'NEW',
      noticePeriodDays: 30,
      invoiceFrequency: 'MONTHLY',
      vatApplicable: true,
      slaLevel: 'STANDARD',
      renewalDaysBeforeEnd: 90,
    },
    {
      contractNumber: 'CTR-DEMO-CCTV-2026',
      title: 'CCTV monitoring & AI alerts — Warehouse + HQ',
      serviceType: 'CCTV_MONITORING',
      serviceTypes: ['CCTV_MONITORING'],
      status: ContractStatus.ACTIVE,
      monthlyFee: 1_850_000,
      guardCount: 0,
      startOffsetDays: -90,
      endOffsetDays: 40,
      sla: 'Camera uptime ≥ 99% · alert ack ≤ 5 min',
      paymentTerms: 'NET_30',
    },
    {
      contractNumber: 'CTR-DEMO-VISITOR-2026',
      title: 'Visitor appointment & gate verification',
      serviceType: 'VISITOR_MANAGEMENT',
      serviceTypes: ['VISITOR_MANAGEMENT'],
      status: ContractStatus.ACTIVE,
      monthlyFee: 650_000,
      guardCount: 0,
      startOffsetDays: -60,
      endOffsetDays: 305,
      sla: 'Code issuance ≤ 2 min · gate verify ≤ 30 sec',
      paymentTerms: 'NET_45',
    },
    {
      contractNumber: 'CTR-DEMO-PARK-2026',
      title: 'Parking permits & ANPR gate control',
      serviceType: 'PARKING',
      serviceTypes: ['PARKING'],
      status: ContractStatus.EXPIRING,
      monthlyFee: 420_000,
      guardCount: 0,
      startOffsetDays: -300,
      endOffsetDays: 25,
      sla: 'Permit activation same day · blacklist sync hourly',
      paymentTerms: 'ON_INVOICE',
    },
    {
      contractNumber: 'CTR-DEMO-ACCESS-DRAFT',
      title: 'Customer employee access control — expansion',
      serviceType: 'ACCESS_CONTROL',
      serviceTypes: ['ACCESS_CONTROL', 'VISITOR_MANAGEMENT'],
      status: ContractStatus.DRAFT,
      monthlyFee: 980_000,
      guardCount: 0,
      startOffsetDays: 14,
      endOffsetDays: 379,
      sla: 'Draft — pending commercial approval',
      paymentTerms: 'NET_30',
    },
    {
      contractNumber: 'CTR-DEMO-PAYROLL-2026',
      title: 'Customer employee payroll service — CUST-DEMO',
      serviceType: 'CUSTOMER_PAYROLL',
      serviceTypes: ['CUSTOMER_PAYROLL'],
      status: ContractStatus.ACTIVE,
      monthlyFee: 930_000,
      guardCount: 0,
      startOffsetDays: -90,
      endOffsetDays: 275,
      sla: 'Payslips generated by 25th · e-payroll due 1st if invoice paid',
      paymentTerms: 'NET_30',
    },
  ];

  for (const c of contractSeeds) {
    const start = new Date();
    start.setUTCDate(start.getUTCDate() + c.startOffsetDays);
    start.setUTCHours(0, 0, 0, 0);
    const end = new Date();
    end.setUTCDate(end.getUTCDate() + c.endOffsetDays);
    end.setUTCHours(0, 0, 0, 0);
    let renewalDate: Date | null = null;
    if (c.renewalDaysBeforeEnd != null) {
      renewalDate = new Date(end);
      renewalDate.setUTCDate(renewalDate.getUTCDate() - c.renewalDaysBeforeEnd);
      renewalDate.setUTCHours(0, 0, 0, 0);
    }
    const commercialFields = {
      contractKind: c.contractKind ?? 'NEW',
      noticePeriodDays: c.noticePeriodDays ?? 30,
      invoiceFrequency: c.invoiceFrequency ?? 'MONTHLY',
      vatApplicable: c.vatApplicable ?? true,
      slaLevel: c.slaLevel ?? 'STANDARD',
      renewalDate,
    };
    await prisma.contract.upsert({
      where: {
        organizationId_contractNumber: {
          organizationId: org.id,
          contractNumber: c.contractNumber,
        },
      },
      update: {
        title: c.title,
        serviceType: c.serviceType,
        serviceTypes: c.serviceTypes,
        status: c.status,
        startDate: start,
        endDate: end,
        monthlyFee: c.monthlyFee,
        guardCount: c.guardCount,
        slaTerms: c.sla,
        currency: 'TZS',
        paymentTerms: c.paymentTerms,
        ...commercialFields,
      },
      create: {
        organizationId: org.id,
        customerId: customer.id,
        contractNumber: c.contractNumber,
        title: c.title,
        serviceType: c.serviceType,
        serviceTypes: c.serviceTypes,
        status: c.status,
        startDate: start,
        endDate: end,
        monthlyFee: c.monthlyFee,
        currency: 'TZS',
        paymentTerms: c.paymentTerms,
        guardCount: c.guardCount,
        slaTerms: c.sla,
        createdBy: admin.id,
        ...commercialFields,
      },
    });
  }

  // B2: Contract ↔ Sites — link CUST-DEMO contracts to warehouse / office sites
  const demoContracts = await prisma.contract.findMany({
    where: {
      organizationId: org.id,
      customerId: customer.id,
      contractNumber: {
        in: [
          'CTR-DEMO-GUARD-2026',
          'CTR-DEMO-CCTV-2026',
          'CTR-DEMO-VISITOR-2026',
          'CTR-DEMO-PARK-2026',
          'CTR-DEMO-ACCESS-DRAFT',
          'CTR-DEMO-PAYROLL-2026',
        ],
      },
    },
    select: { id: true, contractNumber: true },
  });
  const contractIdByNumber = Object.fromEntries(
    demoContracts.map((c) => [c.contractNumber, c.id]),
  );
  const contractSiteLinks: Array<{ contractNumber: string; siteId: string }> =
    [];
  for (const num of [
    'CTR-DEMO-GUARD-2026',
    'CTR-DEMO-CCTV-2026',
    'CTR-DEMO-VISITOR-2026',
    'CTR-DEMO-PARK-2026',
  ] as const) {
    if (contractIdByNumber[num]) {
      contractSiteLinks.push({
        contractNumber: num,
        siteId: site.id,
      });
    }
  }
  for (const num of [
    'CTR-DEMO-CCTV-2026',
    'CTR-DEMO-ACCESS-DRAFT',
  ] as const) {
    if (contractIdByNumber[num]) {
      contractSiteLinks.push({
        contractNumber: num,
        siteId: siteOffice.id,
      });
    }
  }
  for (const link of contractSiteLinks) {
    const contractId = contractIdByNumber[link.contractNumber];
    if (!contractId) continue;
    await prisma.contractSite.upsert({
      where: {
        contractId_siteId: {
          contractId,
          siteId: link.siteId,
        },
      },
      update: {},
      create: {
        organizationId: org.id,
        contractId,
        siteId: link.siteId,
      },
    });
  }

  const staffSeeds = [
    {
      email: 'jane.doe@demo-mfg.co.tz',
      employeeNumber: 'EMP-1001',
      fullName: 'Jane Doe',
      phone: '+255755000100',
      department: 'Logistics',
      accessLevel: 'STANDARD' as const,
      accessCardRef: 'CARD-EMP-1001',
    },
    {
      email: 'peter.mwangi@demo-mfg.co.tz',
      employeeNumber: 'EMP-1002',
      fullName: 'Peter Mwangi',
      phone: '+255755000101',
      department: 'Security Office',
      accessLevel: 'ELEVATED' as const,
      accessCardRef: 'CARD-EMP-1002',
    },
    {
      email: 'aisha.hassan@demo-mfg.co.tz',
      employeeNumber: 'EMP-1003',
      fullName: 'Aisha Hassan',
      phone: '+255755000102',
      department: 'Finance',
      accessLevel: 'RESTRICTED' as const,
      accessCardRef: 'CARD-EMP-1003',
    },
    {
      email: 'joseph.kim@demo-mfg.co.tz',
      employeeNumber: 'EMP-1004',
      fullName: 'Joseph Kimaro',
      phone: '+255755000103',
      department: 'Operations',
      accessLevel: 'STANDARD' as const,
      accessCardRef: 'CARD-EMP-1004',
    },
    {
      email: 'grace.nelly@demo-mfg.co.tz',
      employeeNumber: 'EMP-1005',
      fullName: 'Grace Nelly',
      phone: '+255755000104',
      department: 'HR',
      accessLevel: 'STANDARD' as const,
      accessCardRef: 'CARD-EMP-1005',
    },
  ];
  for (const s of staffSeeds) {
    await prisma.customerEmployee.upsert({
      where: {
        customerId_email: { customerId: customer.id, email: s.email },
      },
      update: {
        fullName: s.fullName,
        phone: s.phone,
        department: s.department,
        accessLevel: s.accessLevel,
        accessCardRef: s.accessCardRef,
        employeeNumber: s.employeeNumber,
        isActive: true,
      },
      create: {
        organizationId: org.id,
        customerId: customer.id,
        ...s,
        createdBy: admin.id,
      },
    });
  }

  // Customer payroll completeness — give every demo customer employee an
  // active salary assignment and payment refs, otherwise a customer cycle
  // silently skips most of the roster and the customer's own payslips page
  // looks empty. Jane keeps her richer dedicated assignment below.
  const customerStaffPay: Record<
    string,
    { basic: number; allowances: Record<string, number> }
  > = {
    'EMP-1002': { basic: 900000, allowances: { TRANSPORT: 60000, MEAL: 30000 } },
    'EMP-1003': { basic: 720000, allowances: { TRANSPORT: 45000, MEAL: 25000 } },
    'EMP-1004': { basic: 680000, allowances: { TRANSPORT: 40000, MEAL: 25000 } },
    'EMP-1005': { basic: 650000, allowances: { TRANSPORT: 40000, MEAL: 25000 } },
  };
  for (const s of staffSeeds) {
    const pay = customerStaffPay[s.employeeNumber];
    if (!pay) continue;
    const emp = await prisma.customerEmployee.findFirst({
      where: {
        organizationId: org.id,
        customerId: customer.id,
        employeeNumber: s.employeeNumber,
      },
    });
    if (!emp) continue;
    await prisma.customerEmployee.update({
      where: { id: emp.id },
      data: {
        bankAccountRef: `01234567${s.employeeNumber.slice(-4)}`,
        bankName: 'CRDB Bank',
        mobileMoneyRef: s.phone,
        mobileMoneyProvider: 'M-PESA',
      },
    });
    const existingStaffSalary =
      await prisma.customerSalaryAssignment.findFirst({
        where: { customerEmployeeId: emp.id, isActive: true },
      });
    if (!existingStaffSalary) {
      await prisma.customerSalaryAssignment.create({
        data: {
          organizationId: org.id,
          customerId: customer.id,
          customerEmployeeId: emp.id,
          basicSalary: pay.basic,
          currency: 'TZS',
          hourlyRate: Math.round(pay.basic / 176),
          allowances: pay.allowances,
          effectiveFrom: new Date('2024-01-01'),
          createdBy: admin.id,
        },
      });
    }
  }

  // Demo weekday presence for the current month so customer payroll does not
  // look like a mass-absence month. Idempotent via a stable clientEventId.
  const payrollDemoStaff = await prisma.customerEmployee.findMany({
    where: {
      organizationId: org.id,
      customerId: customer.id,
      employeeNumber: {
        in: ['EMP-1001', ...Object.keys(customerStaffPay)],
      },
    },
  });
  const demoDayStart = new Date();
  demoDayStart.setUTCHours(0, 0, 0, 0);
  for (const emp of payrollDemoStaff) {
    for (let day = 1; day <= demoDayStart.getUTCDate(); day += 1) {
      const at = new Date(
        Date.UTC(
          demoDayStart.getUTCFullYear(),
          demoDayStart.getUTCMonth(),
          day,
          8,
          0,
          0,
        ),
      );
      const weekday = at.getUTCDay();
      if (weekday === 0 || weekday === 6) continue;
      if (at.getTime() > Date.now()) continue;
      const clientEventId = `seed-cpay-${emp.employeeNumber}-${at
        .toISOString()
        .slice(0, 10)}`;
      const existingEntry = await prisma.accessEntry.findFirst({
        where: { organizationId: org.id, clientEventId },
      });
      if (existingEntry) continue;
      await prisma.accessEntry.create({
        data: {
          organizationId: org.id,
          customerId: customer.id,
          employeeId: emp.id,
          siteId: site.id,
          entryType: 'CHECK_IN',
          accessMethod: 'CARD',
          recordedBy: admin.id,
          recordedAt: at,
          clientEventId,
        },
      });
    }
  }

  // Module 11-C — Jane limited to SITE-WAREHOUSE-A; others unrestricted (no grant rows)
  const janeEmp = await prisma.customerEmployee.findFirst({
    where: {
      customerId: customer.id,
      organizationId: org.id,
      employeeNumber: 'EMP-1001',
    },
  });
  if (janeEmp) {
    await prisma.customerEmployeeSiteAccess.deleteMany({
      where: { employeeId: janeEmp.id, organizationId: org.id },
    });
    await prisma.customerEmployeeSiteAccess.create({
      data: {
        organizationId: org.id,
        customerId: customer.id,
        employeeId: janeEmp.id,
        siteId: site.id,
        createdBy: admin.id,
      },
    });
  }

  // Demo access check-in/out for Customer Portal Staff access page
  const demoAccessStaff = await prisma.customerEmployee.findMany({
    where: { customerId: customer.id, organizationId: org.id },
    orderBy: { employeeNumber: 'asc' },
    take: 4,
  });
  const existingAccessDemo = await prisma.accessEntry.findFirst({
    where: {
      organizationId: org.id,
      customerId: customer.id,
      clientEventId: 'seed-access-demo-jane-in',
    },
  });
  if (!existingAccessDemo && demoAccessStaff.length > 0) {
    const nowAccess = new Date();
    const events: {
      employeeId: string;
      entryType: 'CHECK_IN' | 'CHECK_OUT';
      method: 'CARD' | 'QR' | 'BIOMETRIC';
      hoursAgo: number;
      clientEventId: string;
    }[] = [
      {
        employeeId: demoAccessStaff[0]!.id,
        entryType: 'CHECK_IN',
        method: 'CARD',
        hoursAgo: 2,
        clientEventId: 'seed-access-demo-jane-in',
      },
      {
        employeeId: demoAccessStaff[1]?.id ?? demoAccessStaff[0]!.id,
        entryType: 'CHECK_IN',
        method: 'QR',
        hoursAgo: 3,
        clientEventId: 'seed-access-demo-peter-in',
      },
      {
        employeeId: demoAccessStaff[2]?.id ?? demoAccessStaff[0]!.id,
        entryType: 'CHECK_OUT',
        method: 'CARD',
        hoursAgo: 5,
        clientEventId: 'seed-access-demo-aisha-out',
      },
      {
        employeeId: demoAccessStaff[3]?.id ?? demoAccessStaff[0]!.id,
        entryType: 'CHECK_IN',
        method: 'BIOMETRIC',
        hoursAgo: 1,
        clientEventId: 'seed-access-demo-joseph-in',
      },
    ];
    for (const ev of events) {
      await prisma.accessEntry.create({
        data: {
          organizationId: org.id,
          customerId: customer.id,
          employeeId: ev.employeeId,
          siteId: site.id,
          gateId: gate.id,
          entryType: ev.entryType,
          accessMethod: ev.method,
          recordedBy: admin.id,
          clientEventId: ev.clientEventId,
          recordedAt: new Date(nowAccess.getTime() - ev.hoursAgo * 3600_000),
        },
      });
    }
  }

  // Parking demo fleet: 10 of each type (CAR / MOTORCYCLE / TRUCK / BUS) for parking-web UI
  type SeedVehType = 'CAR' | 'MOTORCYCLE' | 'TRUCK' | 'BUS';
  type SeedPermitType = 'EMPLOYEE' | 'VISITOR' | 'CONTRACTOR' | 'RESERVED';
  const carMakes = [
    ['Toyota', 'Corolla'],
    ['Nissan', 'X-Trail'],
    ['Honda', 'Fit'],
    ['Suzuki', 'Swift'],
    ['Mazda', 'Demio'],
    ['Hyundai', 'i10'],
    ['Toyota', 'Rav4'],
    ['Volkswagen', 'Polo'],
    ['Ford', 'EcoSport'],
    ['Kia', 'Picanto'],
  ] as const;
  const motoMakes = [
    ['Bajaj', 'Boxer'],
    ['TVS', 'Star'],
    ['Honda', 'Ace'],
    ['Yamaha', 'YBR'],
    ['Suzuki', 'Hayate'],
    ['Bajaj', 'Pulsar'],
    ['Hero', 'Splendor'],
    ['Honda', 'CB125'],
    ['TVS', 'Apache'],
    ['Yamaha', 'Crux'],
  ] as const;
  const truckMakes = [
    ['Isuzu', 'NPR'],
    ['Mitsubishi', 'Canter'],
    ['Toyota', 'Dyna'],
    ['Isuzu', 'FSR'],
    ['Hino', '300'],
    ['FAW', 'Tiger'],
    ['Isuzu', 'NQR'],
    ['Mitsubishi', 'Fuso'],
    ['Sinotruk', 'Howo'],
    ['Tata', 'Ultra'],
  ] as const;
  const busMakes = [
    ['Toyota', 'Coaster'],
    ['Yutong', 'ZK'],
    ['Higer', 'H8'],
    ['Scania', 'K-series'],
    ['Golden Dragon', 'XML'],
    ['Isuzu', 'NQR Bus'],
    ['Volvo', 'B7R'],
    ['King Long', 'XMQ'],
    ['Marcopolo', 'Torino'],
    ['Ashok', 'Leyland'],
  ] as const;
  const owners = [
    'Jane Doe',
    'Peter Mwangi',
    'Aisha Hassan',
    'John Kimaro',
    'Grace Mushi',
    'Demo Manufacturing Fleet',
    'Samuel Okello',
    'Fatuma Ally',
    'David Nyerere',
    'Maria Joseph',
  ];
  const colors = [
    'White',
    'Silver',
    'Black',
    'Blue',
    'Red',
    'Grey',
    'Green',
    'Yellow',
    'Orange',
    'Brown',
  ];

  const vehicleSeeds: {
    plate: string;
    type: SeedVehType;
    make: string;
    model: string;
    color: string;
    owner: string;
    phone: string;
    permit: string;
    permitType: SeedPermitType;
    siteId: string;
  }[] = [
    // Keep classic demo plates first (customer portal / e2e)
    {
      plate: 'T123ABC',
      type: 'CAR',
      make: 'Toyota',
      model: 'Corolla',
      color: 'White',
      owner: 'Amina Vehicle Owner',
      phone: '+255755000100',
      permit: 'PRM-DEMO-001',
      permitType: 'EMPLOYEE',
      siteId: site.id,
    },
    {
      plate: 'T456DEF',
      type: 'CAR',
      make: 'Nissan',
      model: 'X-Trail',
      color: 'Silver',
      owner: 'Peter Mwangi',
      phone: '+255755000101',
      permit: 'PRM-DEMO-002',
      permitType: 'EMPLOYEE',
      siteId: site.id,
    },
    {
      plate: 'T789GHI',
      type: 'TRUCK',
      make: 'Isuzu',
      model: 'NPR',
      color: 'Blue',
      owner: 'Demo Manufacturing Fleet',
      phone: '+255755000001',
      permit: 'PRM-DEMO-003',
      permitType: 'CONTRACTOR',
      siteId: site.id,
    },
    {
      plate: 'T321JKL',
      type: 'MOTORCYCLE',
      make: 'Bajaj',
      model: 'Boxer',
      color: 'Black',
      owner: 'Aisha Hassan',
      phone: '+255755000102',
      permit: 'PRM-DEMO-004',
      permitType: 'EMPLOYEE',
      siteId: siteOffice.id,
    },
  ];

  const pushFleet = (
    type: SeedVehType,
    makes: readonly (readonly [string, string])[],
    platePrefix: string,
    permitPrefix: string,
    permitType: SeedPermitType,
    startIndex: number,
  ) => {
    for (let i = 0; i < 10; i++) {
      const n = i + 1;
      const plate =
        type === 'CAR' && n <= 2
          ? vehicleSeeds[n - 1]!.plate // already seeded classic cars
          : type === 'TRUCK' && n === 1
            ? 'T789GHI'
            : type === 'MOTORCYCLE' && n === 1
              ? 'T321JKL'
              : `${platePrefix}${String(n).padStart(2, '0')}`;
      const permit =
        type === 'CAR' && n <= 2
          ? `PRM-DEMO-00${n}`
          : type === 'TRUCK' && n === 1
            ? 'PRM-DEMO-003'
            : type === 'MOTORCYCLE' && n === 1
              ? 'PRM-DEMO-004'
              : `${permitPrefix}${String(n).padStart(2, '0')}`;
      // Skip duplicates already in vehicleSeeds (classic 4)
      if (vehicleSeeds.some((v) => v.plate === plate)) continue;
      const [make, model] = makes[i]!;
      vehicleSeeds.push({
        plate,
        type,
        make,
        model,
        color: colors[i]!,
        owner: owners[i]!,
        phone: `+25575501${platePrefix.slice(-2)}${String(n).padStart(2, '0')}`.slice(0, 13),
        permit,
        permitType,
        siteId: n % 2 === 0 ? siteOffice.id : site.id,
      });
    }
  };

  pushFleet('CAR', carMakes, 'T1CAR', 'PRM-CAR-', 'EMPLOYEE', 0);
  pushFleet('MOTORCYCLE', motoMakes, 'T2MTO', 'PRM-MTO-', 'EMPLOYEE', 0);
  pushFleet('TRUCK', truckMakes, 'T3TRK', 'PRM-TRK-', 'CONTRACTOR', 0);
  pushFleet('BUS', busMakes, 'T4BUS', 'PRM-BUS-', 'RESERVED', 0);

  // Ensure exactly 10 of each type (fill any gaps if classic plates consumed slots)
  const ensureTen = (
    type: SeedVehType,
    makes: readonly (readonly [string, string])[],
    platePrefix: string,
    permitPrefix: string,
    permitType: SeedPermitType,
  ) => {
    let count = vehicleSeeds.filter((v) => v.type === type).length;
    let i = 1;
    while (count < 10 && i <= 20) {
      const plate = `${platePrefix}${String(i).padStart(2, '0')}`;
      if (!vehicleSeeds.some((v) => v.plate === plate)) {
        const [make, model] = makes[(i - 1) % makes.length]!;
        vehicleSeeds.push({
          plate,
          type,
          make,
          model,
          color: colors[(i - 1) % colors.length]!,
          owner: owners[(i - 1) % owners.length]!,
          phone: `+25575502${String(i).padStart(4, '0')}`,
          permit: `${permitPrefix}${String(i).padStart(2, '0')}`,
          permitType,
          siteId: i % 2 === 0 ? siteOffice.id : site.id,
        });
        count += 1;
      }
      i += 1;
    }
  };
  ensureTen('CAR', carMakes, 'T1CAR', 'PRM-CAR-', 'EMPLOYEE');
  ensureTen('MOTORCYCLE', motoMakes, 'T2MTO', 'PRM-MTO-', 'EMPLOYEE');
  ensureTen('TRUCK', truckMakes, 'T3TRK', 'PRM-TRK-', 'CONTRACTOR');
  ensureTen('BUS', busMakes, 'T4BUS', 'PRM-BUS-', 'RESERVED');

  for (const v of vehicleSeeds) {
    const bindOwnerUserId =
      v.plate === 'T123ABC' ? vehicleOwnerUser.id : undefined;
    const veh = await prisma.vehicle.upsert({
      where: {
        organizationId_plateNumber: {
          organizationId: org.id,
          plateNumber: v.plate,
        },
      },
      update: {
        customerId: customer.id,
        vehicleType: v.type,
        make: v.make,
        model: v.model,
        color: v.color,
        ownerName: v.owner,
        ownerPhone: v.phone,
        isActive: true,
        ...(bindOwnerUserId ? { userId: bindOwnerUserId } : {}),
      },
      create: {
        organizationId: org.id,
        customerId: customer.id,
        ...(bindOwnerUserId ? { userId: bindOwnerUserId } : {}),
        plateNumber: v.plate,
        vehicleType: v.type,
        make: v.make,
        model: v.model,
        color: v.color,
        ownerName: v.owner,
        ownerPhone: v.phone,
        createdBy: admin.id,
      },
    });
    await prisma.parkingPermit.upsert({
      where: {
        organizationId_permitNumber: {
          organizationId: org.id,
          permitNumber: v.permit,
        },
      },
      update: {
        vehicleId: veh.id,
        siteId: v.siteId,
        permitType: v.permitType,
        status: 'ACTIVE',
        validFrom: permitValidFrom,
        validUntil: permitValidUntil,
      },
      create: {
        organizationId: org.id,
        vehicleId: veh.id,
        siteId: v.siteId,
        permitNumber: v.permit,
        permitType: v.permitType,
        status: 'ACTIVE',
        validFrom: permitValidFrom,
        validUntil: permitValidUntil,
        createdBy: admin.id,
      },
    });
  }

  const now = new Date();
  const visitorSeeds: {
    referenceNumber: string;
    visitorName: string;
    visitorEmail: string;
    visitorPhone: string;
    purpose: string;
    hostName: string;
    status: 'PENDING' | 'APPROVED' | 'COMPLETED' | 'REJECTED';
    fromHours: number;
    untilHours: number;
    siteId: string;
    plate?: string;
    idType?: 'NIDA' | 'PASSPORT' | 'DRIVERS_LICENSE' | 'OTHER';
    idNumber?: string;
  }[] = [
    {
      referenceNumber: 'VIS-DEMO-001',
      visitorName: 'Samuel Okello',
      visitorEmail: 'contractor1@vendor.co.tz',
      visitorPhone: '+255712111001',
      purpose: 'Supplier delivery — packaging materials',
      hostName: 'Jane Doe',
      status: 'APPROVED',
      fromHours: -2,
      untilHours: 6,
      siteId: site.id,
      plate: 'T998XYZ',
      /** Module 12-D */
      idType: 'NIDA' as const,
      idNumber: '19850101123456789012',
    },
    {
      referenceNumber: 'VIS-DEMO-002',
      visitorName: 'Fatuma Ally',
      visitorEmail: 'consultant1@auditpartners.tz',
      visitorPhone: '+255712111002',
      purpose: 'External audit kickoff meeting',
      hostName: 'Aisha Hassan',
      status: 'APPROVED',
      fromHours: 1,
      untilHours: 8,
      siteId: siteOffice.id,
    },
    {
      referenceNumber: 'VIS-DEMO-003',
      visitorName: 'Fatuma Ally',
      visitorEmail: 'consultant1@auditpartners.tz',
      visitorPhone: '+255712111002',
      purpose: 'IT infrastructure survey (follow-up)',
      hostName: 'Peter Mwangi',
      status: 'PENDING',
      fromHours: 24,
      untilHours: 30,
      siteId: siteOffice.id,
    },
    {
      referenceNumber: 'VIS-DEMO-007',
      visitorName: 'Hassan Omari',
      visitorEmail: 'hassan.omari@logistics.tz',
      visitorPhone: '+255712111007',
      purpose: 'Courier drop-off — spare radios',
      hostName: 'Aisha Hassan',
      status: 'PENDING',
      fromHours: 4,
      untilHours: 10,
      siteId: site.id,
    },
    {
      referenceNumber: 'VIS-DEMO-004',
      visitorName: 'Maria Juma',
      visitorEmail: 'maria.juma@gmail.com',
      visitorPhone: '+255712111004',
      purpose: 'Interview — warehouse supervisor candidate',
      hostName: 'Grace Nelly',
      status: 'COMPLETED',
      fromHours: -28,
      untilHours: -22,
      siteId: site.id,
    },
    {
      referenceNumber: 'VIS-DEMO-005',
      visitorName: 'Samuel Okello',
      visitorEmail: 'contractor1@vendor.co.tz',
      visitorPhone: '+255712111001',
      purpose: 'Unscheduled site walkthrough',
      hostName: 'Joseph Kimaro',
      status: 'REJECTED',
      fromHours: -5,
      untilHours: 2,
      siteId: site.id,
    },
    {
      referenceNumber: 'VIS-DEMO-006',
      visitorName: 'Rehema Said',
      visitorEmail: 'rehema@clients.co.tz',
      visitorPhone: '+255712111006',
      purpose: 'Client tour — Warehouse A operations',
      hostName: 'Jane Doe',
      status: 'APPROVED',
      fromHours: 48,
      untilHours: 54,
      siteId: site.id,
      plate: 'T555VIP',
    },
    {
      referenceNumber: 'VIS-DEMO-008',
      visitorName: 'Daniel Mwamba',
      visitorEmail: 'provider1@techcare.tz',
      visitorPhone: '+255712111008',
      purpose: 'CCTV / access control maintenance (TechCare)',
      hostName: 'Peter Mwangi',
      status: 'APPROVED',
      fromHours: -1,
      untilHours: 7,
      siteId: site.id,
      plate: 'T777SVC',
    },
    {
      referenceNumber: 'VIS-DEMO-009',
      visitorName: 'Daniel Mwamba',
      visitorEmail: 'provider1@techcare.tz',
      visitorPhone: '+255712111008',
      purpose: 'After-hours generator service call',
      hostName: 'Joseph Kimaro',
      status: 'REJECTED',
      fromHours: 12,
      untilHours: 18,
      siteId: siteOffice.id,
    },
  ];

  // External E4 — site contractor self-view (Portal 35.10 lane).
  const contractorRole = await prisma.role.findFirstOrThrow({
    where: { organizationId: org.id, code: 'CONTRACTOR' },
  });
  const contractorUser = await prisma.user.upsert({
    where: { email: 'contractor1@vendor.co.tz' },
    update: {},
    create: {
      email: 'contractor1@vendor.co.tz',
      fullName: 'Samuel Okello',
      passwordHash,
      organizationId: org.id,
      roles: { create: [{ roleId: contractorRole.id }] },
    },
  });
  await prisma.userRole.upsert({
    where: {
      userId_roleId: {
        userId: contractorUser.id,
        roleId: contractorRole.id,
      },
    },
    update: {},
    create: {
      userId: contractorUser.id,
      roleId: contractorRole.id,
    },
  });

  // External E5 — consultant / auditor self-view (Portal 35.10 lane).
  const consultantRole = await prisma.role.findFirstOrThrow({
    where: { organizationId: org.id, code: 'CONSULTANT' },
  });
  const consultantUser = await prisma.user.upsert({
    where: { email: 'consultant1@auditpartners.tz' },
    update: {},
    create: {
      email: 'consultant1@auditpartners.tz',
      fullName: 'Fatuma Ally',
      passwordHash,
      organizationId: org.id,
      roles: { create: [{ roleId: consultantRole.id }] },
    },
  });
  await prisma.userRole.upsert({
    where: {
      userId_roleId: {
        userId: consultantUser.id,
        roleId: consultantRole.id,
      },
    },
    update: {},
    create: {
      userId: consultantUser.id,
      roleId: consultantRole.id,
    },
  });

  // External E6 — service-provider self-view (Portal 35.10 lane).
  const serviceProviderRole = await prisma.role.findFirstOrThrow({
    where: { organizationId: org.id, code: 'SERVICE_PROVIDER' },
  });
  const serviceProviderUser = await prisma.user.upsert({
    where: { email: 'provider1@techcare.tz' },
    update: {},
    create: {
      email: 'provider1@techcare.tz',
      fullName: 'Daniel Mwamba',
      passwordHash,
      organizationId: org.id,
      roles: { create: [{ roleId: serviceProviderRole.id }] },
    },
  });
  await prisma.userRole.upsert({
    where: {
      userId_roleId: {
        userId: serviceProviderUser.id,
        roleId: serviceProviderRole.id,
      },
    },
    update: {},
    create: {
      userId: serviceProviderUser.id,
      roleId: serviceProviderRole.id,
    },
  });

  for (const v of visitorSeeds) {
    const validFrom = new Date(now.getTime() + v.fromHours * 3600_000);
    const validUntil = new Date(now.getTime() + v.untilHours * 3600_000);
    const bindContractor =
      v.referenceNumber === 'VIS-DEMO-001' ||
      v.referenceNumber === 'VIS-DEMO-005';
    const bindConsultant =
      v.referenceNumber === 'VIS-DEMO-002' ||
      v.referenceNumber === 'VIS-DEMO-003';
    const bindProvider =
      v.referenceNumber === 'VIS-DEMO-008' ||
      v.referenceNumber === 'VIS-DEMO-009';
    const bindUserId = bindContractor
      ? contractorUser.id
      : bindConsultant
        ? consultantUser.id
        : bindProvider
          ? serviceProviderUser.id
          : undefined;
    const companyName = bindContractor
      ? 'Vendor Logistics Ltd'
      : bindConsultant
        ? 'Audit Partners TZ'
        : bindProvider
          ? 'TechCare Systems Ltd'
          : 'Demo Manufacturing visitor';
    const visitKind = bindContractor
      ? 'CONTRACTOR'
      : bindConsultant
        ? 'CONSULTANT'
        : bindProvider
          ? 'SUPPLIER_VISIT'
          : 'VISITOR';
    const hostUserId =
      v.hostName === 'Jane Doe' ? janeEmployeeUser.id : undefined;
    await prisma.visitorAppointment.upsert({
      where: {
        organizationId_referenceNumber: {
          organizationId: org.id,
          referenceNumber: v.referenceNumber,
        },
      },
      update: {
        visitorName: v.visitorName,
        visitorEmail: v.visitorEmail,
        visitorPhone: v.visitorPhone,
        purpose: v.purpose,
        visitKind,
        hostName: v.hostName,
        ...(hostUserId ? { hostUserId } : {}),
        status: v.status,
        validFrom,
        validUntil,
        siteId: v.siteId,
        customerId: customer.id,
        vehiclePlate: v.plate ?? null,
        companyName,
        idType: v.idType ?? null,
        idNumber: v.idNumber ?? null,
        ...(bindUserId ? { userId: bindUserId } : {}),
        approvedBy: v.status === 'APPROVED' || v.status === 'COMPLETED' ? admin.id : null,
        approvedAt:
          v.status === 'APPROVED' || v.status === 'COMPLETED' ? now : null,
        rejectedReason:
          v.status === 'REJECTED' ? 'Host unavailable / incomplete documents' : null,
      },
      create: {
        organizationId: org.id,
        customerId: customer.id,
        siteId: v.siteId,
        gateId: gate.id,
        ...(bindUserId ? { userId: bindUserId } : {}),
        referenceNumber: v.referenceNumber,
        visitorName: v.visitorName,
        visitorEmail: v.visitorEmail,
        visitorPhone: v.visitorPhone,
        companyName,
        purpose: v.purpose,
        visitKind,
        idType: v.idType ?? null,
        idNumber: v.idNumber ?? null,
        hostName: v.hostName,
        ...(hostUserId ? { hostUserId } : {}),
        vehiclePlate: v.plate,
        validFrom,
        validUntil,
        status: v.status,
        approvedBy: v.status === 'APPROVED' || v.status === 'COMPLETED' ? admin.id : null,
        approvedAt:
          v.status === 'APPROVED' || v.status === 'COMPLETED' ? now : null,
        rejectedReason:
          v.status === 'REJECTED' ? 'Host unavailable / incomplete documents' : null,
        createdBy: admin.id,
      },
    });
  }

  const blacklistDemo: { plate: string; reason: string; inactive?: boolean }[] =
    [
      { plate: 'BLACKLIST1', reason: 'Demo blacklist plate' },
      { plate: 'T1CAR08', reason: 'Temporary security hold' },
      { plate: 'FRAUD99', reason: 'Suspected plate cloning / fraud' },
      { plate: 'T3TRK06', reason: 'Unpaid parking invoices (contractor)' },
      { plate: 'HOTZONE1', reason: 'Repeated wrong-zone violations' },
      { plate: 'T2MTO08', reason: 'Stolen vehicle report (pending verify)' },
      { plate: 'EXITBAN2', reason: 'Gate barrier damage incident', inactive: true },
      { plate: 'T4BUS05', reason: 'Unauthorized overnight staging' },
      { plate: 'WATCHME1', reason: 'Watchlist — customer request' },
      { plate: 'OLDPLATE', reason: 'Deactivated sample for UI history', inactive: true },
    ];
  for (const bl of blacklistDemo) {
    const existing = await prisma.vehicleBlacklist.findFirst({
      where: {
        organizationId: org.id,
        plateNumber: bl.plate,
      },
    });
    if (existing) {
      await prisma.vehicleBlacklist.update({
        where: { id: existing.id },
        data: {
          reason: bl.reason,
          isActive: !bl.inactive,
        },
      });
    } else {
      await prisma.vehicleBlacklist.create({
        data: {
          organizationId: org.id,
          plateNumber: bl.plate,
          reason: bl.reason,
          isActive: !bl.inactive,
          createdBy: admin.id,
        },
      });
    }
  }

  // Demo gate entries for parking-web /entries UI showcase
  const entryDemoPlates = [
    'T123ABC',
    'T456DEF',
    'T789GHI',
    'T321JKL',
    'T1CAR03',
    'T1CAR04',
    'T2MTO02',
    'T2MTO03',
    'T3TRK02',
    'T3TRK03',
    'T4BUS01',
    'T4BUS02',
    'BLACKLIST1',
  ];
  for (let i = 0; i < entryDemoPlates.length; i++) {
    const plate = entryDemoPlates[i]!;
    const clientEventId = `seed-parking-entry-${plate}-${i}`;
    const exists = await prisma.parkingEntry.findFirst({
      where: { clientEventId },
    });
    if (exists) continue;
    const veh = await prisma.vehicle.findFirst({
      where: { organizationId: org.id, plateNumber: plate },
    });
    const useOffice = i % 3 === 0;
    const denied = plate === 'BLACKLIST1' || i % 7 === 0;
    await prisma.parkingEntry.create({
      data: {
        organizationId: org.id,
        siteId: useOffice ? siteOffice.id : site.id,
        gateId: vehicleGate.id,
        vehicleId: veh?.id ?? null,
        plateNumber: plate,
        direction: i % 4 === 0 ? 'EXIT' : 'ENTRY',
        decision: denied ? 'DENY' : 'ALLOW',
        recordedBy: admin.id,
        clientEventId,
        recordedAt: new Date(Date.now() - i * 45 * 60_000),
      },
    });
  }

  // Demo ANPR captures for parking-web /anpr decide board
  const anprDemo: {
    plate: string;
    decision: 'PENDING' | 'ALLOW' | 'DENY';
    confidence: number;
    cameraId: string;
    denyReason?: string;
    siteOffice?: boolean;
  }[] = [
    { plate: 'T1CAR05', decision: 'PENDING', confidence: 0.96, cameraId: 'CAM-GATE-01' },
    { plate: 'T2MTO04', decision: 'PENDING', confidence: 0.88, cameraId: 'CAM-GATE-01' },
    { plate: 'T3TRK04', decision: 'PENDING', confidence: 0.91, cameraId: 'CAM-PARK-01' },
    { plate: 'UNK888', decision: 'PENDING', confidence: 0.72, cameraId: 'CAM-YARD-01' },
    { plate: 'T4BUS03', decision: 'PENDING', confidence: 0.94, cameraId: 'CAM-GATE-01', siteOffice: true },
    { plate: 'T123ABC', decision: 'ALLOW', confidence: 0.97, cameraId: 'CAM-GATE-01' },
    { plate: 'T456DEF', decision: 'ALLOW', confidence: 0.93, cameraId: 'CAM-PARK-01' },
    { plate: 'T789GHI', decision: 'ALLOW', confidence: 0.89, cameraId: 'CAM-YARD-01' },
    { plate: 'ZZZ999', decision: 'DENY', confidence: 0.91, cameraId: 'CAM-GATE-01', denyReason: 'No permit' },
    { plate: 'BLACKLIST1', decision: 'DENY', confidence: 0.95, cameraId: 'CAM-GATE-01', denyReason: 'Blacklisted' },
    { plate: 'T1CAR06', decision: 'ALLOW', confidence: 0.86, cameraId: 'CAM-WH-01', siteOffice: true },
    { plate: 'T2MTO05', decision: 'DENY', confidence: 0.68, cameraId: 'CAM-PARK-01', denyReason: 'Low confidence / manual review' },
  ];
  for (let i = 0; i < anprDemo.length; i++) {
    const a = anprDemo[i]!;
    const seedKey = `seed-anpr-${a.plate}-${a.decision}-${i}`;
    const exists = await prisma.anprResult.findFirst({
      where: {
        organizationId: org.id,
        rawPayload: { path: ['seedKey'], equals: seedKey },
      },
    });
    if (exists) continue;
    await prisma.anprResult.create({
      data: {
        organizationId: org.id,
        siteId: a.siteOffice ? siteOffice.id : site.id,
        gateId: vehicleGate.id,
        plateNumber: a.plate,
        confidence: a.confidence,
        cameraId: a.cameraId,
        imageUrl: `https://example.invalid/anpr/${a.plate.toLowerCase()}.jpg`,
        decision: a.decision,
        denyReason: a.denyReason ?? null,
        decidedBy: a.decision === 'PENDING' ? null : admin.id,
        decidedAt:
          a.decision === 'PENDING' ? null : new Date(Date.now() - i * 30 * 60_000),
        capturedAt: new Date(Date.now() - i * 20 * 60_000),
        rawPayload: { seed: true, seedKey },
      },
    });
  }

  // Demo violations for parking-web /violations UI
  const violationDemo: {
    plate: string;
    type: 'NO_PERMIT' | 'EXPIRED_PERMIT' | 'WRONG_ZONE' | 'OVERSTAY' | 'BLACKLISTED';
    description: string;
    siteOffice?: boolean;
  }[] = [
    { plate: 'ZZZ999', type: 'NO_PERMIT', description: 'No permit — ANPR deny' },
    { plate: 'BLACKLIST1', type: 'BLACKLISTED', description: 'Plate on active blacklist' },
    { plate: 'UNK888', type: 'NO_PERMIT', description: 'Unknown plate at vehicle gate' },
    { plate: 'T1CAR07', type: 'EXPIRED_PERMIT', description: 'Permit expired overnight' },
    { plate: 'T2MTO06', type: 'WRONG_ZONE', description: 'Motorcycle in reserved bay', siteOffice: true },
    { plate: 'T3TRK05', type: 'OVERSTAY', description: 'Truck exceeded allocated window' },
    { plate: 'T4BUS04', type: 'WRONG_ZONE', description: 'Bus parked outside contractor zone' },
    { plate: 'T456DEF', type: 'OVERSTAY', description: 'Visitor overstay after valid-until', siteOffice: true },
    { plate: 'T789GHI', type: 'NO_PERMIT', description: 'Contractor permit suspended period' },
    { plate: 'T321JKL', type: 'EXPIRED_PERMIT', description: 'Employee permit renewal pending' },
    { plate: 'T1CAR08', type: 'BLACKLISTED', description: 'Temporary security hold' },
    { plate: 'T2MTO07', type: 'NO_PERMIT', description: 'No matching ACTIVE permit for site' },
  ];
  for (let i = 0; i < violationDemo.length; i++) {
    const v = violationDemo[i]!;
    const seedDesc = `[seed:${i}] ${v.description}`;
    const exists = await prisma.parkingViolation.findFirst({
      where: {
        organizationId: org.id,
        plateNumber: v.plate,
        description: seedDesc,
      },
    });
    if (exists) continue;
    const veh = await prisma.vehicle.findFirst({
      where: { organizationId: org.id, plateNumber: v.plate },
    });
    await prisma.parkingViolation.create({
      data: {
        organizationId: org.id,
        siteId: v.siteOffice ? siteOffice.id : site.id,
        plateNumber: v.plate,
        vehicleId: veh?.id ?? null,
        violationType: v.type,
        description: seedDesc,
        createdBy: admin.id,
        recordedAt: new Date(Date.now() - i * 55 * 60_000),
      },
    });
  }

  const guardProfile = await prisma.guardProfile.upsert({
    where: {
      organizationId_userId: {
        organizationId: org.id,
        userId: guardUser.id,
      },
    },
    update: {
      deploymentEligible: true,
      trainingCompleted: true,
      clearanceVerified: true,
      firearmAuthorized: true,
      firearmExpiry: new Date('2030-12-31'),
      medicalFitnessVerified: true,
      medicalFitnessExpiry: new Date('2027-06-30'),
      nationalIdRef: 'NIDA-GRD-0001',
      uniformIssued: true,
      equipmentIssued: true,
    },
    create: {
      organizationId: org.id,
      userId: guardUser.id,
      employeeNumber: 'GRD-0001',
      deploymentEligible: true,
      trainingCompleted: true,
      clearanceVerified: true,
      firearmAuthorized: true,
      firearmExpiry: new Date('2030-12-31'),
      medicalFitnessVerified: true,
      medicalFitnessExpiry: new Date('2027-06-30'),
      nationalIdRef: 'NIDA-GRD-0001',
      uniformIssued: true,
      equipmentIssued: true,
      phone: '+255712345678',
    },
  });

  // Module 13-M — demo parking patrol observation (guard mobile)
  const patrolObsSeedKey = 'seed:parking-patrol-ILLEGAL-T123';
  const existingPatrolObs = await prisma.parkingPatrolObservation.findFirst({
    where: {
      organizationId: org.id,
      notes: { contains: patrolObsSeedKey },
    },
  });
  if (!existingPatrolObs) {
    await prisma.parkingPatrolObservation.create({
      data: {
        organizationId: org.id,
        siteId: site.id,
        guardId: guardProfile.id,
        inspectedAt: new Date(Date.now() - 90 * 60_000),
        parkingArea: 'Warehouse Lot A · Visitor bay',
        observationType: 'ILLEGAL_PARKING',
        plateNumber: 'T123ABC',
        vehicleId: vehicle.id,
        notes: `[${patrolObsSeedKey}] Demo illegal parking noted on parking patrol`,
        severity: 'MEDIUM',
        createdBy: guardUser.id,
      },
    });
  }

  // G2: link ACTIVE warehouse deployment to CTR-DEMO-GUARD-2026 (idempotent)
  const guardDemoContract = await prisma.contract.findFirst({
    where: {
      organizationId: org.id,
      contractNumber: 'CTR-DEMO-GUARD-2026',
    },
    select: { id: true },
  });

  const existingActiveDeployment = await prisma.guardDeployment.findFirst({
    where: {
      organizationId: org.id,
      guardId: guardProfile.id,
      status: 'ACTIVE',
    },
  });
  if (!existingActiveDeployment) {
    await prisma.guardDeployment.create({
      data: {
        organizationId: org.id,
        guardId: guardProfile.id,
        siteId: site.id,
        contractId: guardDemoContract?.id,
        startDate: new Date('2024-06-01'),
        status: 'ACTIVE',
        createdBy: admin.id,
      },
    });
  } else if (
    guardDemoContract &&
    existingActiveDeployment.siteId === site.id &&
    existingActiveDeployment.contractId !== guardDemoContract.id
  ) {
    await prisma.guardDeployment.update({
      where: { id: existingActiveDeployment.id },
      data: { contractId: guardDemoContract.id },
    });
  }

  // Extra guards on CUST-DEMO sites — richer Customer Portal /guards roster
  const portalGuardRoster: {
    email: string;
    fullName: string;
    number: string;
    phone: string;
    siteId: string;
  }[] = [
    {
      email: 'guard2@highlink.co.tz',
      fullName: 'Mary Kileo',
      number: 'GRD-0002',
      phone: '+255712345679',
      siteId: site.id,
    },
    {
      email: 'guard3@highlink.co.tz',
      fullName: 'Hassan Juma',
      number: 'GRD-0003',
      phone: '+255712345680',
      siteId: site.id,
    },
    {
      email: 'guard4@highlink.co.tz',
      fullName: 'Neema Ally',
      number: 'GRD-0004',
      phone: '+255712345681',
      siteId: siteOffice.id,
    },
  ];
  for (const g of portalGuardRoster) {
    const u = await prisma.user.upsert({
      where: { email: g.email },
      update: { fullName: g.fullName },
      create: {
        email: g.email,
        fullName: g.fullName,
        passwordHash,
        organizationId: org.id,
        roles: { create: [{ roleId: guardRole.id }] },
      },
    });
    const gp = await prisma.guardProfile.upsert({
      where: {
        organizationId_userId: {
          organizationId: org.id,
          userId: u.id,
        },
      },
      update: {
        deploymentEligible: true,
        phone: g.phone,
        status: 'ACTIVE',
        // G3: GRD-0002 training only; others incomplete
        trainingCompleted: g.number === 'GRD-0002',
        clearanceVerified: false,
        firearmAuthorized: false,
        firearmExpiry: null,
      },
      create: {
        organizationId: org.id,
        userId: u.id,
        employeeNumber: g.number,
        deploymentEligible: true,
        phone: g.phone,
        status: 'ACTIVE',
        trainingCompleted: g.number === 'GRD-0002',
        clearanceVerified: false,
        firearmAuthorized: false,
      },
    });
    const employeeRow = await prisma.employee.upsert({
      where: {
        organizationId_employeeNumber: {
          organizationId: org.id,
          employeeNumber: g.number,
        },
      },
      update: {
        guardProfileId: gp.id,
        userId: u.id,
        fullName: g.fullName,
        phone: g.phone,
        status: 'ACTIVE',
      },
      create: {
        organizationId: org.id,
        userId: u.id,
        guardProfileId: gp.id,
        employeeNumber: g.number,
        fullName: g.fullName,
        email: g.email,
        phone: g.phone,
        department: 'Operations',
        employmentType: 'GUARD',
        hireDate: new Date('2024-03-01'),
        createdBy: admin.id,
      },
    });

    // Payroll demo completeness — payment refs (bank/mobile file) + salary
    // assignment so a company cycle produces a real slip for every demo guard.
    const guardPay: Record<
      string,
      { basic: number; allowances: Record<string, number> }
    > = {
      'GRD-0002': {
        basic: 780000,
        allowances: { TRANSPORT: 50000, RISK: 60000, SITE: 25000 },
      },
      'GRD-0003': {
        basic: 760000,
        allowances: { TRANSPORT: 45000, RISK: 55000, SITE: 25000 },
      },
      'GRD-0004': {
        basic: 740000,
        allowances: { TRANSPORT: 45000, RISK: 50000, SITE: 20000 },
      },
    };
    await prisma.employee.update({
      where: { id: employeeRow.id },
      data: {
        bankAccountRef: `01501234${g.number.slice(-4)}0`,
        bankName: 'CRDB Bank',
        mobileMoneyRef: g.phone,
        mobileMoneyProvider: 'M-PESA',
      },
    });
    const pay = guardPay[g.number];
    if (pay) {
      const existingGuardSalary = await prisma.salaryAssignment.findFirst({
        where: { employeeId: employeeRow.id, isActive: true },
      });
      if (!existingGuardSalary) {
        await prisma.salaryAssignment.create({
          data: {
            organizationId: org.id,
            employeeId: employeeRow.id,
            basicSalary: pay.basic,
            currency: 'TZS',
            hourlyRate: Math.round(pay.basic / 176),
            allowances: pay.allowances,
            effectiveFrom: new Date('2024-01-01'),
            createdBy: admin.id,
          },
        });
      }
    }
    const activeDep = await prisma.guardDeployment.findFirst({
      where: {
        organizationId: org.id,
        guardId: gp.id,
        status: 'ACTIVE',
      },
    });
    const warehouseContractId =
      g.siteId === site.id ? guardDemoContract?.id : undefined;
    if (!activeDep) {
      await prisma.guardDeployment.create({
        data: {
          organizationId: org.id,
          guardId: gp.id,
          siteId: g.siteId,
          contractId: warehouseContractId,
          startDate: new Date('2025-01-15'),
          status: 'ACTIVE',
          createdBy: admin.id,
        },
      });
    } else {
      const patch: { siteId?: string; contractId?: string } = {};
      if (activeDep.siteId !== g.siteId) patch.siteId = g.siteId;
      if (
        warehouseContractId &&
        (patch.siteId ?? activeDep.siteId) === site.id &&
        activeDep.contractId !== warehouseContractId
      ) {
        patch.contractId = warehouseContractId;
      }
      if (Object.keys(patch).length > 0) {
        await prisma.guardDeployment.update({
          where: { id: activeDep.id },
          data: patch,
        });
      }
    }
  }

  const existingDemoAlert = await prisma.fieldAlert.findFirst({
    where: {
      organizationId: org.id,
      siteId: site.id,
      alertType: 'ALERTNESS_MISSED',
      acknowledged: false,
      message: 'Demo: Guard GRD-0001 missed alertness check',
    },
  });
  if (!existingDemoAlert) {
    await prisma.fieldAlert.create({
      data: {
        organizationId: org.id,
        siteId: site.id,
        guardId: guardProfile.id,
        alertType: 'ALERTNESS_MISSED',
        severity: 'HIGH',
        message: 'Demo: Guard GRD-0001 missed alertness check',
      },
    });
  }

  // Branch Ops EOB — demo append-only entries at SITE-WAREHOUSE-A
  const existingEobRoutine = await prisma.occurrenceEntry.findFirst({
    where: {
      organizationId: org.id,
      siteId: site.id,
      category: 'ROUTINE',
      description: 'Demo: Night patrol completed — all gates secure',
      isCurrent: true,
    },
  });
  if (!existingEobRoutine) {
    const eobAt = new Date();
    eobAt.setHours(eobAt.getHours() - 3);
    await prisma.occurrenceEntry.create({
      data: {
        organizationId: org.id,
        siteId: site.id,
        officerId: supervisorUser.id,
        category: 'ROUTINE',
        description: 'Demo: Night patrol completed — all gates secure',
        recordedAt: eobAt,
      },
    });
  }

  const existingEobVisitor = await prisma.occurrenceEntry.findFirst({
    where: {
      organizationId: org.id,
      siteId: site.id,
      category: 'VISITOR_ISSUE',
      description:
        'Demo: Visitor arrived without host confirmation; verified at GATE-MAIN',
      isCurrent: true,
    },
  });
  if (!existingEobVisitor) {
    const eobAt = new Date();
    eobAt.setHours(eobAt.getHours() - 1);
    await prisma.occurrenceEntry.create({
      data: {
        organizationId: org.id,
        siteId: site.id,
        officerId: supervisorUser.id,
        category: 'VISITOR_ISSUE',
        description:
          'Demo: Visitor arrived without host confirmation; verified at GATE-MAIN',
        recordedAt: eobAt,
      },
    });
  }

  // Customer portal ops — demo incidents at SITE-WAREHOUSE-A (CUST-DEMO)
  const warehouseIncidentCount = await prisma.incident.count({
    where: { organizationId: org.id, siteId: site.id },
  });
  if (warehouseIncidentCount === 0) {
    const incidentSeeds: {
      incidentNumber: string;
      category: string;
      severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
      status: 'OPEN' | 'INVESTIGATING' | 'RESOLVED';
      title: string;
      description: string;
      hoursAgo: number;
      resolved?: boolean;
    }[] = [
      {
        incidentNumber: 'INC-DEMO-00001',
        category: 'SUSPICIOUS_ACTIVITY',
        severity: 'MEDIUM',
        status: 'OPEN',
        title: 'Demo: Unidentified person near loading bay',
        description:
          'Guard observed an unidentified person near the loading bay after hours. Area secured; awaiting investigation.',
        hoursAgo: 6,
      },
      {
        incidentNumber: 'INC-DEMO-00002',
        category: 'ACCESS_BREACH',
        severity: 'HIGH',
        status: 'INVESTIGATING',
        title: 'Demo: Forced gate attempt at GATE-MAIN',
        description:
          'Attempted forced entry at GATE-MAIN. Gate officer denied access; CCTV metadata event linked. Investigation ongoing.',
        hoursAgo: 30,
      },
      {
        incidentNumber: 'INC-DEMO-00003',
        category: 'PROPERTY_DAMAGE',
        severity: 'LOW',
        status: 'RESOLVED',
        title: 'Demo: Minor fence damage — west perimeter',
        description:
          'Minor fence damage reported on west perimeter. Temporary repair completed; permanent fix scheduled.',
        hoursAgo: 72,
        resolved: true,
      },
      {
        incidentNumber: 'INC-DEMO-00004',
        category: 'SECURITY_BREACH',
        severity: 'CRITICAL',
        status: 'RESOLVED',
        title: 'Demo: CRITICAL breach — awaiting GM/CEO close (A4b)',
        description:
          'Major security breach resolved at site. Close requires GENERAL_MANAGER or CEO (reporter SoD applies).',
        hoursAgo: 12,
        resolved: true,
      },
    ];
    for (const s of incidentSeeds) {
      const createdAt = new Date();
      createdAt.setHours(createdAt.getHours() - s.hoursAgo);
      await prisma.incident.create({
        data: {
          organizationId: org.id,
          siteId: site.id,
          incidentNumber: s.incidentNumber,
          category: s.category,
          severity: s.severity,
          status: s.status,
          title: s.title,
          description: s.description,
          reporterId: supervisorUser.id,
          locationDescription: 'SITE-WAREHOUSE-A security zone',
          occurredAt: createdAt,
          actionTaken: 'Area secured and Branch Operations notified.',
          resolution: s.resolved
            ? 'Corrective action completed and site operations restored.'
            : null,
          createdAt,
          resolvedAt: s.resolved ? createdAt : null,
        },
      });
    }
  }

  // A4b: ensure CRITICAL close demo exists even on re-seed
  const existingCrit = await prisma.incident.findFirst({
    where: {
      organizationId: org.id,
      incidentNumber: 'INC-DEMO-00004',
    },
  });
  if (!existingCrit) {
    const createdAt = new Date();
    createdAt.setHours(createdAt.getHours() - 12);
    await prisma.incident.create({
      data: {
        organizationId: org.id,
        siteId: site.id,
        incidentNumber: 'INC-DEMO-00004',
        category: 'SECURITY_BREACH',
        severity: 'CRITICAL',
        status: 'RESOLVED',
        title: 'Demo: CRITICAL breach — awaiting GM/CEO close (A4b)',
        description:
          'Major security breach resolved at site. Close requires GENERAL_MANAGER or CEO (reporter SoD applies).',
        reporterId: supervisorUser.id,
        locationDescription: 'SITE-WAREHOUSE-A main perimeter',
        occurredAt: createdAt,
        actionTaken: 'Perimeter secured and executive escalation completed.',
        resolution: 'Breach contained and corrective controls implemented.',
        createdAt,
        resolvedAt: createdAt,
      },
    });
  }

  // Past-due SCHEDULED check — Branch Ops Scan missed / Mark missed demo
  const existingPendingAlertness = await prisma.alertnessCheck.findFirst({
    where: { referenceNumber: 'ALT-DEMO-PENDING' },
  });
  const pendingScheduledAt = new Date(Date.now() - 20 * 60 * 1000);
  if (!existingPendingAlertness) {
    await prisma.alertnessCheck.create({
      data: {
        organizationId: org.id,
        guardId: guardProfile.id,
        siteId: site.id,
        scheduledAt: pendingScheduledAt,
        status: 'SCHEDULED',
        referenceNumber: 'ALT-DEMO-PENDING',
      },
    });
  } else {
    await prisma.alertnessCheck.update({
      where: { id: existingPendingAlertness.id },
      data: {
        guardId: guardProfile.id,
        siteId: site.id,
        scheduledAt: pendingScheduledAt,
        status: 'SCHEDULED',
        confirmedAt: null,
        method: null,
      },
    });
  }

  // Future pending — Guard app confirm demo (not yet overdue)
  const existingFutureAlertness = await prisma.alertnessCheck.findFirst({
    where: { referenceNumber: 'ALT-DEMO-FUTURE' },
  });
  const futureScheduledAt = new Date(Date.now() + 45 * 60 * 1000);
  if (!existingFutureAlertness) {
    await prisma.alertnessCheck.create({
      data: {
        organizationId: org.id,
        guardId: guardProfile.id,
        siteId: site.id,
        scheduledAt: futureScheduledAt,
        status: 'SCHEDULED',
        referenceNumber: 'ALT-DEMO-FUTURE',
      },
    });
  } else {
    await prisma.alertnessCheck.update({
      where: { id: existingFutureAlertness.id },
      data: {
        guardId: guardProfile.id,
        siteId: site.id,
        scheduledAt: futureScheduledAt,
        status: 'SCHEDULED',
        confirmedAt: null,
        method: null,
      },
    });
  }

  const employee = await prisma.employee.upsert({
    where: {
      organizationId_employeeNumber: {
        organizationId: org.id,
        employeeNumber: 'GRD-0001',
      },
    },
    update: {
      guardProfileId: guardProfile.id,
      userId: guardUser.id,
      fullName: 'John Guard',
      bankAccountRef: '0123456789',
      bankName: 'CRDB Bank',
      mobileMoneyRef: '+255712345678',
      mobileMoneyProvider: 'M-PESA',
      branchId: branch.id,
    },
    create: {
      organizationId: org.id,
      userId: guardUser.id,
      guardProfileId: guardProfile.id,
      employeeNumber: 'GRD-0001',
      fullName: 'John Guard',
      email: 'guard1@highlink.co.tz',
      phone: '+255712345678',
      department: 'Operations',
      branchId: branch.id,
      employmentType: 'GUARD',
      hireDate: new Date('2024-01-15'),
      createdBy: admin.id,
    },
  });

  const salaryFrom = new Date('2024-01-01');
  const existingSalary = await prisma.salaryAssignment.findFirst({
    where: { employeeId: employee.id, isActive: true },
  });
  if (!existingSalary) {
    await prisma.salaryAssignment.create({
      data: {
        organizationId: org.id,
        employeeId: employee.id,
        basicSalary: 850000,
        currency: 'TZS',
        hourlyRate: 5000,
        allowances: { TRANSPORT: 50000, RISK: 75000, SITE: 25000 },
        effectiveFrom: salaryFrom,
        createdBy: admin.id,
      },
    });
  }

  // Office staff ESS demo (§35.5) — supervisor linked to employee (non-guard)
  await prisma.employee.upsert({
    where: {
      organizationId_employeeNumber: {
        organizationId: org.id,
        employeeNumber: 'OFF-SUP-001',
      },
    },
    update: {
      userId: supervisorUser.id,
      fullName: 'Sam Supervisor',
      email: 'supervisor1@highlink.co.tz',
      employmentType: 'SUPERVISOR',
      department: 'Field Operations',
      branchId: branch.id,
    },
    create: {
      organizationId: org.id,
      userId: supervisorUser.id,
      employeeNumber: 'OFF-SUP-001',
      fullName: 'Sam Supervisor',
      email: 'supervisor1@highlink.co.tz',
      phone: '+255713000001',
      department: 'Field Operations',
      employmentType: 'SUPERVISOR',
      branchId: branch.id,
      hireDate: new Date('2023-06-01'),
      createdBy: admin.id,
    },
  });

  const supervisorEmployee = await prisma.employee.findFirstOrThrow({
    where: { organizationId: org.id, employeeNumber: 'OFF-SUP-001' },
    select: { id: true },
  });

  // §35.23 — branch office staff so Branch Ops can demo staff management
  // (add / edit / deactivate) without only showing guards on post.
  const branchOfficeStaff = [
    {
      employeeNumber: 'OFF-OPS-001',
      fullName: 'Neema Mushi',
      email: 'neema.mushi@highlink.co.tz',
      phone: '+255713000101',
      department: 'Operations',
      employmentType: 'ADMIN' as const,
    },
    {
      employeeNumber: 'OFF-FIN-001',
      fullName: 'Asha Mwinyi',
      email: 'asha.mwinyi@highlink.co.tz',
      phone: '+255713000102',
      department: 'Finance',
      employmentType: 'ADMIN' as const,
    },
    {
      employeeNumber: 'OFF-HR-001',
      fullName: 'Halima Said',
      email: 'halima.said@highlink.co.tz',
      phone: '+255713000103',
      department: 'Human Resources',
      employmentType: 'ADMIN' as const,
    },
    {
      employeeNumber: 'OFF-TECH-001',
      fullName: 'Tumaini Mrema',
      email: 'tumaini.mrema@highlink.co.tz',
      phone: '+255713000104',
      department: 'Technical',
      employmentType: 'OTHER' as const,
    },
  ];
  for (const staff of branchOfficeStaff) {
    await prisma.employee.upsert({
      where: {
        organizationId_employeeNumber: {
          organizationId: org.id,
          employeeNumber: staff.employeeNumber,
        },
      },
      update: {
        fullName: staff.fullName,
        email: staff.email,
        phone: staff.phone,
        department: staff.department,
        employmentType: staff.employmentType,
        branchId: branch.id,
        status: 'ACTIVE',
      },
      create: {
        organizationId: org.id,
        employeeNumber: staff.employeeNumber,
        fullName: staff.fullName,
        email: staff.email,
        phone: staff.phone,
        department: staff.department,
        employmentType: staff.employmentType,
        branchId: branch.id,
        hireDate: new Date('2024-03-01'),
        createdBy: admin.id,
      },
    });
  }

  // Payroll self-service demo — supervisor needs payment refs + a salary
  // assignment to appear on a company payroll run and in their own payslips.
  await prisma.employee.update({
    where: { id: supervisorEmployee.id },
    data: {
      bankAccountRef: '0150123456789',
      bankName: 'NMB Bank',
      mobileMoneyRef: '+255713000001',
      mobileMoneyProvider: 'M-PESA',
    },
  });
  const existingSupervisorSalary = await prisma.salaryAssignment.findFirst({
    where: { employeeId: supervisorEmployee.id, isActive: true },
  });
  if (!existingSupervisorSalary) {
    await prisma.salaryAssignment.create({
      data: {
        organizationId: org.id,
        employeeId: supervisorEmployee.id,
        basicSalary: 1200000,
        currency: 'TZS',
        hourlyRate: 6819,
        allowances: { TRANSPORT: 80000, RISK: 60000 },
        effectiveFrom: new Date('2024-01-01'),
        createdBy: admin.id,
      },
    });
  }

  // §35.16 / 18-C — manager demo logins need their own employee profile,
  // otherwise `/payroll` greets them with "No employee profile linked to this
  // login" and they cannot see their payslips. Branch Managers and the other
  // branch-desk manager roles are payroll employees too.
  const managerUsers = await prisma.user.findMany({
    where: {
      organizationId: org.id,
      email: {
        in: [
          'bom1@highlink.co.tz',
          'ops1@highlink.co.tz',
          'regional1@highlink.co.tz',
          'tech1@highlink.co.tz',
          'bdm1@highlink.co.tz',
        ],
      },
    },
    select: { id: true, email: true },
  });
  const managerUserId = (email: string) =>
    managerUsers.find((u) => u.email === email)?.id;
  const managerStaff = [
    {
      employeeNumber: 'OFF-BOM-001',
      userId: managerUserId('bom1@highlink.co.tz'),
      fullName: 'Bella Branch Manager',
      email: 'bom1@highlink.co.tz',
      phone: '+255713000201',
      department: 'Branch Operations',
      employmentType: 'SUPERVISOR' as const,
      basicSalary: 2400000,
    },
    {
      employeeNumber: 'OFF-OPS-MGR-001',
      userId: managerUserId('ops1@highlink.co.tz'),
      fullName: 'Omar Operations',
      email: 'ops1@highlink.co.tz',
      phone: '+255713000202',
      department: 'Operations',
      employmentType: 'SUPERVISOR' as const,
      basicSalary: 2600000,
    },
    {
      employeeNumber: 'OFF-REG-001',
      userId: managerUserId('regional1@highlink.co.tz'),
      fullName: 'Rehema Regional',
      email: 'regional1@highlink.co.tz',
      phone: '+255713000203',
      department: 'Branch Operations',
      employmentType: 'SUPERVISOR' as const,
      basicSalary: 3200000,
    },
    {
      employeeNumber: 'OFF-TECH-MGR-001',
      userId: managerUserId('tech1@highlink.co.tz'),
      fullName: 'Tumaini Technical',
      email: 'tech1@highlink.co.tz',
      phone: '+255713000204',
      department: 'Technical',
      employmentType: 'OTHER' as const,
      basicSalary: 2100000,
    },
    {
      employeeNumber: 'OFF-BDM-001',
      userId: managerUserId('bdm1@highlink.co.tz'),
      fullName: 'Baraka Business Development',
      email: 'bdm1@highlink.co.tz',
      phone: '+255713000205',
      department: 'Business Development',
      employmentType: 'ADMIN' as const,
      basicSalary: 2300000,
    },
  ];
  for (const staff of managerStaff) {
    const employee = await prisma.employee.upsert({
      where: {
        organizationId_employeeNumber: {
          organizationId: org.id,
          employeeNumber: staff.employeeNumber,
        },
      },
      update: {
        userId: staff.userId,
        fullName: staff.fullName,
        email: staff.email,
        phone: staff.phone,
        department: staff.department,
        employmentType: staff.employmentType,
        branchId: branch.id,
        status: 'ACTIVE',
        bankAccountRef: '0150123400000',
        bankName: 'NMB Bank',
        mobileMoneyRef: staff.phone,
        mobileMoneyProvider: 'M-PESA',
      },
      create: {
        organizationId: org.id,
        userId: staff.userId,
        employeeNumber: staff.employeeNumber,
        fullName: staff.fullName,
        email: staff.email,
        phone: staff.phone,
        department: staff.department,
        employmentType: staff.employmentType,
        branchId: branch.id,
        hireDate: new Date('2023-01-15'),
        createdBy: admin.id,
        bankAccountRef: '0150123400000',
        bankName: 'NMB Bank',
        mobileMoneyRef: staff.phone,
        mobileMoneyProvider: 'M-PESA',
      },
    });
    const existingSalary = await prisma.salaryAssignment.findFirst({
      where: { employeeId: employee.id, isActive: true },
    });
    if (!existingSalary) {
      await prisma.salaryAssignment.create({
        data: {
          organizationId: org.id,
          employeeId: employee.id,
          basicSalary: staff.basicSalary,
          currency: 'TZS',
          hourlyRate: Math.round(staff.basicSalary / 176),
          allowances: { TRANSPORT: 120000, RISK: 80000 },
          effectiveFrom: new Date('2024-01-01'),
          createdBy: admin.id,
        },
      });
    }
  }

  // Office/manager payroll history — one PAID cycle for last month so
  // `/payroll` → My payslips is not an empty demo for office staff (and so the
  // console has a settled run). The current month stays free for a live run.
  const seedRule = await prisma.payrollRuleVersion.findFirst({
    where: { organizationId: org.id, isCurrent: true },
  });
  if (seedRule) {
    // UTC construction keeps the stored @db.Date values on the 1st/last of the
    // month regardless of the server timezone.
    const nowRef = new Date();
    const prevStart = new Date(
      Date.UTC(nowRef.getUTCFullYear(), nowRef.getUTCMonth() - 1, 1),
    );
    const prevEnd = new Date(
      Date.UTC(nowRef.getUTCFullYear(), nowRef.getUTCMonth(), 0),
    );
    const prevKey = `${prevStart.getUTCFullYear()}${String(
      prevStart.getUTCMonth() + 1,
    ).padStart(2, '0')}`;
    const officeCycle = await prisma.payrollCycle.upsert({
      where: {
        organizationId_cycleCode: {
          organizationId: org.id,
          cycleCode: `PAY-${prevKey}`,
        },
      },
      update: {},
      create: {
        organizationId: org.id,
        tenantType: 'INTERNAL_COMPANY',
        cycleCode: `PAY-${prevKey}`,
        periodStart: prevStart,
        periodEnd: prevEnd,
        status: 'PAID',
        ruleVersionId: seedRule.id,
        createdBy: admin.id,
        reviewedBy: admin.id,
        approvedBy: admin.id,
        paidAt: prevEnd,
        paymentReference: `PAYREF-${prevKey}`,
      },
    });
    const officeEmployees = await prisma.employee.findMany({
      where: {
        organizationId: org.id,
        employeeNumber: { startsWith: 'OFF-' },
        status: 'ACTIVE',
      },
      select: {
        id: true,
        employeeNumber: true,
        fullName: true,
        salaryAssignments: {
          where: { isActive: true },
          take: 1,
          select: { basicSalary: true, allowances: true },
        },
      },
    });
    for (const emp of officeEmployees) {
      const assignment = emp.salaryAssignments[0];
      if (!assignment) continue;
      const exists = await prisma.payslipSnapshot.findFirst({
        where: { cycleId: officeCycle.id, employeeId: emp.id },
        select: { id: true },
      });
      if (exists) continue;
      const basic = Number(assignment.basicSalary);
      const allowances =
        assignment.allowances && typeof assignment.allowances === 'object'
          ? Object.values(
              assignment.allowances as Record<string, unknown>,
            ).reduce((sum: number, v) => sum + Number(v ?? 0), 0)
          : 0;
      const gross = basic + allowances;
      const statutory = Math.round(gross * 0.1);
      await prisma.payslipSnapshot.create({
        data: {
          organizationId: org.id,
          cycleId: officeCycle.id,
          employeeId: emp.id,
          employeeNumber: emp.employeeNumber,
          employeeName: emp.fullName,
          inputsSnapshot: { seed: true, source: 'salary_assignment' },
          allowancesSnapshot: assignment.allowances ?? {},
          deductionsSnapshot: { NSSF: statutory },
          calculationResult: {
            grossPay: gross,
            totalDeductions: statutory,
            netPay: gross - statutory,
            currency: 'TZS',
          },
          grossPay: gross,
          totalDeductions: statutory,
          netPay: gross - statutory,
          ruleVersionId: seedRule.id,
          createdBy: admin.id,
        },
      });
    }
  }

  // Module 17-A — APPROVED boots loan ready for HR issue demo
  await prisma.employeeLoan.upsert({
    where: {
      organizationId_loanNumber: {
        organizationId: org.id,
        loanNumber: 'LN-DEMO-001',
      },
    },
    update: {
      status: 'APPROVED',
      loanType: 'SECURITY_BOOTS',
      itemName: 'Security boots size 43',
      approvedBy: admin.id,
      approvedAt: new Date(),
    },
    create: {
      organizationId: org.id,
      employeeId: supervisorEmployee.id,
      loanNumber: 'LN-DEMO-001',
      loanType: 'SECURITY_BOOTS',
      principalAmount: 180000,
      interestRate: 0,
      termMonths: 6,
      monthlyInstallment: 30000,
      status: 'APPROVED',
      purpose: 'Field duty boots replacement',
      itemName: 'Security boots size 43',
      createdBy: supervisorUser.id,
      approvedBy: admin.id,
      approvedAt: new Date(),
    },
  });

  // Demo asset on guard for ESS equipment return / storekeeper confirm smoke.
  // Re-assign if previously returned so re-seed stays usable.
  const radio = await prisma.asset.upsert({
    where: {
      organizationId_assetTag: {
        organizationId: org.id,
        assetTag: 'AST-RADIO-001',
      },
    },
    update: { name: 'Handheld Radio R1', category: 'RADIO' },
    create: {
      organizationId: org.id,
      assetTag: 'AST-RADIO-001',
      name: 'Handheld Radio R1',
      category: 'RADIO',
      status: 'AVAILABLE',
      createdBy: admin.id,
    },
  });
  const activeRadio = await prisma.assetAssignment.findFirst({
    where: {
      organizationId: org.id,
      assetId: radio.id,
      returnedAt: null,
    },
  });
  if (!activeRadio) {
    // Demo radio may be DISPOSED/AVAILABLE after return smokes — reset + re-issue.
    await prisma.asset.update({
      where: { id: radio.id },
      data: { status: 'AVAILABLE' },
    });
    await prisma.assetAssignment.create({
      data: {
        organizationId: org.id,
        assetId: radio.id,
        assignedToEmployeeId: employee.id,
        assignedToGuardId: guardProfile.id,
        notes: 'Demo ESS returnable radio',
        createdBy: admin.id,
      },
    });
    await prisma.asset.update({
      where: { id: radio.id },
      data: { status: 'ASSIGNED' },
    });
  } else if (
    radio.status !== 'ASSIGNED' &&
    radio.status !== 'RETURN_PENDING'
  ) {
    await prisma.asset.update({
      where: { id: radio.id },
      data: { status: 'ASSIGNED' },
    });
  }

  await prisma.asset.upsert({
    where: {
      organizationId_assetTag: {
        organizationId: org.id,
        assetTag: 'AST-BOOTS-001',
      },
    },
    update: { name: 'Security Boots Size 43', category: 'SECURITY_BOOTS' },
    create: {
      organizationId: org.id,
      assetTag: 'AST-BOOTS-001',
      name: 'Security Boots Size 43',
      category: 'SECURITY_BOOTS',
      status: 'AVAILABLE',
      createdBy: admin.id,
    },
  });
  await prisma.asset.upsert({
    where: {
      organizationId_assetTag: {
        organizationId: org.id,
        assetTag: 'AST-CCTV-001',
      },
    },
    update: { name: 'Outdoor CCTV Camera', category: 'CCTV' },
    create: {
      organizationId: org.id,
      assetTag: 'AST-CCTV-001',
      name: 'Outdoor CCTV Camera',
      category: 'CCTV',
      status: 'AVAILABLE',
      createdBy: admin.id,
    },
  });

  await prisma.leaveType.upsert({
    where: {
      organizationId_code: { organizationId: org.id, code: 'ANNUAL' },
    },
    update: { isPaidLeave: true },
    create: {
      organizationId: org.id,
      code: 'ANNUAL',
      name: 'Annual Leave',
      annualQuotaDays: 21,
      isPaidLeave: true,
    },
  });

  await prisma.leaveType.upsert({
    where: {
      organizationId_code: { organizationId: org.id, code: 'UNPAID' },
    },
    update: { isPaidLeave: false },
    create: {
      organizationId: org.id,
      code: 'UNPAID',
      name: 'Unpaid Leave',
      annualQuotaDays: 0,
      isPaidLeave: false,
    },
  });

  const existingRule = await prisma.payrollRuleVersion.findFirst({
    where: { organizationId: org.id, isCurrent: true },
  });
  if (!existingRule) {
    await prisma.payrollRuleVersion.updateMany({
      where: { organizationId: org.id },
      data: { isCurrent: false },
    });
    await prisma.payrollRuleVersion.create({
      data: {
        organizationId: org.id,
        version: 1,
        name: 'TZ Statutory v1 (simplified)',
        rules: {
          nssfEmployeeRate: 0.1,
          payeRate: 0.1,
          currency: 'TZS',
          standardHoursPerMonth: 176,
          otMultiplier: 1.5,
          alertnessConfirmBonus: 500,
          alertnessMissPenalty: 2000,
          alertnessLatePenalty: 500,
          dailyRateDivisor: 22,
          defaultSiteAllowance: 25000,
        },
        effectiveFrom: new Date('2024-01-01'),
        isCurrent: true,
        createdBy: admin.id,
      },
    });
  } else {
    await prisma.payrollRuleVersion.update({
      where: { id: existingRule.id },
      data: {
        rules: {
          nssfEmployeeRate: 0.1,
          payeRate: 0.1,
          currency: 'TZS',
          standardHoursPerMonth: 176,
          otMultiplier: 1.5,
          alertnessConfirmBonus: 500,
          alertnessMissPenalty: 2000,
          alertnessLatePenalty: 500,
          dailyRateDivisor: 22,
          defaultSiteAllowance: 25000,
        },
      },
    });
  }

  // Module 19-A — customer employee payroll service (CUST-DEMO / Jane)
  const janePayrollEmp = await prisma.customerEmployee.findFirst({
    where: {
      organizationId: org.id,
      customerId: customer.id,
      employeeNumber: 'EMP-1001',
    },
  });
  if (janePayrollEmp) {
    await prisma.customerEmployee.update({
      where: { id: janePayrollEmp.id },
      data: {
        bankAccountRef: '0123456789012',
        bankName: 'CRDB Bank',
        mobileMoneyRef: '+255755000100',
        mobileMoneyProvider: 'M-Pesa',
      },
    });

    const existingCustSalary = await prisma.customerSalaryAssignment.findFirst({
      where: {
        organizationId: org.id,
        customerEmployeeId: janePayrollEmp.id,
      },
    });
    if (!existingCustSalary) {
      await prisma.customerSalaryAssignment.create({
        data: {
          organizationId: org.id,
          customerId: customer.id,
          customerEmployeeId: janePayrollEmp.id,
          basicSalary: 850_000,
          currency: 'TZS',
          allowances: { TRANSPORT: 50_000, MEAL: 30_000 },
          deductions: { UNION: 10_000 },
          effectiveFrom: new Date('2024-01-01'),
          createdBy: admin.id,
        },
      });
    }

    const cpayPeriodStart = new Date();
    cpayPeriodStart.setDate(1);
    cpayPeriodStart.setHours(0, 0, 0, 0);
    const cpayPeriodEnd = new Date(cpayPeriodStart);
    cpayPeriodEnd.setMonth(cpayPeriodEnd.getMonth() + 1);
    cpayPeriodEnd.setDate(0);
    cpayPeriodEnd.setHours(23, 59, 59, 999);
    const cpayPeriodKey = cpayPeriodStart
      .toISOString()
      .slice(0, 7)
      .replace(/-/g, '');
    const cpayCycleCode = `CPAY-CUST-DEMO-${cpayPeriodKey}`;

    const cpayRule = await prisma.payrollRuleVersion.findFirst({
      where: { organizationId: org.id, isCurrent: true },
    });

    let cpayCycle = await prisma.payrollCycle.findFirst({
      where: { organizationId: org.id, cycleCode: cpayCycleCode },
    });

    if (!cpayCycle && cpayRule) {
      cpayCycle = await prisma.payrollCycle.create({
        data: {
          organizationId: org.id,
          tenantType: 'CUSTOMER_MANAGED_PAYROLL',
          customerId: customer.id,
          cycleCode: cpayCycleCode,
          periodStart: cpayPeriodStart,
          periodEnd: cpayPeriodEnd,
          status: 'CALCULATED',
          ruleVersionId: cpayRule.id,
          createdBy: admin.id,
          reviewedBy: admin.id,
        },
      });

      for (let d = 1; d <= 5; d++) {
        const day = new Date(cpayPeriodStart);
        day.setDate(d);
        day.setHours(8, 0, 0, 0);
        const clientEventId = `seed-cpay-jane-checkin-${cpayPeriodKey}-${d}`;
        const existsEntry = await prisma.accessEntry.findFirst({
          where: { organizationId: org.id, clientEventId },
        });
        if (!existsEntry) {
          await prisma.accessEntry.create({
            data: {
              organizationId: org.id,
              customerId: customer.id,
              employeeId: janePayrollEmp.id,
              siteId: site.id,
              gateId: gate.id,
              entryType: 'CHECK_IN',
              accessMethod: 'QR',
              recordedBy: admin.id,
              clientEventId,
              recordedAt: day,
            },
          });
        }
      }

      const grossPay = 930_000;
      const totalDeductions = 203_000;
      const netPay = grossPay - totalDeductions;

      const existingCpaySlip = await prisma.payslipSnapshot.findFirst({
        where: {
          cycleId: cpayCycle.id,
          customerEmployeeId: janePayrollEmp.id,
        },
      });
      if (!existingCpaySlip) {
        await prisma.payslipSnapshot.create({
          data: {
            organizationId: org.id,
            cycleId: cpayCycle.id,
            customerEmployeeId: janePayrollEmp.id,
            employeeNumber: 'EMP-1001',
            employeeName: 'Jane Doe',
            inputsSnapshot: {
              daysPresent: 5,
              absentDays: 17,
              totalHours: 40,
              source: 'access.AccessEntry',
            },
            allowancesSnapshot: [
              { code: 'TRANSPORT', amount: 50_000 },
              { code: 'MEAL', amount: 30_000 },
            ],
            deductionsSnapshot: [{ code: 'UNION', amount: 10_000 }],
            calculationResult: {
              grossPay,
              totalDeductions,
              netPay,
              lines: [
                { code: 'BASIC', label: 'Basic salary', amount: 850_000, type: 'EARNING' },
                { code: 'TRANSPORT', label: 'Transport', amount: 50_000, type: 'EARNING' },
                { code: 'MEAL', label: 'Meal', amount: 30_000, type: 'EARNING' },
                { code: 'UNION', label: 'Union', amount: 10_000, type: 'DEDUCTION' },
                { code: 'NSSF', label: 'NSSF', amount: 93_000, type: 'DEDUCTION' },
                { code: 'PAYE', label: 'PAYE', amount: 100_000, type: 'DEDUCTION' },
              ],
            },
            grossPay,
            totalDeductions,
            netPay,
            ruleVersionId: cpayRule.id,
            createdBy: admin.id,
          },
        });
      }

      const payrollInvoice = await prisma.invoice.findFirst({
        where: {
          organizationId: org.id,
          invoiceNumber: 'INV-DEMO-PAYROLL-001',
        },
      });
      if (payrollInvoice && cpayCycle) {
        await prisma.payrollCycle.update({
          where: { id: cpayCycle.id },
          data: { billingInvoiceId: payrollInvoice.id },
        });
      }
    }
  }

  await prisma.jobPosting.upsert({
    where: { id: '00000000-0000-4000-8000-000000000101' },
    update: { status: 'OPEN', publishedAt: new Date(), applicantTrack: 'GUARD' },
    create: {
      id: '00000000-0000-4000-8000-000000000101',
      organizationId: org.id,
      title: 'Security Guard — Industrial Sites',
      department: 'Operations',
      location: 'Dar es Salaam',
      description: 'Experienced security guard for warehouse and industrial client sites.',
      requirements: 'Valid guard license, physical fitness, basic English',
      applicantTrack: 'GUARD',
      status: 'OPEN',
      publishedAt: new Date(),
      createdBy: admin.id,
    },
  });

  await prisma.jobPosting.upsert({
    where: { id: '00000000-0000-4000-8000-000000000102' },
    update: { status: 'OPEN', applicantTrack: 'GUARD' },
    create: {
      id: '00000000-0000-4000-8000-000000000102',
      organizationId: org.id,
      title: 'Site Supervisor — Night Shift',
      department: 'Operations',
      location: 'Dar es Salaam',
      description: 'Lead night-shift guards at industrial sites; report to branch ops.',
      requirements: '2+ years supervisory experience, driver license preferred',
      applicantTrack: 'GUARD',
      status: 'OPEN',
      publishedAt: new Date(),
      createdBy: admin.id,
    },
  });

  await prisma.jobPosting.upsert({
    where: { id: '00000000-0000-4000-8000-000000000103' },
    update: { status: 'OPEN', applicantTrack: 'OFFICE' },
    create: {
      id: '00000000-0000-4000-8000-000000000103',
      organizationId: org.id,
      title: 'Payroll Clerk — Head Office',
      department: 'Payroll',
      location: 'Dar es Salaam HQ',
      description:
        'Office staff role supporting payroll cycles, payslip distribution, and attendance inputs under the Payroll Officer.',
      requirements: 'Basic accounting, Excel literacy, confidentiality',
      applicantTrack: 'OFFICE',
      status: 'OPEN',
      publishedAt: new Date(),
      createdBy: admin.id,
    },
  });

  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(6, 0, 0, 0);
  const monthEnd = new Date(monthStart);
  monthEnd.setDate(5);
  monthEnd.setHours(14, 0, 0, 0);
  const existingAttendance = await prisma.guardAttendance.findFirst({
    where: { guardId: guardProfile.id, clientEventId: 'seed-payroll-att-001' },
  });
  if (!existingAttendance) {
    await prisma.guardAttendance.create({
      data: {
        organizationId: org.id,
        guardId: guardProfile.id,
        siteId: site.id,
        clockInAt: monthStart,
        clockOutAt: monthEnd,
        clockInMethod: 'MOBILE_GPS',
        clockOutMethod: 'MOBILE_GPS',
        clockInLatitude: -6.7924,
        clockInLongitude: 39.2083,
        clockOutLatitude: -6.7924,
        clockOutLongitude: 39.2083,
        supervisorApproved: true,
        clientEventId: 'seed-payroll-att-001',
      },
    });
  }

  // Branch Ops attendance board — open clock-in for "today" (refresh on re-seed)
  const todayClockIn = new Date();
  todayClockIn.setHours(6, 15, 0, 0);
  const existingTodayAtt = await prisma.guardAttendance.findFirst({
    where: { clientEventId: 'seed-branch-att-today-open' },
  });
  if (!existingTodayAtt) {
    await prisma.guardAttendance.create({
      data: {
        organizationId: org.id,
        guardId: guardProfile.id,
        siteId: site.id,
        clockInAt: todayClockIn,
        clockInMethod: 'MOBILE_GPS',
        clockInLatitude: -6.7924,
        clockInLongitude: 39.2083,
        supervisorApproved: false,
        clientEventId: 'seed-branch-att-today-open',
        remarks: 'Demo: on duty for Branch Ops attendance board',
      },
    });
  } else {
    await prisma.guardAttendance.update({
      where: { id: existingTodayAtt.id },
      data: {
        siteId: site.id,
        guardId: guardProfile.id,
        clockInAt: todayClockIn,
        clockOutAt: null,
        supervisorApproved: false,
        remarks: 'Demo: on duty for Branch Ops attendance board',
      },
    });
  }

  void gate;
  void vehicleGate;
  void customerEmployee;

  const cpGate = await prisma.checkpoint.upsert({
    where: {
      organizationId_siteId_code: {
        organizationId: org.id,
        siteId: site.id,
        code: 'CP-GATE-01',
      },
    },
    update: { nfcTagId: 'NFC-CP-GATE-01' },
    create: {
      organizationId: org.id,
      siteId: site.id,
      code: 'CP-GATE-01',
      name: 'Main Gate',
      zone: 'PERIMETER',
      qrCode: 'CP-GATE-01',
      nfcTagId: 'NFC-CP-GATE-01',
      latitude: -6.7924,
      longitude: 39.2083,
    },
  });
  const cpYard = await prisma.checkpoint.upsert({
    where: {
      organizationId_siteId_code: {
        organizationId: org.id,
        siteId: site.id,
        code: 'CP-YARD-01',
      },
    },
    update: { nfcTagId: 'NFC-CP-YARD-01' },
    create: {
      organizationId: org.id,
      siteId: site.id,
      code: 'CP-YARD-01',
      name: 'Yard East',
      zone: 'YARD',
      qrCode: 'CP-YARD-01',
      nfcTagId: 'NFC-CP-YARD-01',
      latitude: -6.7926,
      longitude: 39.2085,
    },
  });
  const existingRoute = await prisma.patrolRoute.findFirst({
    where: {
      organizationId: org.id,
      siteId: site.id,
      name: 'Warehouse perimeter loop',
    },
  });
  // A4a: due at midnight so demo route is LATE/MISSED after day start (no scans seeded)
  const patrolRoute =
    existingRoute ??
    (await prisma.patrolRoute.create({
      data: {
        organizationId: org.id,
        siteId: site.id,
        name: 'Warehouse perimeter loop',
        checkpointIds: [cpGate.id, cpYard.id],
        dueMinutesFromMidnight: 0,
      },
    }));
  if (existingRoute) {
    await prisma.patrolRoute.update({
      where: { id: existingRoute.id },
      data: {
        checkpointIds: [cpGate.id, cpYard.id],
        isActive: true,
        dueMinutesFromMidnight: 0,
      },
    });
  }

  const dayKey = (() => {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  })();
  const patrolMissToken = `[${patrolRoute.id}@${dayKey}]`;
  const existingPatrolMiss = await prisma.fieldAlert.findFirst({
    where: {
      organizationId: org.id,
      siteId: site.id,
      alertType: 'PATROL_MISSED',
      acknowledged: false,
      message: { contains: patrolMissToken },
    },
  });
  if (!existingPatrolMiss) {
    await prisma.fieldAlert.create({
      data: {
        organizationId: org.id,
        siteId: site.id,
        alertType: 'PATROL_MISSED',
        severity: 'HIGH',
        message: `Patrol route missed: Warehouse perimeter loop ${patrolMissToken}`,
        escalationStage: 'SUPERVISOR',
      },
    });
  }

  // CCTV control-room demo — Device type CCTV_CAMERA + config JSON (URLs/metadata only; no Nest video)
  const cctvCameras: Array<{
    code: string;
    name: string;
    vendor: string;
    model: string;
    status: 'ONLINE' | 'OFFLINE';
    gateId?: string;
    config: Record<string, unknown>;
  }> = [
    {
      code: 'CAM-GATE-01',
      name: 'Main Gate Camera',
      vendor: 'Hikvision',
      model: 'DS-2CD2143G2',
      status: 'ONLINE',
      gateId: gate.id,
      config: {
        streamUrl: '',
        embedUrl: '',
        snapshotUrl: '',
        zone: 'Gate',
        gridOrder: 1,
        nvrChannel: 'CH01',
      },
    },
    {
      code: 'CAM-YARD-01',
      name: 'Yard Overview Camera',
      vendor: 'Dahua',
      model: 'IPC-HFW2431S',
      status: 'ONLINE',
      config: {
        streamUrl: '',
        embedUrl: '',
        snapshotUrl: '',
        zone: 'Yard',
        gridOrder: 2,
        nvrChannel: 'CH02',
      },
    },
    {
      code: 'CAM-WH-01',
      name: 'Warehouse Interior Camera',
      vendor: 'Hikvision',
      model: 'DS-2CD2387G2',
      status: 'ONLINE',
      config: {
        streamUrl: '',
        embedUrl: '',
        snapshotUrl: '',
        zone: 'Warehouse',
        gridOrder: 3,
        nvrChannel: 'CH03',
      },
    },
    {
      code: 'CAM-PARK-01',
      name: 'Parking Lot Camera',
      vendor: 'Dahua',
      model: 'IPC-HDW2431T',
      status: 'OFFLINE',
      config: {
        streamUrl: '',
        embedUrl: '',
        snapshotUrl: '',
        zone: 'Parking',
        gridOrder: 4,
        nvrChannel: 'CH04',
      },
    },
  ];

  const seededCameras: Record<string, { id: string }> = {};
  for (const cam of cctvCameras) {
    const row = await prisma.device.upsert({
      where: {
        organizationId_code: { organizationId: org.id, code: cam.code },
      },
      update: {
        name: cam.name,
        vendor: cam.vendor,
        model: cam.model,
        status: cam.status,
        siteId: site.id,
        gateId: cam.gateId ?? null,
        type: 'CCTV_CAMERA',
        connection: 'ONVIF',
        config: cam.config as Prisma.InputJsonValue,
      },
      create: {
        organizationId: org.id,
        siteId: site.id,
        gateId: cam.gateId,
        type: 'CCTV_CAMERA',
        connection: 'ONVIF',
        code: cam.code,
        name: cam.name,
        vendor: cam.vendor,
        model: cam.model,
        status: cam.status,
        config: cam.config as Prisma.InputJsonValue,
        createdBy: admin.id,
      },
    });
    seededCameras[cam.code] = { id: row.id };
  }

  const cctvEvents: Array<{
    dedupeKey: string;
    deviceCode: string;
    payload: Record<string, unknown>;
    minutesAgo: number;
  }> = [
    {
      dedupeKey: 'seed-cctv-intrusion-gate',
      deviceCode: 'CAM-GATE-01',
      minutesAgo: 12,
      payload: {
        event_type: 'INTRUSION',
        severity: 'HIGH',
        confidence: 0.91,
        snapshot_url: '',
        zone: 'Gate',
        object_class: 'PERSON',
        person_count: 1,
        bbox: [412, 188, 96, 274],
        title: 'Person climbed the perimeter fence',
        note: 'Person in restricted zone near Main Gate — verify live view before dispatching.',
      },
    },
    {
      dedupeKey: 'seed-cctv-loitering-yard',
      deviceCode: 'CAM-YARD-01',
      minutesAgo: 45,
      payload: {
        event_type: 'LOITERING',
        severity: 'MEDIUM',
        confidence: 0.78,
        snapshot_url: '',
        zone: 'Yard',
        object_class: 'PERSON',
        person_count: 2,
        bbox: [120, 240, 88, 210],
        title: 'Two people loitering in the yard',
        note: 'Subjects stayed in the yard beyond 5 minutes without a visitor pass.',
      },
    },
    {
      dedupeKey: 'seed-cctv-linecross-wh',
      deviceCode: 'CAM-WH-01',
      minutesAgo: 90,
      payload: {
        event_type: 'LINE_CROSSING',
        severity: 'HIGH',
        confidence: 0.86,
        snapshot_url: '',
        zone: 'Warehouse',
        object_class: 'PERSON',
        person_count: 1,
        bbox: [300, 160, 74, 232],
        title: 'Line crossing at warehouse aisle',
        note: 'Movement crossed the restricted aisle line during non-working hours.',
      },
    },
    {
      dedupeKey: 'seed-cctv-tailgate-gate',
      deviceCode: 'CAM-GATE-01',
      minutesAgo: 70,
      payload: {
        event_type: 'TAILGATING',
        severity: 'HIGH',
        confidence: 0.88,
        snapshot_url: '',
        zone: 'Gate',
        object_class: 'PERSON',
        person_count: 2,
        bbox: [250, 150, 130, 300],
        title: 'Tailgating at the vehicle gate',
        note: 'Two people passed through on a single access card swipe.',
      },
    },
    {
      dedupeKey: 'seed-cctv-blacklist-vehicle',
      deviceCode: 'CAM-GATE-01',
      minutesAgo: 25,
      payload: {
        event_type: 'BLACKLISTED_VEHICLE',
        severity: 'CRITICAL',
        confidence: 0.94,
        snapshot_url: '',
        zone: 'Gate',
        plate_number: 'T123ABC',
        object_class: 'VEHICLE',
        bbox: [180, 260, 340, 210],
        title: 'Blacklisted vehicle at the main gate',
        note: 'Plate T123ABC is on the parking blacklist — deny entry and alert the supervisor.',
      },
    },
    {
      dedupeKey: 'seed-cctv-tamper-parking',
      deviceCode: 'CAM-PARK-01',
      minutesAgo: 130,
      payload: {
        event_type: 'CAMERA_TAMPER',
        severity: 'CRITICAL',
        confidence: 0.97,
        snapshot_url: '',
        zone: 'Parking',
        title: 'Parking camera tamper detected',
        note: 'Camera view obstructed / moved — check the unit and the parking lot physically.',
      },
    },
  ];

  for (const ev of cctvEvents) {
    const deviceId = seededCameras[ev.deviceCode]?.id;
    if (!deviceId) continue;
    const capturedAt = new Date(Date.now() - ev.minutesAgo * 60_000);
    await prisma.deviceEvent.upsert({
      where: {
        organizationId_dedupeKey: {
          organizationId: org.id,
          dedupeKey: ev.dedupeKey,
        },
      },
      update: {
        payload: ev.payload as Prisma.InputJsonValue,
        capturedAt,
        status: 'RECEIVED',
        // Re-seed reopens the demo alert fully: clear any previous triage so
        // "open · awaiting review" never shows a stale routedTo/processedAt.
        routedTo: null,
        processedAt: null,
        error: null,
        deviceId,
        type: 'CCTV_EVENT',
      },
      create: {
        organizationId: org.id,
        deviceId,
        type: 'CCTV_EVENT',
        dedupeKey: ev.dedupeKey,
        payload: ev.payload as Prisma.InputJsonValue,
        status: 'RECEIVED',
        capturedAt,
      },
    });
  }

  const shiftStart = new Date();
  shiftStart.setHours(6, 0, 0, 0);
  const shiftEnd = new Date();
  shiftEnd.setHours(18, 0, 0, 0);
  if (shiftEnd <= new Date()) {
    shiftStart.setHours(18, 0, 0, 0);
    shiftEnd.setDate(shiftEnd.getDate() + 1);
    shiftEnd.setHours(6, 0, 0, 0);
  }

  const existingShift = await prisma.shift.findFirst({
    where: { organizationId: org.id, siteId: site.id, name: 'Day Shift Demo' },
  });
  const shift =
    existingShift ??
    (await prisma.shift.create({
      data: {
        organizationId: org.id,
        siteId: site.id,
        name: 'Day Shift Demo',
        startAt: shiftStart,
        endAt: shiftEnd,
        createdBy: admin.id,
      },
    }));
  await prisma.shift.update({
    where: { id: shift.id },
    data: { startAt: shiftStart, endAt: shiftEnd, status: 'SCHEDULED' },
  });
  const existingAssignment = await prisma.shiftAssignment.findFirst({
    where: { shiftId: shift.id, guardId: guardProfile.id },
  });
  if (existingAssignment) {
    await prisma.shiftAssignment.update({
      where: { id: existingAssignment.id },
      data: { supervisorId: supervisorUser.id, status: 'ASSIGNED' },
    });
  } else {
    await prisma.shiftAssignment.create({
      data: {
        shiftId: shift.id,
        guardId: guardProfile.id,
        supervisorId: supervisorUser.id,
        status: 'ASSIGNED',
      },
    });
  }

  async function ensureWorkflow(code: string, name: string) {
    const def = await prisma.workflowDefinition.upsert({
      where: { organizationId_code: { organizationId: org.id, code } },
      update: {},
      create: {
        organizationId: org.id,
        code,
        name,
        description: `${name} workflow`,
      },
    });
    const ver = await prisma.workflowVersion.findFirst({
      where: { definitionId: def.id, isCurrent: true },
    });
    if (!ver) {
      await prisma.workflowVersion.create({
        data: {
          definitionId: def.id,
          version: 1,
          isCurrent: true,
          steps: {
            create: [
              {
                stepOrder: 1,
                name: 'General Manager Review',
                requiredRole: 'GENERAL_MANAGER',
                minApprovers: 1,
              },
            ],
          },
        },
      });
    }
  }

  await ensureWorkflow('contract-approval', 'Contract Approval');
  await ensureWorkflow('leave-approval', 'Leave Approval');
  await ensureWorkflow('loan-approval', 'Employee Loan Approval');
  await ensureWorkflow('payroll-approval', 'Payroll Approval');
  await ensureWorkflow('petty-cash-approval', 'Petty Cash Approval');
  await ensureWorkflow('payment-voucher-approval', 'Payment Voucher Approval');
  await ensureWorkflow('purchase-order-approval', 'Purchase Order Approval');
  await ensureWorkflow('purchase-request-approval', 'Purchase Request Approval');
  await ensureWorkflow('employee-transfer-approval', 'Employee Transfer Approval');
  await ensureWorkflow('employee-exit-approval', 'Employee Exit Approval');

  // B3 contract-approval: Legal → GM → CEO → CMD (strategic @ ≥10M monthlyFee).
  // Dedicated bump — do not change shared ensureWorkflow (leave/loan stay GM-only).
  {
    const contractApprovalDesc =
      'Contract approval: Marketing/BD submits → Legal → GM → CEO → CMD (strategic if monthlyFee ≥ 10,000,000)';
    const def = await prisma.workflowDefinition.upsert({
      where: {
        organizationId_code: {
          organizationId: org.id,
          code: 'contract-approval',
        },
      },
      update: { description: contractApprovalDesc },
      create: {
        organizationId: org.id,
        code: 'contract-approval',
        name: 'Contract Approval',
        description: contractApprovalDesc,
      },
    });
    const ver = await prisma.workflowVersion.findFirst({
      where: { definitionId: def.id, isCurrent: true },
      include: { steps: { orderBy: { stepOrder: 'asc' } } },
    });
    const cmdThreshold = ver?.steps.find((s) => s.requiredRole === 'CMD')
      ?.amountThreshold;
    const multiOk =
      !!ver &&
      ver.steps.length === 4 &&
      ver.steps[0]?.requiredRole === 'LEGAL' &&
      ver.steps[1]?.requiredRole === 'GENERAL_MANAGER' &&
      ver.steps[2]?.requiredRole === 'CEO' &&
      ver.steps[3]?.requiredRole === 'CMD' &&
      cmdThreshold != null &&
      Number(cmdThreshold) === 10_000_000;
    if (!multiOk) {
      if (ver) {
        await prisma.workflowVersion.update({
          where: { id: ver.id },
          data: { isCurrent: false },
        });
      }
      await prisma.workflowVersion.create({
        data: {
          definitionId: def.id,
          version: (ver?.version ?? 0) + 1,
          isCurrent: true,
          steps: {
            create: [
              {
                stepOrder: 1,
                name: 'Legal Review',
                requiredRole: 'LEGAL',
                minApprovers: 1,
              },
              {
                stepOrder: 2,
                name: 'General Manager Review',
                requiredRole: 'GENERAL_MANAGER',
                minApprovers: 1,
              },
              {
                stepOrder: 3,
                name: 'CEO Approval',
                requiredRole: 'CEO',
                minApprovers: 1,
              },
              {
                stepOrder: 4,
                name: 'CMD Strategic Approval',
                requiredRole: 'CMD',
                minApprovers: 1,
                amountThreshold: 10_000_000,
              },
            ],
          },
        },
      });
    }
  }

  // Portal 35.15 — petty-cash-approval: Finance review → GM over threshold.
  // Legacy single-GM step made Finance's Approve button fail with FORBIDDEN,
  // so Finance could never accept a request in the portal.
  {
    const pettyDesc =
      'Petty cash approval: Finance review (ACCOUNTS_OFFICER) → General Manager over 1,000,000 TZS (Portal 35.15)';
    const def = await prisma.workflowDefinition.upsert({
      where: {
        organizationId_code: {
          organizationId: org.id,
          code: 'petty-cash-approval',
        },
      },
      update: { description: pettyDesc },
      create: {
        organizationId: org.id,
        code: 'petty-cash-approval',
        name: 'Petty Cash Approval',
        description: pettyDesc,
      },
    });
    const ver = await prisma.workflowVersion.findFirst({
      where: { definitionId: def.id, isCurrent: true },
      include: { steps: { orderBy: { stepOrder: 'asc' } } },
    });
    const financeThenGm =
      !!ver &&
      ver.steps.length === 2 &&
      ver.steps[0]?.requiredRole === 'ACCOUNTS_OFFICER' &&
      ver.steps[1]?.requiredRole === 'GENERAL_MANAGER';
    if (!financeThenGm) {
      if (ver) {
        await prisma.workflowVersion.update({
          where: { id: ver.id },
          data: { isCurrent: false },
        });
      }
      await prisma.workflowVersion.create({
        data: {
          definitionId: def.id,
          version: (ver?.version ?? 0) + 1,
          isCurrent: true,
          steps: {
            create: [
              {
                stepOrder: 1,
                name: 'Finance Review',
                requiredRole: 'ACCOUNTS_OFFICER',
                minApprovers: 1,
              },
              {
                stepOrder: 2,
                name: 'General Manager Review',
                requiredRole: 'GENERAL_MANAGER',
                minApprovers: 1,
                amountThreshold: 1_000_000,
              },
            ],
          },
        },
      });
    }
  }

  // §4 Phase 5 — transfer / exit: Department Head → GM (thin matrix).
  // Leave moved to Harden A5 (Supervisor → HR → Dept → GM) below.
  for (const code of [
    'employee-transfer-approval',
    'employee-exit-approval',
  ] as const) {
    const def = await prisma.workflowDefinition.findFirst({
      where: { organizationId: org.id, code },
    });
    if (!def) continue;
    const ver = await prisma.workflowVersion.findFirst({
      where: { definitionId: def.id, isCurrent: true },
      include: { steps: { orderBy: { stepOrder: 'asc' } } },
    });
    const deptHeadOk =
      !!ver &&
      ver.steps.length === 2 &&
      ver.steps[0]?.requiredRole === 'DEPARTMENT_HEAD' &&
      ver.steps[1]?.requiredRole === 'GENERAL_MANAGER';
    if (deptHeadOk) continue;
    if (ver) {
      await prisma.workflowVersion.update({
        where: { id: ver.id },
        data: { isCurrent: false },
      });
    }
    await prisma.workflowVersion.create({
      data: {
        definitionId: def.id,
        version: (ver?.version ?? 0) + 1,
        isCurrent: true,
        steps: {
          create: [
            {
              stepOrder: 1,
              name: 'Department Head Review',
              requiredRole: 'DEPARTMENT_HEAD',
              minApprovers: 1,
            },
            {
              stepOrder: 2,
              name: 'General Manager Review',
              requiredRole: 'GENERAL_MANAGER',
              minApprovers: 1,
            },
          ],
        },
      },
    });
    await prisma.workflowDefinition.update({
      where: { id: def.id },
      data: {
        description: `${def.name}: Department Head → General Manager (§4 Phase 5 thin)`,
      },
    });
  }

  // §4 Harden A5 — leave-approval: Supervisor → HR → Dept Head → GM.
  {
    const leaveDesc =
      'Leave approval: Supervisor → HR → Department Head → General Manager (§4 Harden A5)';
    const def = await prisma.workflowDefinition.upsert({
      where: {
        organizationId_code: {
          organizationId: org.id,
          code: 'leave-approval',
        },
      },
      update: { description: leaveDesc },
      create: {
        organizationId: org.id,
        code: 'leave-approval',
        name: 'Leave Approval',
        description: leaveDesc,
      },
    });
    const ver = await prisma.workflowVersion.findFirst({
      where: { definitionId: def.id, isCurrent: true },
      include: { steps: { orderBy: { stepOrder: 'asc' } } },
    });
    const leaveOk =
      !!ver &&
      ver.steps.length === 4 &&
      ver.steps[0]?.requiredRole === 'SUPERVISOR' &&
      ver.steps[1]?.requiredRole === 'HR_OFFICER' &&
      ver.steps[2]?.requiredRole === 'DEPARTMENT_HEAD' &&
      ver.steps[3]?.requiredRole === 'GENERAL_MANAGER';
    if (!leaveOk) {
      if (ver) {
        await prisma.workflowVersion.update({
          where: { id: ver.id },
          data: { isCurrent: false },
        });
      }
      await prisma.workflowVersion.create({
        data: {
          definitionId: def.id,
          version: (ver?.version ?? 0) + 1,
          isCurrent: true,
          steps: {
            create: [
              {
                stepOrder: 1,
                name: 'Supervisor Review',
                requiredRole: 'SUPERVISOR',
                minApprovers: 1,
              },
              {
                stepOrder: 2,
                name: 'HR Review',
                requiredRole: 'HR_OFFICER',
                minApprovers: 1,
              },
              {
                stepOrder: 3,
                name: 'Department Head Review',
                requiredRole: 'DEPARTMENT_HEAD',
                minApprovers: 1,
              },
              {
                stepOrder: 4,
                name: 'General Manager Review',
                requiredRole: 'GENERAL_MANAGER',
                minApprovers: 1,
              },
            ],
          },
        },
      });
    }
  }

  // §18 Module 18-A — payroll-approval: HR → Finance → GM → CEO.
  {
    const payrollDesc =
      'Payroll approval: Payroll/HR → Finance → General Manager → CEO (§18 company payroll)';
    const def = await prisma.workflowDefinition.upsert({
      where: {
        organizationId_code: {
          organizationId: org.id,
          code: 'payroll-approval',
        },
      },
      update: { description: payrollDesc },
      create: {
        organizationId: org.id,
        code: 'payroll-approval',
        name: 'Payroll Approval',
        description: payrollDesc,
      },
    });
    const ver = await prisma.workflowVersion.findFirst({
      where: { definitionId: def.id, isCurrent: true },
      include: { steps: { orderBy: { stepOrder: 'asc' } } },
    });
    const payrollOk =
      !!ver &&
      ver.steps.length === 4 &&
      ver.steps[0]?.requiredRole === 'HR_OFFICER' &&
      ver.steps[1]?.requiredRole === 'ACCOUNTS_OFFICER' &&
      ver.steps[2]?.requiredRole === 'GENERAL_MANAGER' &&
      ver.steps[3]?.requiredRole === 'CEO';
    if (!payrollOk) {
      if (ver) {
        await prisma.workflowVersion.update({
          where: { id: ver.id },
          data: { isCurrent: false },
        });
      }
      await prisma.workflowVersion.create({
        data: {
          definitionId: def.id,
          version: (ver?.version ?? 0) + 1,
          isCurrent: true,
          steps: {
            create: [
              {
                stepOrder: 1,
                name: 'HR Review',
                requiredRole: 'HR_OFFICER',
                minApprovers: 1,
              },
              {
                stepOrder: 2,
                name: 'Finance Review',
                requiredRole: 'ACCOUNTS_OFFICER',
                minApprovers: 1,
              },
              {
                stepOrder: 3,
                name: 'General Manager Review',
                requiredRole: 'GENERAL_MANAGER',
                minApprovers: 1,
              },
              {
                stepOrder: 4,
                name: 'CEO Approval',
                requiredRole: 'CEO',
                minApprovers: 1,
              },
            ],
          },
        },
      });
    }
  }

  // Thin policy-change: CO drafts/submits; GM alone publishes (CEO/CMD deferred).
  // Avoid CO→GM two-step deadlock when the only CO is also the submitter (creator≠approver).
  {
    const def = await prisma.workflowDefinition.upsert({
      where: {
        organizationId_code: {
          organizationId: org.id,
          code: 'policy-change-approval',
        },
      },
      update: {
        description:
          'Thin policy change: Compliance Officer submits → GM publishes (CEO/CMD deferred)',
      },
      create: {
        organizationId: org.id,
        code: 'policy-change-approval',
        name: 'Policy Change Approval',
        description:
          'Thin policy change: Compliance Officer submits → GM publishes (CEO/CMD deferred)',
      },
    });
    const ver = await prisma.workflowVersion.findFirst({
      where: { definitionId: def.id, isCurrent: true },
      include: { steps: { orderBy: { stepOrder: 'asc' } } },
    });
    const thinOk =
      !!ver &&
      ver.steps.length === 1 &&
      ver.steps[0]?.requiredRole === 'GENERAL_MANAGER';
    if (!thinOk) {
      if (ver) {
        await prisma.workflowVersion.update({
          where: { id: ver.id },
          data: { isCurrent: false },
        });
      }
      await prisma.workflowVersion.create({
        data: {
          definitionId: def.id,
          version: (ver?.version ?? 0) + 1,
          isCurrent: true,
          steps: {
            create: [
              {
                stepOrder: 1,
                name: 'General Manager Approval',
                requiredRole: 'GENERAL_MANAGER',
                minApprovers: 1,
              },
            ],
          },
        },
      });
    }
  }

  // M5-E — IAM role change: staff with users.manage submits → GM approves (creator≠approver).
  {
    const def = await prisma.workflowDefinition.upsert({
      where: {
        organizationId_code: {
          organizationId: org.id,
          code: 'iam-role-change-approval',
        },
      },
      update: {
        description:
          'Thin IAM role change: IT/CISO submits → GM applies roles (SUPER_ADMIN direct setRoles kept as break-glass)',
      },
      create: {
        organizationId: org.id,
        code: 'iam-role-change-approval',
        name: 'IAM Role Change Approval',
        description:
          'Thin IAM role change: IT/CISO submits → GM applies roles (SUPER_ADMIN direct setRoles kept as break-glass)',
      },
    });
    const ver = await prisma.workflowVersion.findFirst({
      where: { definitionId: def.id, isCurrent: true },
      include: { steps: { orderBy: { stepOrder: 'asc' } } },
    });
    const thinOk =
      !!ver &&
      ver.steps.length === 1 &&
      ver.steps[0]?.requiredRole === 'GENERAL_MANAGER';
    if (!thinOk) {
      if (ver) {
        await prisma.workflowVersion.update({
          where: { id: ver.id },
          data: { isCurrent: false },
        });
      }
      await prisma.workflowVersion.create({
        data: {
          definitionId: def.id,
          version: (ver?.version ?? 0) + 1,
          isCurrent: true,
          steps: {
            create: [
              {
                stepOrder: 1,
                name: 'General Manager Approval',
                requiredRole: 'GENERAL_MANAGER',
                minApprovers: 1,
              },
            ],
          },
        },
      });
    }
  }

  // Demo published policy + reported breach (idempotent by unique codes).
  await prisma.policyDocument.upsert({
    where: {
      organizationId_code: {
        organizationId: org.id,
        code: 'POL-DPP-001',
      },
    },
    update: {},
    create: {
      organizationId: org.id,
      code: 'POL-DPP-001',
      title: 'Data Protection Policy',
      category: 'DATA_PROTECTION',
      summary: 'HIGHLINK baseline data protection and personal data handling rules.',
      body:
        'This policy sets out how HIGHLINK collects, processes, stores, and shares personal data in line with applicable data protection law. ' +
        'All staff must report suspected personal-data breaches to the Compliance / DPO register promptly.',
      version: 1,
      status: 'PUBLISHED',
      createdBy: admin.id,
      publishedAt: new Date(),
      publishedBy: admin.id,
    },
  });

  const existingBreach = await prisma.dataBreachCase.findFirst({
    where: {
      organizationId: org.id,
      referenceCode: 'BRCH-00001',
    },
  });
  if (!existingBreach) {
    await prisma.dataBreachCase.create({
      data: {
        organizationId: org.id,
        referenceCode: 'BRCH-00001',
        title: 'Demo — misplaced USB with staff contact list',
        description:
          'A USB drive containing a staff contact spreadsheet was reported missing from HQ admin. ' +
          'No evidence of external access yet; investigation opened for DPO register demo.',
        severity: 'MEDIUM',
        status: 'REPORTED',
        discoveredAt: new Date('2026-07-15T09:00:00.000Z'),
        affectedDataCategories: 'Staff contact details (names, phones, emails)',
        estimatedRecords: 120,
        createdBy: complianceUser.id,
      },
    });
  }

  // Module 32-A — demo consent / lawful-basis record (DPO register).
  const dpoUser =
    (await prisma.user.findUnique({ where: { email: 'dpo1@highlink.co.tz' } })) ??
    admin;
  const existingConsent = await prisma.consentRecord.findFirst({
    where: {
      organizationId: org.id,
      referenceCode: 'CNS-00001',
    },
  });
  if (!existingConsent) {
    await prisma.consentRecord.create({
      data: {
        organizationId: org.id,
        referenceCode: 'CNS-00001',
        subjectType: 'CUSTOMER_EMPLOYEE',
        subjectName: 'Jane Doe',
        subjectEmail: 'jane.doe@demo-mfg.co.tz',
        subjectRef: 'EMP-1001',
        purpose: 'ACCESS_CONTROL',
        lawfulBasis: 'CONSENT',
        channel: 'WEB_FORM',
        status: 'ACTIVE',
        grantedAt: new Date('2026-06-01T08:00:00.000Z'),
        notes: 'Demo consent for site access / biometric gate processing.',
        createdBy: dpoUser.id,
      },
    });
  }

  const existingRisk = await prisma.riskRegisterItem.findFirst({
    where: {
      organizationId: org.id,
      referenceCode: 'RISK-00001',
    },
  });
  if (!existingRisk) {
    await prisma.riskRegisterItem.create({
      data: {
        organizationId: org.id,
        referenceCode: 'RISK-00001',
        title: 'Demo — biometric templates without recorded lawful basis',
        description:
          'Gate biometric enrolment may proceed before a ConsentRecord exists for ACCESS_CONTROL. Residual: complete 32-A register for all enrolled staff.',
        category: 'DATA_PROTECTION',
        severity: 'HIGH',
        status: 'OPEN',
        regulatoryRef: 'PDPA_TANZANIA',
        mitigation: 'DPO review of enrolment vs consent register (CNS-00001).',
        createdBy: dpoUser.id,
      },
    });
  }

  const supplier = await prisma.supplier.upsert({
    where: {
      organizationId_code: { organizationId: org.id, code: 'SUP-UNIFORM' },
    },
    update: {
      status: 'APPROVED',
      tin: '100-123-456',
      vrn: '40-123456-A',
      category: 'GOODS',
      address: 'Nyerere Road, Dar es Salaam',
      bankName: 'CRDB Bank',
      bankAccountName: 'Tanzania Uniform Supplies Ltd',
      bankAccountRef: '0150123456780',
      contactPerson: 'Uniform Supplies Portal',
      contactPhone: '+255712345678',
      contactEmail: 'portal@uniforms.co.tz',
    },
    create: {
      organizationId: org.id,
      code: 'SUP-UNIFORM',
      name: 'Tanzania Uniform Supplies Ltd',
      email: 'orders@uniforms.co.tz',
      phone: '+255712345678',
      tin: '100-123-456',
      vrn: '40-123456-A',
      category: 'GOODS',
      address: 'Nyerere Road, Dar es Salaam',
      bankName: 'CRDB Bank',
      bankAccountName: 'Tanzania Uniform Supplies Ltd',
      bankAccountRef: '0150123456780',
      contactPerson: 'Uniform Supplies Portal',
      contactPhone: '+255712345678',
      contactEmail: 'portal@uniforms.co.tz',
      status: 'APPROVED',
      createdBy: admin.id,
    },
  });

  const stockItem = await prisma.stockItem.upsert({
    where: {
      organizationId_sku: { organizationId: org.id, sku: 'UNIFORM-L' },
    },
    update: { reorderLevel: 10, category: 'UNIFORMS' },
    create: {
      organizationId: org.id,
      sku: 'UNIFORM-L',
      name: 'Security Uniform — Large',
      category: 'UNIFORMS',
      unit: 'EA',
      reorderLevel: 10,
      createdBy: admin.id,
    },
  });

  const bootsItem = await prisma.stockItem.upsert({
    where: {
      organizationId_sku: { organizationId: org.id, sku: 'BOOTS-42' },
    },
    update: { reorderLevel: 8, category: 'SECURITY_BOOTS' },
    create: {
      organizationId: org.id,
      sku: 'BOOTS-42',
      name: 'Security boots — size 42',
      category: 'SECURITY_BOOTS',
      unit: 'EA',
      reorderLevel: 8,
      createdBy: admin.id,
    },
  });
  const radioItem = await prisma.stockItem.upsert({
    where: {
      organizationId_sku: { organizationId: org.id, sku: 'RADIO-H' },
    },
    update: { reorderLevel: 5, category: 'RADIOS' },
    create: {
      organizationId: org.id,
      sku: 'RADIO-H',
      name: 'Handheld radio',
      category: 'RADIOS',
      unit: 'EA',
      reorderLevel: 5,
      createdBy: admin.id,
    },
  });
  const bootsOnHand = await prisma.stockMovement.findFirst({
    where: {
      organizationId: org.id,
      stockItemId: bootsItem.id,
      notes: 'SEED-BOOTS-OPENING',
    },
  });
  if (!bootsOnHand) {
    await prisma.stockMovement.create({
      data: {
        organizationId: org.id,
        stockItemId: bootsItem.id,
        movementType: 'ADJUST',
        quantity: 2,
        notes: 'SEED-BOOTS-OPENING',
        createdBy: admin.id,
      },
    });
  }
  const radioOnHand = await prisma.stockMovement.findFirst({
    where: {
      organizationId: org.id,
      stockItemId: radioItem.id,
      notes: 'SEED-RADIO-OPENING',
    },
  });
  if (!radioOnHand) {
    await prisma.stockMovement.create({
      data: {
        organizationId: org.id,
        stockItemId: radioItem.id,
        movementType: 'ADJUST',
        quantity: 20,
        notes: 'SEED-RADIO-OPENING',
        createdBy: admin.id,
      },
    });
  }

  const extraStock: {
    sku: string;
    name: string;
    category: string;
    reorderLevel: number;
  }[] = [
    {
      sku: 'PHONE-S',
      name: 'Duty smartphone',
      category: 'SMARTPHONES',
      reorderLevel: 4,
    },
    {
      sku: 'CCTV-DOME',
      name: 'Dome CCTV camera (store pack)',
      category: 'CCTV',
      reorderLevel: 2,
    },
    {
      sku: 'PARK-TAG',
      name: 'Parking RFID tag (blank)',
      category: 'PARKING',
      reorderLevel: 20,
    },
    {
      sku: 'OFFICE-A4',
      name: 'A4 copy paper ream',
      category: 'OFFICE',
      reorderLevel: 8,
    },
  ];
  for (const row of extraStock) {
    await prisma.stockItem.upsert({
      where: {
        organizationId_sku: { organizationId: org.id, sku: row.sku },
      },
      update: { category: row.category, reorderLevel: row.reorderLevel },
      create: {
        organizationId: org.id,
        sku: row.sku,
        name: row.name,
        category: row.category,
        unit: 'EA',
        reorderLevel: row.reorderLevel,
        createdBy: admin.id,
      },
    });
  }

  const supplierPortalRole = await prisma.role.findFirstOrThrow({
    where: { organizationId: org.id, code: 'SUPPLIER_PORTAL' },
  });

  await prisma.user.upsert({
    where: { email: 'portal@uniforms.co.tz' },
    update: { supplierId: supplier.id },
    create: {
      email: 'portal@uniforms.co.tz',
      fullName: 'Uniform Supplies Portal',
      passwordHash,
      organizationId: org.id,
      supplierId: supplier.id,
      roles: { create: [{ roleId: supplierPortalRole.id }] },
    },
  });

  const demoPo = await prisma.purchaseOrder.findFirst({
    where: {
      organizationId: org.id,
      supplierId: supplier.id,
      poNumber: 'PO-DEMO-UNIFORM-001',
    },
  });
  if (!demoPo) {
    await prisma.purchaseOrder.create({
      data: {
        organizationId: org.id,
        supplierId: supplier.id,
        poNumber: 'PO-DEMO-UNIFORM-001',
        status: 'ORDERED',
        totalAmount: 400000,
        currency: 'TZS',
        createdBy: admin.id,
        lines: {
          create: [
            {
              description: 'Security Uniform — Large',
              quantity: 5,
              unitPrice: 80000,
              amount: 400000,
              stockItemId: stockItem.id,
            },
          ],
        },
      },
    });
  }

  const supplierPortalUser = await prisma.user.findUniqueOrThrow({
    where: { email: 'portal@uniforms.co.tz' },
  });
  const uniformPo = await prisma.purchaseOrder.findFirstOrThrow({
    where: {
      organizationId: org.id,
      supplierId: supplier.id,
      poNumber: 'PO-DEMO-UNIFORM-001',
    },
  });
  await prisma.supplierSubmission.upsert({
    where: {
      organizationId_referenceNumber: {
        organizationId: org.id,
        referenceNumber: 'INV-DEMO-UNIFORM-001',
      },
    },
    update: {},
    create: {
      organizationId: org.id,
      supplierId: supplier.id,
      purchaseOrderId: uniformPo.id,
      referenceNumber: 'INV-DEMO-UNIFORM-001',
      kind: 'INVOICE',
      status: 'SUBMITTED',
      title: 'Uniforms PO-DEMO-UNIFORM-001',
      description: 'Invoice for 5 × Security Uniform — Large',
      amount: 400000,
      currency: 'TZS',
      paymentStatus: 'UNPAID',
      createdBy: supplierPortalUser.id,
    },
  });

  const existingThread = await prisma.supplierMessage.findFirst({
    where: { organizationId: org.id, supplierId: supplier.id },
  });
  if (!existingThread) {
    const procurementOfficerForMsg = await prisma.user.findUnique({
      where: { email: 'procurement1@highlink.co.tz' },
    });
    await prisma.supplierMessage.create({
      data: {
        organizationId: org.id,
        supplierId: supplier.id,
        authorType: 'PROCUREMENT',
        body: 'Welcome — please invoice PO-DEMO-UNIFORM-001 when uniforms ship.',
        createdBy: procurementOfficerForMsg?.id ?? admin.id,
      },
    });
    await prisma.supplierMessage.create({
      data: {
        organizationId: org.id,
        supplierId: supplier.id,
        authorType: 'SUPPLIER',
        body: 'Acknowledged. Invoice INV-DEMO-UNIFORM-001 is on the portal.',
        createdBy: supplierPortalUser.id,
      },
    });
  }

  const procurementOfficer = await prisma.user.findUnique({
    where: { email: 'procurement1@highlink.co.tz' },
  });
  await prisma.supplier.upsert({
    where: {
      organizationId_code: { organizationId: org.id, code: 'SUP-PENDING' },
    },
    update: {},
    create: {
      organizationId: org.id,
      code: 'SUP-PENDING',
      name: 'Coastal Boot Factory Ltd',
      email: 'sales@coastal-boots.example',
      phone: '+255755000310',
      tin: '100-999-001',
      category: 'GOODS',
      status: 'PENDING',
      contactPerson: 'Juma Coastal',
      createdBy: procurementOfficer?.id ?? admin.id,
    },
  });

  const radioSupplier = await prisma.supplier.upsert({
    where: {
      organizationId_code: { organizationId: org.id, code: 'SUP-RADIO' },
    },
    update: { status: 'APPROVED', category: 'GOODS' },
    create: {
      organizationId: org.id,
      code: 'SUP-RADIO',
      name: 'Coastal Radio Systems Ltd',
      email: 'sales@coastal-radio.example',
      phone: '+255755000311',
      category: 'GOODS',
      status: 'APPROVED',
      createdBy: admin.id,
    },
  });
  const deptHeadUser = await prisma.user.findUnique({
    where: { email: 'depthead1@highlink.co.tz' },
  });
  const existingPr = await prisma.purchaseRequest.findFirst({
    where: {
      organizationId: org.id,
      requestNumber: 'PR-DEMO-001',
    },
  });
  if (!existingPr) {
    const pr = await prisma.purchaseRequest.create({
      data: {
        organizationId: org.id,
        requestNumber: 'PR-DEMO-001',
        department: 'Operations',
        purpose: 'Restock warehouse uniforms',
        status: 'APPROVED',
        createdBy: deptHeadUser?.id ?? admin.id,
        lines: {
          create: [
            {
              description: 'Security Uniform — Large',
              quantity: 10,
              unit: 'EA',
              stockItemId: stockItem.id,
            },
          ],
        },
      },
      include: { lines: true },
    });
    const prLineId = pr.lines[0]!.id;
    const q1 = await prisma.purchaseRequestQuote.create({
      data: {
        organizationId: org.id,
        purchaseRequestId: pr.id,
        supplierId: supplier.id,
        status: 'AWARDED',
        totalAmount: 800000,
        createdBy: procurementOfficer?.id ?? admin.id,
        lines: {
          create: [
            {
              purchaseRequestLineId: prLineId,
              unitPrice: 80000,
              amount: 800000,
            },
          ],
        },
      },
    });
    await prisma.purchaseRequestQuote.create({
      data: {
        organizationId: org.id,
        purchaseRequestId: pr.id,
        supplierId: radioSupplier.id,
        status: 'NOT_SELECTED',
        totalAmount: 850000,
        createdBy: procurementOfficer?.id ?? admin.id,
        lines: {
          create: [
            {
              purchaseRequestLineId: prLineId,
              unitPrice: 85000,
              amount: 850000,
            },
          ],
        },
      },
    });
    await prisma.purchaseRequest.update({
      where: { id: pr.id },
      data: { awardedQuoteId: q1.id },
    });
  }

  // Portal 35.14 / §15 — B2B other security company (thin guard supply).
  const oscCustomer = await prisma.customer.upsert({
    where: {
      organizationId_code: { organizationId: org.id, code: 'CUST-OSC' },
    },
    update: {
      name: 'Demo Partner Security Ltd',
      email: 'partner@demo-security.co.tz',
      billingEmail: 'partner@demo-security.co.tz',
      phone: '+255755000900',
      status: 'ACTIVE',
      serviceTypes: ['RECRUITMENT'],
      paymentTerms: 'NET_30',
      currency: 'TZS',
      isActive: true,
    },
    create: {
      organizationId: org.id,
      code: 'CUST-OSC',
      name: 'Demo Partner Security Ltd',
      email: 'partner@demo-security.co.tz',
      billingEmail: 'partner@demo-security.co.tz',
      phone: '+255755000900',
      status: 'ACTIVE',
      serviceTypes: ['RECRUITMENT'],
      paymentTerms: 'NET_30',
      currency: 'TZS',
      isActive: true,
      createdBy: admin.id,
    },
  });

  const b2bPartner = await prisma.b2bSecurityPartner.upsert({
    where: {
      organizationId_code: { organizationId: org.id, code: 'OSC-DEMO' },
    },
    update: {
      name: 'Demo Partner Security Ltd',
      email: 'partner@demo-security.co.tz',
      status: 'APPROVED',
      customerId: oscCustomer.id,
    },
    create: {
      organizationId: org.id,
      code: 'OSC-DEMO',
      name: 'Demo Partner Security Ltd',
      email: 'partner@demo-security.co.tz',
      phone: '+255755000900',
      status: 'APPROVED',
      customerId: oscCustomer.id,
      createdBy: admin.id,
    },
  });

  const otherSecurityRole = await prisma.role.findFirstOrThrow({
    where: { organizationId: org.id, code: 'OTHER_SECURITY_COMPANY' },
  });

  const partnerUser = await prisma.user.upsert({
    where: { email: 'partner@demo-security.co.tz' },
    update: { b2bPartnerId: b2bPartner.id },
    create: {
      email: 'partner@demo-security.co.tz',
      fullName: 'Demo Partner Security Portal',
      passwordHash,
      organizationId: org.id,
      b2bPartnerId: b2bPartner.id,
      roles: { create: [{ roleId: otherSecurityRole.id }] },
    },
  });
  await prisma.userRole.upsert({
    where: {
      userId_roleId: {
        userId: partnerUser.id,
        roleId: otherSecurityRole.id,
      },
    },
    update: {},
    create: {
      userId: partnerUser.id,
      roleId: otherSecurityRole.id,
    },
  });

  const existingGsr = await prisma.guardSupplyRequest.findFirst({
    where: {
      organizationId: org.id,
      referenceNumber: 'GSR-00001',
    },
  });
  if (!existingGsr) {
    await prisma.guardSupplyRequest.create({
      data: {
        organizationId: org.id,
        partnerId: b2bPartner.id,
        referenceNumber: 'GSR-00001',
        guardCount: 12,
        siteLocation: 'Dar es Salaam — Industrial Zone A',
        startDate: new Date('2026-09-01'),
        endDate: new Date('2026-12-31'),
        criteriaNotes: 'Night shift; basic firearms clearance preferred',
        status: 'SUBMITTED',
        createdBy: partnerUser.id,
      },
    });
  }

  const hrOfficer = await prisma.user.findFirst({
    where: { email: 'hr1@highlink.co.tz', organizationId: org.id },
    select: { id: true },
  });

  await prisma.guardSupplyRequest.upsert({
    where: {
      organizationId_referenceNumber: {
        organizationId: org.id,
        referenceNumber: 'GSR-00002',
      },
    },
    update: {
      status: 'ACCEPTED',
      unitRatePerGuard: 850000,
      discountAmount: 0,
      serviceFeeAmount: 850000 * 8,
      currency: 'TZS',
      processedBy: hrOfficer?.id ?? admin.id,
      processedAt: new Date(),
      staffNotes: 'Accepted for billing demo (Module 15-B)',
    },
    create: {
      organizationId: org.id,
      partnerId: b2bPartner.id,
      referenceNumber: 'GSR-00002',
      guardCount: 8,
      siteLocation: 'Mwanza — Port logistics yard',
      startDate: new Date('2026-10-01'),
      endDate: new Date('2026-12-15'),
      qualifications: 'Licensed guards, English/Swahili',
      urgency: 'HIGH',
      serviceTerms: '8-week cover, billed on acceptance',
      unitRatePerGuard: 850000,
      discountAmount: 0,
      serviceFeeAmount: 850000 * 8,
      currency: 'TZS',
      status: 'ACCEPTED',
      createdBy: partnerUser.id,
      processedBy: hrOfficer?.id ?? admin.id,
      processedAt: new Date(),
      staffNotes: 'Accepted for billing demo (Module 15-B)',
    },
  });

  let pettyFund = await prisma.pettyCashFund.findFirst({
    where: { organizationId: org.id, name: 'HQ Petty Cash' },
  });
  if (!pettyFund) {
    pettyFund = await prisma.pettyCashFund.create({
      data: {
        organizationId: org.id,
        name: 'HQ Petty Cash',
        branchId: branch.id,
        imprestAmount: 500000,
        currentBalance: 500000,
        custodianId: admin.id,
        createdBy: admin.id,
      },
    });
  } else if (!pettyFund.branchId) {
    pettyFund = await prisma.pettyCashFund.update({
      where: { id: pettyFund.id },
      data: { branchId: branch.id },
    });
  }

  const gmUser = await prisma.user.findFirst({
    where: { email: 'gm@highlink.co.tz', organizationId: org.id },
  });
  const issuerId = gmUser?.id ?? admin.id;
  const pcNow = new Date();
  const pcDemos: {
    voucherNumber: string;
    status: 'PENDING' | 'APPROVED' | 'ISSUED' | 'REIMBURSED';
    amount: number;
    purpose: string;
  }[] = [
    {
      voucherNumber: 'PCV-DEMO-001',
      status: 'PENDING',
      amount: 45_000,
      purpose: 'Taxi to warehouse inspection — Module 22-A request',
    },
    {
      voucherNumber: 'PCV-DEMO-002',
      status: 'APPROVED',
      amount: 28_000,
      purpose: 'Stationery for branch ops — approved, awaiting cash issue',
    },
    {
      voucherNumber: 'PCV-DEMO-003',
      status: 'ISSUED',
      amount: 35_000,
      purpose: 'Airtime for field officer — issued, awaiting retirement',
    },
  ];
  for (const row of pcDemos) {
    await prisma.pettyCashVoucher.upsert({
      where: {
        organizationId_voucherNumber: {
          organizationId: org.id,
          voucherNumber: row.voucherNumber,
        },
      },
      update: {
        fundId: pettyFund.id,
        status: row.status,
        amount: row.amount,
        purpose: row.purpose,
        category: 'TRANSPORT',
        branchId: branch.id,
        department: 'Operations',
        approvedBy:
          row.status === 'PENDING' ? null : admin.id,
        issuedBy: row.status === 'ISSUED' || row.status === 'REIMBURSED' ? issuerId : null,
        issuedAt: row.status === 'ISSUED' || row.status === 'REIMBURSED' ? pcNow : null,
        reimbursedAt: row.status === 'REIMBURSED' ? pcNow : null,
        createdBy: supervisorUser.id,
      },
      create: {
        organizationId: org.id,
        fundId: pettyFund.id,
        voucherNumber: row.voucherNumber,
        amount: row.amount,
        purpose: row.purpose,
        category: 'TRANSPORT',
        status: row.status,
        branchId: branch.id,
        department: 'Operations',
        approvedBy:
          row.status === 'PENDING' ? null : admin.id,
        issuedBy: row.status === 'ISSUED' || row.status === 'REIMBURSED' ? issuerId : null,
        issuedAt: row.status === 'ISSUED' || row.status === 'REIMBURSED' ? pcNow : null,
        createdBy: supervisorUser.id,
      },
    });
  }

  // Demo customer invoices for Finance `/finance` roster (send + record payment)
  const invIssue = new Date();
  invIssue.setUTCHours(0, 0, 0, 0);
  const dueIn = (days: number) => {
    const d = new Date(invIssue);
    d.setUTCDate(d.getUTCDate() + days);
    return d;
  };
  const contractByNumber = Object.fromEntries(
    (
      await prisma.contract.findMany({
        where: { organizationId: org.id, customerId: customer.id },
        select: { id: true, contractNumber: true },
      })
    ).map((c) => [c.contractNumber, c.id]),
  );
  const demoInvoices: {
    invoiceNumber: string;
    contractNumber?: string;
    serviceType: string;
    status: 'DRAFT' | 'SENT' | 'PARTIALLY_PAID' | 'PAID' | 'OVERDUE';
    total: number;
    paid: number;
    dueOffset: number;
    line: string;
  }[] = [
    {
      invoiceNumber: 'INV-DEMO-001',
      contractNumber: 'CTR-DEMO-GUARD-2026',
      serviceType: 'SECURITY_GUARD',
      status: 'DRAFT',
      total: 2_500_000,
      paid: 0,
      dueOffset: 30,
      line: 'Guard services — Warehouse A (draft)',
    },
    {
      invoiceNumber: 'INV-DEMO-002',
      contractNumber: 'CTR-DEMO-GUARD-2026',
      serviceType: 'SECURITY_GUARD',
      status: 'SENT',
      total: 4_800_000,
      paid: 0,
      dueOffset: 14,
      line: 'Monthly guard deployment — CUST-DEMO',
    },
    {
      invoiceNumber: 'INV-DEMO-003',
      contractNumber: 'CTR-DEMO-CCTV-2026',
      serviceType: 'CCTV_MONITORING',
      status: 'PARTIALLY_PAID',
      total: 3_600_000,
      paid: 1_200_000,
      dueOffset: 7,
      line: 'CCTV monitoring + access control',
    },
    {
      invoiceNumber: 'INV-DEMO-004',
      contractNumber: 'CTR-DEMO-VISITOR-2026',
      serviceType: 'VISITOR_MANAGEMENT',
      status: 'PAID',
      total: 1_500_000,
      paid: 1_500_000,
      dueOffset: -5,
      line: 'Visitor management service — prior period',
    },
    {
      invoiceNumber: 'INV-DEMO-005',
      contractNumber: 'CTR-DEMO-PARK-2026',
      serviceType: 'PARKING',
      status: 'OVERDUE',
      total: 980_000,
      paid: 0,
      dueOffset: -21,
      line: 'Parking + ANPR gate control — overdue',
    },
    {
      invoiceNumber: 'INV-DEMO-006',
      contractNumber: 'CTR-DEMO-VISITOR-2026',
      serviceType: 'VISITOR_MANAGEMENT',
      status: 'SENT',
      total: 650_000,
      paid: 0,
      dueOffset: -3,
      line: 'Visitor appointment & gate verification (past due → scan→OVERDUE)',
    },
    {
      invoiceNumber: 'INV-DEMO-PAYROLL-001',
      contractNumber: 'CTR-DEMO-PAYROLL-2026',
      serviceType: 'CUSTOMER_PAYROLL',
      status: 'PAID',
      total: 930_000,
      paid: 930_000,
      dueOffset: -2,
      line: 'Customer employee payroll service — CUST-DEMO (Module 20-A paid gate)',
    },
  ];
  for (const inv of demoInvoices) {
    const contractId = inv.contractNumber
      ? (contractByNumber[inv.contractNumber] ?? null)
      : null;
    await prisma.invoice.upsert({
      where: {
        organizationId_invoiceNumber: {
          organizationId: org.id,
          invoiceNumber: inv.invoiceNumber,
        },
      },
      update: {
        customerId: customer.id,
        contractId,
        issueDate: invIssue,
        dueDate: dueIn(inv.dueOffset),
        subtotal: inv.total,
        taxAmount: 0,
        totalAmount: inv.total,
        amountPaid: inv.paid,
        status: inv.status,
        serviceType: inv.serviceType,
        notes: 'Seed demo invoice for Customer + Finance portals',
      },
      create: {
        organizationId: org.id,
        customerId: customer.id,
        contractId,
        invoiceNumber: inv.invoiceNumber,
        issueDate: invIssue,
        dueDate: dueIn(inv.dueOffset),
        subtotal: inv.total,
        taxAmount: 0,
        totalAmount: inv.total,
        amountPaid: inv.paid,
        currency: 'TZS',
        status: inv.status,
        serviceType: inv.serviceType,
        notes: 'Seed demo invoice for Customer + Finance portals',
        createdBy: admin.id,
        lines: {
          create: [
            {
              description: inv.line,
              quantity: 1,
              unitPrice: inv.total,
              amount: inv.total,
            },
          ],
        },
      },
    });

    // Finance ledger consistency: a PAID/PARTIALLY_PAID invoice must have an
    // InvoicePayment row, otherwise REVENUE_COLLECTED / INVOICE_COLLECTED
    // (payment-based KPIs) contradict the invoice `amountPaid`.
    if (inv.paid > 0) {
      const seeded = await prisma.invoice.findUnique({
        where: {
          organizationId_invoiceNumber: {
            organizationId: org.id,
            invoiceNumber: inv.invoiceNumber,
          },
        },
        select: { id: true },
      });
      if (seeded) {
        const paymentReference = `SEED-${inv.invoiceNumber}`;
        const existing = await prisma.invoicePayment.findFirst({
          where: {
            organizationId: org.id,
            invoiceId: seeded.id,
            paymentReference,
          },
          select: { id: true },
        });
        if (!existing) {
          await prisma.invoicePayment.create({
            data: {
              organizationId: org.id,
              invoiceId: seeded.id,
              amount: inv.paid,
              paymentMethod: 'BANK_TRANSFER',
              paymentReference,
              recordedBy: admin.id,
              recordedAt: invIssue,
            },
          });
        }
      }
    }
  }

  const payrollInvoiceAfter = await prisma.invoice.findFirst({
    where: { organizationId: org.id, invoiceNumber: 'INV-DEMO-PAYROLL-001' },
  });
  const cpayForLink = await prisma.payrollCycle.findFirst({
    where: {
      organizationId: org.id,
      tenantType: 'CUSTOMER_MANAGED_PAYROLL',
      customerId: customer.id,
    },
    orderBy: { periodStart: 'desc' },
  });
  if (payrollInvoiceAfter && cpayForLink) {
    await prisma.payrollCycle.update({
      where: { id: cpayForLink.id },
      data: { billingInvoiceId: payrollInvoiceAfter.id },
    });
  }

  void supplier;
  void stockItem;

  await prisma.notificationTemplate.upsert({
    where: { code: 'RECRUITMENT_INTERVIEW' },
    update: {},
    create: {
      code: 'RECRUITMENT_INTERVIEW',
      channel: 'EMAIL',
      subjectTemplate: 'HIGHLINK interview — {{postingTitle}}',
      bodyTemplate:
        'You have been shortlisted for interview for {{postingTitle}}. HIGHLINK Recruitment will contact you with the time and location.',
    },
  });
  await prisma.notificationTemplate.upsert({
    where: { code: 'VISITOR_GATE_CODE' },
    update: {},
    create: {
      code: 'VISITOR_GATE_CODE',
      channel: 'SMS',
      bodyTemplate:
        'HIGHLINK gate code: {{code}}. Valid until {{validUntil}}. Site: {{siteName}}',
    },
  });
  await prisma.notificationTemplate.upsert({
    where: { code: 'FIELD_ALERT_MISSED' },
    update: {},
    create: {
      code: 'FIELD_ALERT_MISSED',
      channel: 'SMS',
      bodyTemplate: 'Field alert: {{message}}',
    },
  });
  await prisma.notificationTemplate.upsert({
    where: { code: 'INVOICE_SENT' },
    update: {},
    create: {
      code: 'INVOICE_SENT',
      channel: 'EMAIL',
      subjectTemplate: 'Invoice {{invoiceNumber}}',
      bodyTemplate: 'Invoice {{invoiceNumber}} for {{amount}} has been sent.',
    },
  });
  for (const tpl of [
    {
      code: 'INVOICE_OVERDUE',
      subject: 'Overdue invoice {{invoiceNumber}}',
      body: 'Invoice {{invoiceNumber}} is overdue. Please arrange payment.',
    },
    {
      code: 'INVOICE_UNPAID',
      subject: 'Unpaid invoice {{invoiceNumber}}',
      body: 'Invoice {{invoiceNumber}} is issued and unpaid.',
    },
    {
      code: 'INVOICE_PAID',
      subject: 'Payment received — invoice {{invoiceNumber}}',
      body: 'Payment for invoice {{invoiceNumber}} is complete.',
    },
    {
      code: 'INVOICE_SUSPENSION_RISK',
      subject: 'Service suspension risk — invoice {{invoiceNumber}}',
      body: 'Invoice {{invoiceNumber}} remains unpaid. Related services may be suspended.',
    },
  ] as const) {
    await prisma.notificationTemplate.upsert({
      where: { code: tpl.code },
      update: {},
      create: {
        code: tpl.code,
        channel: 'EMAIL',
        subjectTemplate: tpl.subject,
        bodyTemplate: tpl.body,
      },
    });
  }
  await prisma.notificationTemplate.upsert({
    where: { code: 'CUSTOMER_PORTAL_INVITE' },
    update: {},
    create: {
      code: 'CUSTOMER_PORTAL_INVITE',
      channel: 'EMAIL',
      subjectTemplate: 'HIGHLINK customer portal access — {{customerName}}',
      bodyTemplate:
        'You have been invited to the HIGHLINK customer portal. Sign in with the temporary password provided by your HIGHLINK administrator.',
    },
  });

  await prisma.notificationTemplate.upsert({
    where: { code: 'CUSTOMER_EMPLOYEE_INVITE' },
    update: {},
    create: {
      code: 'CUSTOMER_EMPLOYEE_INVITE',
      channel: 'EMAIL',
      subjectTemplate: 'HIGHLINK employee access — {{customerName}}',
      bodyTemplate:
        'You have been invited to HIGHLINK employee self-access. Sign in with the temporary password provided by your HIGHLINK administrator.',
    },
  });

  await prisma.notificationTemplate.upsert({
    where: { code: 'EPAYROLL_DUE' },
    update: {},
    create: {
      code: 'EPAYROLL_DUE',
      channel: 'EMAIL',
      subjectTemplate: 'E-payroll due — {{customerCode}} {{payrollMonth}}',
      bodyTemplate:
        'Customer invoice is fully paid. Process the customer payroll disbursement for the payroll month. See due date, employees covered, and approval status in the alert.',
    },
  });

  await prisma.notificationTemplate.upsert({
    where: { code: 'CONTRACT_EXPIRING' },
    update: {},
    create: {
      code: 'CONTRACT_EXPIRING',
      channel: 'EMAIL',
      subjectTemplate: 'Contract {{contractNumber}} is expiring',
      bodyTemplate:
        'Your HIGHLINK contract is marked EXPIRING. Contact your account manager to renew before the end date.',
    },
  });

  for (const p of [
    { code: 'console-sms', category: 'SMS' as const, adapterClass: 'SmsSender' },
    { code: 'console-email', category: 'EMAIL' as const, adapterClass: 'EmailSender' },
    { code: 'console-payment', category: 'PAYMENT' as const, adapterClass: 'ConsolePaymentProvider' },
    { code: 'vision-ai-anpr', category: 'ANPR' as const, adapterClass: 'VisionAiAnprAdapter' },
  ]) {
    await prisma.providerRegistry.upsert({
      where: { code: p.code },
      update: {},
      create: p,
    });
  }

  // Large idempotent VOL-* demo volume (~20/entity) after core demos exist
  await seedDemoVolume(prisma, {
    organizationId: org.id,
    customerId: customer.id,
    siteWarehouseId: site.id,
    siteOfficeId: siteOffice.id,
    branchId: branch.id,
    contractGuardId: guardDemoContract?.id ?? null,
    adminUserId: admin.id,
    supervisorUserId: supervisorUser.id,
    opsUserId:
      (await prisma.user.findUnique({ where: { email: 'ops1@highlink.co.tz' } }))
        ?.id ?? admin.id,
    portalUserId: portalUser.id,
    gateMainId: gate.id,
    passwordHash,
    guardRoleId: guardRole.id,
  });

  const kpiDefs = [
    { code: 'GUARD_HEADCOUNT_ACTIVE', name: 'Active guards', category: 'OPS', unit: 'COUNT' },
    { code: 'GUARD_ON_DUTY', name: 'Guards on duty', category: 'OPS', unit: 'COUNT' },
    { code: 'ATTENDANCE_CLOCK_INS', name: 'Clock-ins', category: 'OPS', unit: 'COUNT' },
    { code: 'ATTENDANCE_APPROVAL_RATE', name: 'Attendance approval rate', category: 'OPS', unit: 'PERCENT' },
    { code: 'ALERTNESS_CONFIRM_RATE', name: 'Alertness confirm rate', category: 'OPS', unit: 'PERCENT' },
    { code: 'FIELD_ALERTS_OPEN', name: 'Open field alerts', category: 'OPS', unit: 'COUNT' },
    { code: 'DEPLOYMENTS_ACTIVE', name: 'Active deployments', category: 'OPS', unit: 'COUNT' },
    { code: 'BRANCHES_ACTIVE', name: 'Active branches', category: 'ENTERPRISE', unit: 'COUNT' },
    { code: 'SITES_ACTIVE', name: 'Active sites', category: 'ENTERPRISE', unit: 'COUNT' },
    { code: 'OPEN_INCIDENTS', name: 'Open incidents', category: 'SAFETY', unit: 'COUNT' },
    { code: 'INCIDENTS_BY_SEVERITY', name: 'Incidents by severity', category: 'SAFETY', unit: 'JSON' },
    { code: 'INCIDENTS_RESOLVED', name: 'Resolved incidents', category: 'SAFETY', unit: 'COUNT' },
    { code: 'VISITOR_APPOINTMENTS', name: 'Visitor appointments', category: 'ACCESS', unit: 'COUNT' },
    { code: 'VISITOR_ENTRIES_ALLOWED', name: 'Visitor entries allowed', category: 'ACCESS', unit: 'COUNT' },
    { code: 'PARKING_ENTRIES', name: 'Parking entries', category: 'ACCESS', unit: 'COUNT' },
    { code: 'PARKING_VIOLATIONS', name: 'Parking violations', category: 'ACCESS', unit: 'COUNT' },
    { code: 'CONTRACTS_ACTIVE', name: 'Active contracts', category: 'COMMERCIAL', unit: 'COUNT' },
    { code: 'CONTRACTS_MRR', name: 'Contract MRR', category: 'COMMERCIAL', unit: 'TZS' },
    { code: 'CUSTOMERS_ACTIVE', name: 'Active customers', category: 'COMMERCIAL', unit: 'COUNT' },
    { code: 'REVENUE_COLLECTED', name: 'Revenue collected', category: 'FINANCE', unit: 'TZS' },
    { code: 'INVOICE_OUTSTANDING', name: 'Invoice outstanding', category: 'FINANCE', unit: 'TZS' },
    { code: 'INVOICE_COLLECTED', name: 'Payments collected', category: 'FINANCE', unit: 'TZS' },
    { code: 'PAYROLL_NET_TOTAL', name: 'Payroll net total', category: 'PAYROLL', unit: 'TZS' },
    { code: 'PAYROLL_GROSS_TOTAL', name: 'Payroll gross total', category: 'PAYROLL', unit: 'TZS' },
    { code: 'PAYROLL_CYCLES_PAID', name: 'Paid payroll cycles', category: 'PAYROLL', unit: 'COUNT' },
    { code: 'EMPLOYEES_ACTIVE', name: 'Active employees', category: 'HR', unit: 'COUNT' },
    { code: 'RECRUITMENT_PIPELINE', name: 'Recruitment pipeline', category: 'HR', unit: 'COUNT' },
    { code: 'CRITICAL_INCIDENTS_OPEN', name: 'Critical open incidents', category: 'SAFETY', unit: 'COUNT' },
    { code: 'COMPLIANCE_POLICIES_PUBLISHED', name: 'Published policies', category: 'COMPLIANCE', unit: 'COUNT' },
    { code: 'COMPLIANCE_BREACHES_OPEN', name: 'Open data breaches', category: 'COMPLIANCE', unit: 'COUNT' },
  ];
  for (const k of kpiDefs) {
    await prisma.kpiDefinition.upsert({
      where: { code: k.code },
      update: { name: k.name, category: k.category, unit: k.unit },
      create: k,
    });
  }

  console.log('Seed complete');
  console.log('  Demo volume: VOL-* (~20 rows/entity) — see summary above');
  console.log('  admin@highlink.co.tz / ChangeMe123!');
  console.log('  gm@highlink.co.tz / ChangeMe123!');
  console.log('  portal@demo-mfg.co.tz / ChangeMe123! (CUSTOMER_PORTAL → CUST-DEMO)');
  console.log('  portal@uniforms.co.tz / ChangeMe123! (SUPPLIER_PORTAL → SUP-UNIFORM)');
  console.log('  SUP-PENDING Coastal Boot Factory (created by procurement1 — SoD approve)');
  console.log('  partner@demo-security.co.tz / ChangeMe123! (OTHER_SECURITY_COMPANY → OSC-DEMO · Portal 35.14)');
  console.log('  guard1@highlink.co.tz / ChangeMe123! (GUARD self-scope; site SITE-WAREHOUSE-A; no ops.manage)');
  console.log('  gate1@highlink.co.tz / ChangeMe123! (GATE_OFFICER)');
  console.log('  parking1@highlink.co.tz / ChangeMe123! (PARKING_OFFICER)');
  console.log('  parking2@highlink.co.tz / ChangeMe123! (PARKING_OFFICER — second approver for permit SoD)');
  console.log('  owner1@highlink.co.tz / ChangeMe123! (VEHICLE_OWNER → T123ABC · E3 self-view)');
  console.log('  contractor1@vendor.co.tz / ChangeMe123! (CONTRACTOR → VIS-DEMO-001/005 · E4 self-view)');
  console.log('  consultant1@auditpartners.tz / ChangeMe123! (CONSULTANT → VIS-DEMO-002/003 · E5 self-view)');
  console.log('  provider1@techcare.tz / ChangeMe123! (SERVICE_PROVIDER → VIS-DEMO-008/009 · E6 self-view)');
  console.log('  supervisor1@highlink.co.tz / ChangeMe123! (SUPERVISOR + ESS + site SITE-WAREHOUSE-A)');
  console.log('  field1@highlink.co.tz / ChangeMe123! (FIELD_OFFICER — AL1 FIELD + site SITE-WAREHOUSE-A only)');
  console.log('  bom1@highlink.co.tz / ChangeMe123! (BRANCH_MANAGER — branch ACL; A7 expands DSM-HQ sites)');
  console.log('  ops1@highlink.co.tz / ChangeMe123! (OPERATIONS_MANAGER)');
  console.log('  hr1@highlink.co.tz / ChangeMe123! (HR_OFFICER — hardened perms)');
  console.log('  accounts1@highlink.co.tz / ChangeMe123! (ACCOUNTS_OFFICER)');
  console.log('  payroll1@highlink.co.tz / ChangeMe123! (PAYROLL_OFFICER)');
  console.log('  procurement1@highlink.co.tz / ChangeMe123! (PROCUREMENT_OFFICER)');
  console.log('  store1@highlink.co.tz / ChangeMe123! (STOREKEEPER — assets returns)');
  console.log('  cctv1@highlink.co.tz / ChangeMe123! (CCTV_OPERATOR — cctv.manage only; no Field ops)');
  console.log('  control1@highlink.co.tz / ChangeMe123! (CONTROL_ROOM — AL1 CONTROL ack + cctv.manage)');
  console.log('  monitor1@highlink.co.tz / ChangeMe123! (SECURITY_OFFICER — CCTV/security monitoring desk)');
  console.log('  depthead1@highlink.co.tz / ChangeMe123! (DEPARTMENT_HEAD — leave step 3; transfer/exit step 1)');
  console.log('  ciso1@highlink.co.tz / ChangeMe123! (CISO)');
  console.log('  auditor1@highlink.co.tz / ChangeMe123! (INTERNAL_AUDITOR — audit.read; compliance GET only)');
  console.log('  callcentre1@highlink.co.tz / ChangeMe123! (CALL_CENTRE)');
  console.log('  cs1@highlink.co.tz / ChangeMe123! (CUSTOMER_SUPPORT — complaints + tickets)');
  console.log('  it1@highlink.co.tz / ChangeMe123! (IT_SUPPORT / ICT Mgr — users helpdesk + support desk + integrations.manage)');
  console.log('  dev1@highlink.co.tz / ChangeMe123! (DEVELOPER — integrator; no users.manage)');
  console.log('  compliance1@highlink.co.tz / ChangeMe123! (COMPLIANCE_OFFICER — policies)');
  console.log('  dpo1@highlink.co.tz / ChangeMe123! (DPO — breach register dpo.manage)');
  console.log('  legal1@highlink.co.tz / ChangeMe123! (LEGAL — contract step 1)');
  console.log('  ceo@highlink.co.tz / ChangeMe123! (CEO — contract step 3)');
  console.log('  cmd@highlink.co.tz / ChangeMe123! (CMD — contract step 4 if fee ≥ 10M)');
  console.log('  marketing1@highlink.co.tz / ChangeMe123! (MARKETING — contract creator)');
  console.log('  bd1@highlink.co.tz / ChangeMe123! (MARKETING — second BD officer, commission accruer)');
  console.log('  Demo customer: CUST-DEMO, site SITE-WAREHOUSE-A, gates GATE-MAIN / GATE-VEHICLE');
  console.log('  Contracts↔Sites (B2): CTR-DEMO-* linked to SITE-WAREHOUSE-A / SITE-OFFICE-DEMO');
  console.log('  Demo employee login: jane.doe@demo-mfg.co.tz / ChangeMe123! (CUSTOMER_EMPLOYEE · EMP-1001 · Portal 35.9)');
  console.log('  Demo vehicle T123ABC RFID-DEMO-T123 permit PRM-DEMO-001 (owner1 · Amina Vehicle Owner)');
  console.log('  Demo parking spaces W-E01…W-O01 at SITE-WAREHOUSE-A (Module 13-J allocation)');
  console.log('  Parking fleet demo: 10× CAR / MOTORCYCLE / TRUCK / BUS (+ ACTIVE permits)');
  console.log('  HR: employee GRD-0001 (John Guard), salary 850k TZS, job posting open');
  console.log('  Branch Ops: ACTIVE deployment GRD-0001 → SITE-WAREHOUSE-A under CTR-DEMO-GUARD-2026 (G2); G3 readiness GRD-0001 OK + firearm, GRD-0002 training only; open FieldAlert; today open attendance seed-branch-att-today-open; EOB demo ×2 at SITE-WAREHOUSE-A');
  console.log('  Customer portal ops: demo incidents INC-DEMO-00001/2/3/4 at SITE-WAREHOUSE-A (incl. CRITICAL RESOLVED for A4b close)');
  console.log('  Branch patrols A4a: Warehouse perimeter loop dueMinutes=0 + FieldAlert PATROL_MISSED (scan-missed / escalate on /branch/alerts)');
  console.log('  Customer portal guards: GRD-0001/2/3 → Warehouse A; GRD-0004 → SITE-OFFICE-DEMO');
  console.log('  CCTV: CAM-GATE-01 / CAM-YARD-01 / CAM-WH-01 / CAM-PARK-01 at SITE-WAREHOUSE-A + 6 rich CCTV_EVENT AI alerts (metadata only)');
  console.log('  ESS: AST-RADIO-001 assigned to GRD-0001 (request return → admin confirms)');
  console.log('  Integrations: console-sms, VISITOR_GATE_CODE template, service token ready');
  console.log('  Role DEVELOPER: integrations.manage + audit.read + notifications.manage + operations.manage (no users.manage)');
  console.log('  Role COMPLIANCE_OFFICER: compliance.manage + audit.read + approvals.act (policies; breach GET)');
  console.log('  Role DPO: dpo.manage + audit.read + documents.manage (breach mutates; not policy publish)');
  console.log('  Roles LEGAL/CEO/CMD: contracts.manage + approvals.act + audit.read + customers.manage');
  console.log('  Role MARKETING: contracts.manage + customers.manage + documents.manage + marketing.manage');
  console.log('  §4 Phase 1: FIELD_OFFICER / BRANCH_MANAGER / OPERATIONS_MANAGER (ops perms; AL1 stage-gated)');
  console.log('  §4 Phase 2: HR_OFFICER harden + ACCOUNTS_OFFICER + PAYROLL_OFFICER (least privilege)');
  console.log('  §4 Phase 3: PROCUREMENT_OFFICER + STOREKEEPER (procurement/inventory/assets gated)');
  console.log('  §4 Phase 4 + A2: CCTV_OPERATOR=cctv.manage; CONTROL_ROOM/Ops Mgr + cctv.manage');
  console.log('  §35.22: SECURITY_OFFICER + SUPERVISOR can open /cctv (supervisors site-scoped)');
  console.log('  §35.22: SECURITY_OFFICER + SUPERVISOR can open /cctv (supervisors site-scoped)');
  console.log('  §4 Phase 5: DEPARTMENT_HEAD / CISO / INTERNAL_AUDITOR (transfer/exit DeptHead→GM)');
  console.log('  §4 Harden A6: CISO/IT users.manage cannot assign SUPER_ADMIN/GM/CEO/CMD/CISO');
  console.log('  §4 Harden A5: leave-approval Supervisor→HR→DeptHead→GM (supervisor1 has approvals.act)');
  console.log('  §4 Phase 6: CALL_CENTRE + IT_SUPPORT + DEVELOPER refine (visitors staff gated)');
  console.log('  Compliance demo: policy POL-DPP-001 (PUBLISHED), breach BRCH-00001 (REPORTED), consent CNS-00001 (ACTIVE), risk RISK-00001 (OPEN)');
  console.log('  Workflow policy-change-approval: CO submits → GENERAL_MANAGER publishes');
  console.log('  Workflow iam-role-change-approval: IT/CISO submits → GENERAL_MANAGER applies');
  console.log('  Workflow contract-approval (B3): Legal → GM → CEO → CMD@10M monthlyFee');
  console.log('  Reporting: 30 KPI definitions seeded (executive dashboard §35.2)');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
