# LINDO — Geofencing ya Walinzi (Mpango wa Utekelezaji)

Tarehe: 2026-11-28 · Hali: **Awamu 1–3 zimetekelezwa** (hazijacommitiwa); Awamu 4 (background tracking, ramani, polygon, retention) bado

- **Awamu 1 (backend msingi):** schema + migration `0076_lindo_geofence`, `evaluateGeofence()`, sites API (lat/lng/radius), geofence kwenye clock-in/out na alertness. Tests 11.
- **Awamu 2 (visibility):** `LOCATION_PING` kupitia `/field/sync`, `GEOFENCE_EXIT` alert (cooldown 30dk), `GET /attendance/live-locations`, guard-app self-check + ping 15dk, supervisor "Guards on post". Tests 13.
- **Awamu 3 (web):** api-client (site coords, LINDO fields, `listLiveLocations`), site form, Distance/Inside-Outside kwenye attendance board, ukurasa wa `/branch/live-guards`.

## 1. Lengo

Mlinzi anapoingia zamu (clock-in), anapothibitisha alertness, au anapotoka (clock-out), mfumo
ujue **kama yuko ndani ya LINDO (eneo la ulinzi) au lah**, kwa **umbali halisi**, na supervisor
aone hali hiyo. Mlinzi anapotoka eneo wakati wa zamu, mfumo unamwandikia supervisor **alert** na
kurekodi tukio kwa audit.

## 2. Maamuzi (yamekubaliwa)

| Uamuzi | Thamani |
|---|---|
| Nje ya lindo wakati wa clock-in/out/alertness | **Ruhusu + weka alama** (`OUTSIDE_GEOFENCE` + distance). Hakuna kuzuia. |
| Nani anaona location | **Supervisor + Branch/Ops pekee** (admin web + supervisor app). Customer portal na mlinzi mwenyewe: hapana kwa sasa. |
| Location tracking | **Events + ping moja kila dakika 15** wakati wa zamu |
| Eneo | **Mduara** (lat/lng + radius kwa site), default **100m** |
| Kuondoka mapema | **Alert + rekodi** kwa supervisor; clock-out inabaki kufanya kazi popote |

## 3. Hali ya sasa (kilichopo vs kinachokosekana)

**Kilichopo**
- `Site` ina `latitude`/`longitude` (`prisma/schema.prisma:258-278`) — lakini **haipatikani kupitia API**
  (`enterprise.dto.ts:101-161`, `sites.service.ts:39-51` hazina lat/lng).
- `distanceMeters()` ya Haversine ipo (`libs/shared/utils/geo.util.ts:1-16`), radius ni constant 150m (`:18`).
- `verifyGeofence()` (`libs/attendance/application/attendance.service.ts:802-812`) inatumika **clock-in pekee**
  na kuandika `remarks: 'GEOFENCE_WARNING'` — haizuii, haihifadhi umbali, haitengenezi alert.
- `FieldAlert` ipo (`schema.prisma:946-965`, `alertType`/`severity` ni free strings) — seed ina `'GEOFENCE'`.
- Mobile ina GPS (`expo-location`, `location.ts:78`) ikiwa na `accuracyMeters` + `source`
  (`live|cached|fallback_demo`), lakini payloads zinatumwa `{latitude, longitude}` pekee.
- Supervisor app ina board inayopoll kila 20s (`supervisor-app/app/(app)/index.tsx:101-105`).

**Kinachokosekana**
- Hakuna radius kwa site, hakuna ping/tracking, hakuna endpoint ya location ya mlinzi.
- Hakuna geofence kwenye clock-out / alertness / patrol.
- `fallback_demo` GPS ni coordinates za SITE-WAREHOUSE-A (`config.ts:11-14` = seed `seed.ts:1266-1267`) —
  **muhimu:** fix ya fallback haipaswi kuhesabiwa kama "ndani ya lindo" kwa uhakika.

## 4. Mabadiliko ya data (Prisma)

1. **`Site`** (schema `enterprise`): ongeza
   - `geofenceRadiusM Int @default(100) @map("geofence_radius_m")`
2. **`GuardAttendance`** (schema `attendance`): ongeza
   - `clockInDistanceM Float?`, `clockOutDistanceM Float?`
   - `clockInGeofence String?`, `clockOutGeofence String?` — `INSIDE | OUTSIDE | UNKNOWN`
   - `clockInAccuracyM Float?`, `clockOutAccuracyM Float?`
   - `clockInGpsSource String?`, `clockOutGpsSource String?` — `live | cached | fallback_demo`
3. **`AlertnessCheck`**: `distanceM Float?`, `geofence String?`, `accuracyM Float?`, `gpsSource String?`
4. **Model mpya `GuardLocationPing`** (schema `attendance`):
   `id, organizationId, guardId, attendanceId?, siteId, latitude, longitude, accuracyM?,
   distanceM?, geofence (INSIDE/OUTSIDE/UNKNOWN), gpsSource, deviceTime, serverReceivedAt,
   clientEventId @unique`; index `[organizationId, guardId, serverReceivedAt]`, `[attendanceId]`.
