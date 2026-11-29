-- Marekebisho 2026-11-29 — officers who inspect a site must be able to file
-- the report without being granted the broad `operations.manage` capability.
-- CEO and CMD currently hold only contract-approver permissions, so they could
-- not record an inspection at all.
--
-- Idempotent: safe to re-run on every deploy.
INSERT INTO iam.permissions (id, code, name, module)
VALUES (
  gen_random_uuid(),
  'inspection.report',
  'File a site inspection / occurrence note (geofenced)',
  'operations'
)
ON CONFLICT (code) DO NOTHING;

INSERT INTO iam.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM iam.roles r
JOIN iam.permissions p ON p.code = 'inspection.report'
WHERE r.code IN (
  'SUPERVISOR',
  'FIELD_OFFICER',
  'BRANCH_MANAGER',
  'OPERATIONS_MANAGER',
  'REGIONAL_MANAGER',
  'GENERAL_MANAGER',
  'CEO',
  'CMD',
  'CISO',
  'COMPLIANCE_OFFICER',
  'INTERNAL_AUDITOR',
  'SUPER_ADMIN'
)
ON CONFLICT DO NOTHING;
