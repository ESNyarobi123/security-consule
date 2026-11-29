# Marekebisho ya Security System — mpango (2026-11-29)

Vyanzo: PDF ya marekebisho (vipengele 1–6). Hali: **vipengele 2–6 vimetekelezwa** (hazijacommitiwa); #1 ilikuwa tayari prod.

## Maamuzi yaliyokubaliwa

| # | Ombi | Uamuzi |
|---|---|---|
| 1 | LINDO geofence | **Imetekelezwa tayari** (Awamu 1–3, prod `9915e6e`). Sheria: **alert + rekodi**, si kuzuia — PDF inasema "kuzuia", tulichagua alama + supervisor alert |
| 2 | Maofisa kuripoti wakiwa lindoni | Tumia **`operations/inspections` iliyopo**, ongeza geofence kwenye inspection |
| 3 | Alertness 30dk/1h/2h/3h/4h | Chaguo kwa kila kipindi cha zamu; linawekwa kwenye attendance/shift |
| 4 | Roster 8/12/24/36/48h | **Shift moja mfululizo** (si blocks) |
| 5 | Siku za mapumziko 1–4/mwezi | Scheduler anachagua kwa kila mlinzi kwa mwezi |
| 6 | Nani hapangwi shift | Orodha tuli: CMD, CEO, GM, BM, HoD, HR, PROCUREMENT, LEGAL, DPO, **+ SUPER_ADMIN** |

## 2. Ripoti za maofisa ndani ya lindo

### Hali ya sasa
Hakuna moduli ya "inspections" — ni mwonekano wa `OccurrenceEntry` (EOB) kwa categories
`SUPERVISOR_COMMENT` / `HANDOVER_NOTE`; kuandika ni `POST /occurrence-book`
(`occurrence.service.ts:69-102`). `OccurrenceEntry` **haina GPS** na CEO/CMD hawana
permission ya kuandika.

### Mabadiliko (yaliyotekelezwa)
1. `OccurrenceEntry`: `latitude, longitude, distanceM, geofence, accuracyM, gpsSource`
   (migration `0077`).
2. `CreateOccurrenceDto` + `gps { latitude, longitude, accuracyMeters?, source? }`;
   `create()` inahesabu geofence kwa kutumia site + radius na kuhifadhi (haizuii).
3. Permission mpya **`inspection.report`** (migration `0078` + seed) inaruhusu
   `POST /occurrence-book` pamoja na `operations.manage`/`attendance.manage`;
   imepewa SUPERVISOR, FIELD_OFFICER, BRANCH_MANAGER, OPERATIONS_MANAGER,
   REGIONAL_MANAGER, GENERAL_MANAGER, **CEO**, **CMD**, CISO, COMPLIANCE_OFFICER,
   INTERNAL_AUDITOR, SUPER_ADMIN.
4. Supervisor app: `expo-location` imeongezwa, `services/location.ts` (fix moja),
   na `createInspection()` sasa inatuma GPS. app.json ina permission texts.
5. Web EOB: `createOccurrenceEntry` client inakubali `gps` (browser geolocation ni ya hiari).

## 3. Alertness — cadence inayochaguliwa (30dk/1h/2h/3h/4h)

### Hali ya sasa
- `AlertnessCheck` (`schema.prisma:909-936`) haina dhana ya interval.
- `scheduleForDuty()` (`alertness.service.ts:108-238`) inaunda checks kwenye clock-in kwa kutumia **env pekee**:
  `ALERTNESS_INTERVAL_MINUTES` (default 120), jitter ±30dk, `maxChecks = min(env||6, 12)`, `ALERTNESS_DEFAULT_DUTY_HOURS` (8).
- `POST /attendance/alertness/schedule` inaunda **check moja** tu (`ScheduleAlertnessDto` haina frequency).
- Web modal ina Guard/Site/Due-at pekee (`branch/attendance/page.tsx:946-1020`).
- Supervisor app haina UI ya kuschedule (ingawa server inamruhusu kwa permission).

### Mabadiliko
1. **Schema:** `GuardAttendance.alertnessFrequencyMinutes Int?` (cadence ya zamu hiyo) na
   `Shift.alertnessFrequencyMinutes Int?` (default ya shift). Migration `0077_roster_alertness`.
2. **DTO:** `ScheduleAlertnessDto` + `frequencyMinutes?: 30|60|120|180|240` (@IsIn).
   `ClockInDto` (guard + supervisor) + `frequencyMinutes?` ili mlinzi/supervisor achague wakati wa kuanza zamu.
3. **Service:** `scheduleForDuty()` ipokee `frequencyMinutes` (precedence: request → attendance → shift → env 120).
   - `maxChecks` itokane na window/interval (`Math.ceil(windowMs/intervalMs)`), cap 96 (si 6/12).
   - Jitter isizidi `min(interval/2 - 1dk, env jitter)`; interval 30dk → jitter 10dk.
   - `schedule()` ikiwa na `frequencyMinutes` na attendance iliyo wazi → itengeneze mfululizo kwa window ile (reuse loop).
4. **API client + web:** select ya cadence kwenye schedule modal na kwenye supervisor clock-in; onyesho la cadence kwenye attendance row.
5. **Guard app:** hakuna mabadiliko ya lazima — inaonyesha `scheduledAt` zilizorudishwa.

### Uthibitisho
- Test: interval 30 kwa window 8h → checks 16 (si 6); jitter ≤ interval/2; precedence inafuata request→attendance→shift→env.