5. Migration `0076_lindo_geofence` (idempotent; `db push` kwenye deploy inaunda yenyewe).

## 5. Backend

**Geo**
- `libs/shared/utils/geo.util.ts`: ongeza `DEFAULT_GEOFENCE_RADIUS_M = 100` (badilisha 150),
  na `evaluateGeofence({ point, accuracyM, center, radiusM })` →
  `{ status: 'INSIDE'|'OUTSIDE'|'UNKNOWN', distanceM, reason }`.
  Kanuni ya `UNKNOWN`: center haina coords, au `gpsSource !== 'live'`, au `accuracyM > radius/2`.

**Sites (API)**
- `libs/enterprise/presentation/dto/enterprise.dto.ts`: `Create/UpdateSiteDto` + `latitude?`,
  `longitude?`, `geofenceRadiusM? (30..5000)`; `SiteResponseDto` irudishe.
- `libs/enterprise/application/sites.service.ts`: `toDto` na create/update zihifadhi.
- Hakuna permission mpya — `enterprise.manage` ipo.

**Attendance**
- `GpsDto`: ongeza `accuracyMeters?`, `source?`.
- `attendance.service.ts`:
  - `clockIn`: tumia radius ya site + `evaluateGeofence`, hifadhi distance/status/accuracy/source,
    weka remark `OUTSIDE_GEOFENCE` (badala ya/zaidi ya `GEOFENCE_WARNING`).
  - `clockOut`: ongeza check sawa (leo haipo kabisa) + hifadhi.
  - `toDto`/`AttendanceListItemDto`: rudisha `distanceM`, `geofence`, `lastSeenAt` (bila lat/lng).
- `alertness.service.ts:confirm`: check + hifadhi distance/status/accuracy/source.
- Audit: `guard.geofence-outside` (`resourceType: 'GuardAttendance'`, `after` ikiwa na distance/status).

**Ping ya location (offline-safe)**
- Ongeza event type `LOCATION_PING` kwenye `FieldSyncEventDto` handling (`field-sync.service.ts`):
  inaunda `GuardLocationPing`, inahesabu geofence, na **ina-dedupe kwa `clientEventId`**.
- Kanuni: ping inakubaliwa tu kama mlinzi ana attendance iliyo wazi; ping < 5 dakika baada ya
  iliyopita inapuuzwa (`DUPLICATE`).

**Alert ya kuondoka lindo**
- Ping ya `OUTSIDE` ikiwa attendance wazi → tengeneza `FieldAlert` `alertType='GEOFENCE_EXIT'`,
  `severity='MEDIUM'`, message yenye umbali + muda; **cooldown 30dk** (usitengeneze alert mpya
  kama tayari kuna `GEOFENCE_EXIT` isiyo-acknowledged kwa attendance hiyo).
- Hakuna escalation mpya — utaratibu uliopo wa `field-alerts.service.ts` unatumika.

**Endpoint mpya za kusoma (supervisor/ops)**
- `GET /attendance/live-locations?siteId=` — `@RequireAnyPermissions('attendance.manage','operations.manage')`,
  site-scoped kwa `allowedSiteIds`. Kurudisha kwa kila attendance iliyo wazi:
  `guard {id, fullName}, site {id, code, name}, lastSeenAt, distanceM, geofence, gpsSource, stale`
  (`stale = lastSeenAt > 30dk`), pamoja na lat/lng (permission-gated).
- `GET /attendance/:id/location-history` — pings za attendance moja (kikomo 500), kwa audit.

## 6. Guard app (`mobile/guard-app`)

1. `services/duty.ts` / `sites.ts`: `/attendance/me/duty` sasa inarudisha
   `site: { id, code, name, latitude, longitude, geofenceRadiusM }` — ongeza kwenye types.
2. `lib/geo.ts` mpya: `distanceMeters()` + `evaluateGeofence()` (mirror ya backend).
3. Kabla ya `enqueueClockIn` / `enqueueClockOut` / alertness: hesabu hali, onyesha `Banner`:
   - ndani: "Uko ndani ya lindo (±12m)"
   - nje: "⚠ Uko nje ya lindo — 340m kutoka {site}"
   - GPS si live: "GPS si live (cached/fallback) — uhakika mdogo"
   **Hakuna kuzuia** (maamuzi ya §2); hoja zote zinatumwa.
4. `location.ts`: rudisha `accuracyMeters`/`source` kwenye payload za outbox
   (`offline/outbox.ts` event payloads).
5. **Ping kila dakika 15** wakati wa zamu: `services/duty-ping.ts` — timer ya foreground
   (`AppState`) + `enqueueLocationPing()` kwenye outbox (`LOCATION_PING`), flush ikiwa online.
   Kikomo kinachoandikwa wazi: **app ikiwa imefungwa, haipigi** (background location = phase 2,
   inahitaji `ACCESS_BACKGROUND_LOCATION` + review ya store).
6. Home screen: `Banner` ya "nje ya lindo" ikiwa ping/fix ya mwisho ni nje.

## 7. Supervisor app (`mobile/supervisor-app`)

