// Run from backend with a disposable PostgreSQL database initialized with prisma db push.
// TEST_DATABASE_URL=... node -r ts-node/register/transpile-only -r tsconfig-paths/register test/roster-live-profile.cjs
if (
  !process.env.TEST_DATABASE_URL ||
  !new URL(process.env.TEST_DATABASE_URL).pathname.startsWith(
    '/pssms_roster_check_',
  )
) {
  throw new Error('Use a disposable pssms_roster_check_* test database');
}
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const db = new (require('@prisma/client').PrismaClient)();
const {
  ShiftsService,
} = require('../libs/operations/application/shifts.service');
const {
  OffDaysService,
} = require('../libs/operations/application/off-days.service');
const audit = { record: async () => {} };
const service = new ShiftsService(db, audit);
const off = new OffDaysService(db, audit);
async function run() {
  const organizationId = crypto.randomUUID(),
    siteId = crypto.randomUUID(),
    month = '2027-01';
  const user = {
    id: 'admin',
    roles: ['SUPER_ADMIN'],
    organizationId,
    allowedSiteIds: [],
  };
  await db.organization.create({
    data: { id: organizationId, name: 'test', code: organizationId },
  });
  const branch = await db.branch.create({
    data: { organizationId, code: 'test', name: 'test' },
  });
  await db.site.create({
    data: {
      id: siteId,
      organizationId,
      branchId: branch.id,
      code: 'site',
      name: 'site',
    },
  });
  const [a, b, c, d] = await Promise.all(
    ['A', 'B', 'C', 'D'].map(
      async (employeeNumber) =>
        (
          await db.guardProfile.create({
            data: { organizationId, userId: employeeNumber, employeeNumber },
          })
        ).id,
    ),
  );
  for (let n = 0; n <= 4; n++)
    assert.equal(
      (
        await off.setMonth(
          { guardId: a, month, days: [2, 3, 4, 5].slice(0, n) },
          user,
        )
      ).length,
      n,
    );
  await assert.rejects(
    off.setMonth({ guardId: a, month, days: [1, 2, 3, 4, 5] }, user),
  );
  await off.setMonth({ guardId: a, month, days: [2] }, user);
  await service.relief(siteId, user, [c, d]);
  await assert.rejects(service.relief(siteId, { ...user, roles: [] }, [a]));
  await off.setMonth({ guardId: c, month, days: [2] }, user);
  const windows = [1, 3, 5].map((day, i) => ({
    date: month + '-0' + day,
    startAt: month + '-0' + day + 'T18:00:00Z',
    endAt: month + '-0' + (day + 1) + 'T06:00:00Z',
    utcOffsetMinutes: 0,
    primaryGuardId: [a, b, a][i],
  }));
  const result = await service.generateMonth(
    { siteId, month, windows, name: 'night', guardIds: [a, b] },
    user,
  );
  assert.deepEqual(
    result.days.map((r) => r.guardIds),
    [[d], [b], [a]],
  );
  const row = await db.shiftAssignment.findFirstOrThrow({
    where: { shiftId: result.days[0].shiftId },
  });
  const replace = (id) =>
    service.replaceAssignment(
      row.shiftId,
      row.id,
      { replacementGuardId: id },
      user,
    );
  await assert.rejects(replace(c), /off during/);
  await service.relief(siteId, user, [b, c, d]);
  await service.create(
    { ...windows[0], siteId, name: 'other', guardIds: [b] },
    user,
  );
  await assert.rejects(replace(b), /overlapping/);
  await off.setMonth({ guardId: c, month, days: [] }, user);
  await replace(c);
  assert.equal(
    (await db.shiftAssignment.findUnique({ where: { id: row.id } })).status,
    'REPLACED',
  );
  await assert.rejects(replace(b));
  const { AuthService } = require('../libs/identity/application/auth.service');
  const {
    JwtStrategy,
  } = require('../libs/identity/infrastructure/jwt.strategy');
  const auth = new AuthService(db);
  const account = await db.user.create({
    data: {
      organizationId,
      email: organizationId + '@example.test',
      fullName: 'Old',
      passwordHash: 'unused',
    },
  });
  const payload = {
    sub: account.id,
    organizationId,
    roles: ['SUPER_ADMIN'],
    allowedSiteIds: [],
  };
  const validate = () => JwtStrategy.prototype.validate.call({ auth }, payload);
  assert.deepEqual((await validate()).roles, []);
  await db.user.update({
    where: { id: account.id },
    data: { fullName: 'New', siteAccess: { create: { siteId } } },
  });
  assert.deepEqual((await validate()).allowedSiteIds, [siteId]);
  assert.equal((await validate()).fullName, 'New');
  await db.userSiteAccess.deleteMany({ where: { userId: account.id } });
  assert.deepEqual((await validate()).allowedSiteIds, []);
  await db.user.update({
    where: { id: account.id },
    data: { isActive: false },
  });
  await assert.rejects(validate(), (err) => err.getStatus() === 401);
  console.log('Roster and live user profile checks passed');
}
run()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