## 4. Roster — masaa 8/12/24/36/48

### Hali ya sasa
`Shift` ina `startAt`/`endAt` pekee (`schema.prisma:782-798`). `ShiftsService.create()`
(`shifts.service.ts:28-101`) **haina** validation ya `endAt > startAt`, hakuna cap ya muda,
hakuna overlap check. Web modal ina preset moja tu: now → now+8h (`branch/shifts/page.tsx:165-166`).

### Mabadiliko
1. **Schema:** `Shift.durationHours Int?` (inayohesabiwa na kuhifadhiwa kwa ripoti) na
   `Shift.alertnessFrequencyMinutes Int?` (kutoka §3).
2. **Validation ya server** (`shifts.service.ts`):
   - `endAt > startAt` (kosa `INVALID_SHIFT_WINDOW`);
   - muda ≤ **48h** (`SHIFT_TOO_LONG`), na ≥ 1h;
   - `durationHours = (endAt - startAt)/3600000`, lazima iwe moja ya 8/12/24/36/48 au
     ndani ya ±15dk ya moja yao (`NON_STANDARD_SHIFT_LENGTH` — onyo, si kuzuia).
   - Overlap: mlinzi/staff asipewe shifts mbili zinazogongana (index + check).
3. **Web** (`CreateShiftModal`): preset buttons **8h / 12h / 24h / 36h / 48h** zinazoweka
   `endAt = startAt + N`; pickers zinaendelea kuwepo kwa marekebisho ya mkono.
   Jedwali la shifts linaonyesha duration na cadence ya alertness.

## 5. Siku za mapumziko 1–4 kwa mwezi

### Mabadiliko
1. **Model mpya `GuardOffDay`** (schema `operations`):
   `id, organizationId, guardId, date @db.Date, note?, createdBy?, createdAt`,
   `@@unique([guardId, date])`, `@@index([organizationId, date])`.
2. **Service (`OffDaysService`** mpya ndani ya `libs/operations`): create/bulk-set/list/delete.
   - Kanuni: **kiwango cha juu siku 4 kwa mlinzi kwa mwezi wa kalenda** (`MAX_OFF_DAYS_PER_MONTH = 4`);
     kurudia tarehe ile ile = `OFF_DAY_EXISTS`; tarehe zilizopita haziruhusiwi.
   - Audit: `guard.off_day.added` / `guard.off_day.removed`.
3. **Mgongano na roaster:** `ShiftsService.create()` inakataa kuweka mlinzi kwenye shift
   inayoingiliana na off-day yake (`GUARD_OFF_DAY`), ikiwa na tarehe.
4. **API:** `POST /operations/off-days` (bulk kwa mlinzi/mwezi), `GET /operations/off-days?month=YYYY-MM&guardId=`,
   `DELETE /operations/off-days/:id`; permission `operations.manage`.
5. **Web:** sehemu mpya kwenye `/branch/shifts` — "Off days" panel: chagua mlinzi + mwezi,
   chagua siku 1–4 (calendar), onyesho la matumizi (mf. "2/4 used").

## 6. Shift za wafanyakazi wasio walinzi

### Hali ya sasa
`ShiftAssignment.guardId` ni FK kwa `GuardProfile` pekee (`schema.prisma:803,807`), na
`CreateShiftDto.guardIds` inahakiki GuardProfiles pekee (`shifts.service.ts:35-64`).
Wafanyakazi wengine wapo kwenye `Employee` (`employmentType SUPERVISOR|ADMIN|OTHER`) lakini
hawana uhusiano na shifts.

### Mabadiliko
1. **Schema:** `ShiftAssignment.guardId String?` (si lazima tena) + `employeeId String?`
   (FK kwa `Employee`), pamoja na uhusiano `employee Employee?`. Kanuni: **mmoja tu** kati ya
   `guardId`/`employeeId` akiwa na thamani (inahakikiwa kwenye service).
2. **Orodha ya kuzuiwa (static):** `ROLES_EXCLUDED_FROM_SHIFTS = [SUPER_ADMIN, CMD, CEO,
   GENERAL_MANAGER, BRANCH_MANAGER, HEAD_OF_DEPARTMENT, HR, PROCUREMENT, LEGAL_OFFICER, DPO]`
   kwenye `libs/operations/application/shift-policy.ts`. Mfanyakazi mwenye role yoyote kati ya
   hizi anakataliwa (`ROLE_NOT_SHIFTABLE`).
3. **DTO/service:** `CreateShiftDto` + `employeeIds?: string[]`; service inahakiki Employee iko
   kwenye org, `status !== TERMINATED/SUSPENDED`, na roles zake haziko kwenye orodha iliyozuiwa.
   `assignments` zinaundwa kwa `employeeId`.
4. **API client + web:** `CreateShiftModal` inaonyesha sehemu mbili — **Walinzi** na
   **Wafanyakazi** (orodha inachuja roles zilizozuiwa); `ShiftResponseDto` ina jina la mfanyakazi.
5. **Supervisor app:** `shifts.tsx` inaonyesha majina ya wafanyakazi kwenye shift (read-only).

### Uthibitisho wa jumla
- Unit tests: shift window validation (8/12/24/36/48), 49h rejected, off-day cap 4, off-day
  conflict, excluded role rejected, cadence precedence, 30m series length.
- `tsc` ya backend + apps 3, `next build` ya admin-web, migration `0077` kwenye deploy chain.