- `app/(app)/supervise.tsx` ("Guards on post"): ongeza kwa kila mlinzi —
  `StatusPill` (`Inside` kijani / `Outside` nyekundu / `Unknown` kijivu / `Stale` njano),
  `distanceM`, `lastSeenAt`, na `siteName`.
- Poll kila 30s kwa `GET /attendance/live-locations` (mfumo ule ule wa `BOARD_POLL_MS`,
  ukizingatia onyesho la `refreshing` tofauti na poll).
- Alerts screen: `GEOFENCE_EXIT` itaonekana moja kwa moja (hakuna mabadiliko).

## 8. Web (admin-web)

**Hakuna map library yoyote kwenye frontend nzima** (leaflet/mapbox/maplibre — hakuna), na
`/branch/page.tsx:401-405` inasema wazi "Deferred: GPS map". Kwa hiyo **Awamu 1–3 ni table**
(haraka, hakuna dependency mpya); ramani ni Awamu 4 hiari.

1. **API client** (`frontend/packages/api-client/src/branch-ops.ts`):
   - `Site` type + `createSite`/`updateSite` payloads: ongeza `latitude?`, `longitude?`, `geofenceRadiusM?`.
   - `AttendanceRecord`: ongeza `distanceM?`, `geofence?`, `lastSeenAt?`.
   - Function mpya `listLiveLocations(siteId?)` → `GET /api/v1/attendance/live-locations`.
2. **Site form** (`apps/admin-web/app/(portals)/branch/sites/page.tsx`, `CreateSiteModal` 353-472):
   ongeza lat/lng (`type="number"`, step 0.000001) + radius (30–5000), validation ya range;
   onyesha `geofenceRadiusM` kwenye orodha ya sites.
3. **Attendance board** (`apps/admin-web/app/(portals)/branch/attendance/page.tsx`):
   column ya `Distance` (`— | 12m | 340m`) + `StatusBadge` `Inside/Outside`; filter ya "Nje ya lindo"
   kando ya filter zilizopo za `geofenceWarning` (87, 185, 521-527).
4. **Ukurasa mpya** `apps/admin-web/app/(portals)/branch/live-guards/page.tsx`:
   `DataTable` ya `listLiveLocations()` — Mlinzi, Site, Hali (StatusBadge), Umbali, Last seen,
   GPS source; Refresh ya mkono + auto-refresh ya 30s (mfumo ule wa customer attendance).
   Ongeza tab kwenye `branch/_components/BranchShell.tsx` (`BRANCH_TABS`) na route kwenye
   `frontend/packages/permissions/src/index.ts` (`ADMIN_PORTALS`, `operations.manage`).
5. **Customer portal:** **hakuna mabadiliko** (maamuzi ya §2). `PortalSite`/`/me/*` zinabaki bila coords.

**Awamu 4 (hiari):** `maplibre-gl` + `react-map-gl` kwenye `frontend/packages/ui` (`<GuardLocationMap>`),
ramani ya live, na kuchukua nafasi ya table kwenye live-guards.

## 9. Privacy, usalama na audit

- Location inaonekana kwa `attendance.manage`/`operations.manage` tu; customer portal **haipati** lat/lng.
- Hakuna background tracking bila idhini mpya ya mtumiaji.
- Kila `OUTSIDE` tukio lina audit entry; ping historia inahifadhiwa (retention: phase 2 —
  purge baada ya siku 90).
- `gpsSource !== 'live'` haipaswi kamwe kuonyeshwa kama "verified inside".

## 10. Uthibitisho

1. **Unit/logic** (`tsx` script): `evaluateGeofence` — ndani/nje/unknown (hakuna coords, accuracy kubwa,
   fallback source); haversine dhidi ya umbali unaojulikana (Dar es Salaam ~111km kwa 1°).
2. **API**: clock-in ndani → `geofence=INSIDE, distanceM~0`; clock-in nje → `OUTSIDE` + remark;
   clock-out nje → sawa; alertness nje → sawa.
3. **Field sync**: batch yenye `LOCATION_PING` ×3 → rows 3; ping mfupi kuliko 5dk → `DUPLICATE`;
   `clientEventId` ile ile → haitoi row ya pili.
4. **Alert**: ping ya kwanza ya `OUTSIDE` → `FieldAlert GEOFENCE_EXIT` 1; ya pili ndani ya 30dk → hakuna mpya.
5. **Mobile**: `tsc --noEmit` ×3 apps; jaribio la mkono kwenye simu (ndani/nje ya site ya majaribio).
6. **Web**: page ya sites inahifadhi radius; attendance page inaonyesha Distance.
7. **Deploy**: migration 0076 + seed ya radius; health 200; hakuna 401 kwenye worker.

## 11. Awamu

- **Awamu 1 (msingi, siku 2–3):** schema + geo util + sites API + clock-in/out/alertness geofence + tests.
- **Awamu 2 (visibility, siku 2):** ping endpoint + FieldAlert + live-locations + supervisor app.
- **Awamu 3 (web, siku 1–2):** site form + attendance columns + Live guards page.
- **Awamu 4 (baadaye):** background location, ramani (map), polygon, retention/purge.
