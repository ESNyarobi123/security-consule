# System Review — Web API + Apps zote tatu (2026-11-25)

Review kamili ya: **backend web API** (api-gateway, core-api, identity, shared, mobile-facing domains),
**guard-app**, **gate-verification-app**, **supervisor-app**. Kila sehemu ilisomwa code halisi
(file-by-file kwa apps zote tatu; bootstrap, auth plumbing, na mobile-facing endpoints kwa backend).

> **Status (2026-11-25, baada ya review):** CRITICAL zote 3 na HIGH zote zimerekebishwa kwenye code
> (commit `c0ded90` = CRITICAL; HIGH ziko kwenye working tree). Kinachobaki ni hatua za server:
> rotate `JWT_SECRET`, `PSSMS_APP_PASSWORD`, `INTEGRATION_SERVICE_TOKEN` na passwords za demo accounts
> kwenye `infra/docker/.env.prod`, kisha deploy. Rekebisho za HIGH: refresh sessions (DB-backed,
> rotation + reuse detection + logout + revoke kwa password change), `typ` check kwenye strategy,
> Throttler + login lockout kwenye core-api, apps hazitoki tena kwa network error, outbox ya guard-app
> ina per-guard ownership + duplicate clock-in block + SYNCING recovery, `/field/sync` ina batch cap,
> internal surface imefungwa (Caddy 404 + token guard constant-time), CORS allowlist, Swagger dev-only,
> 500 halimwagiki, na supervisor notes ni per-item.

**Verdict fupi:** Application layer iko nzuri kwa ujumla — site/branch scoping inatumika consistently,
audit trails zipo, tokens ziko SecureStore kwenye apps, outbox ya guard-app ina msingi mzuri
(UNIQUE clientEventId, DUPLICATE semantics). **Ila si production-ready** kwa sababu za: secrets
zilizo-hardcoded (JWT secret + credentials kwenye apps zote 3 + DB password), auth chain yenye
matatuo pande zote (refresh irrevocable + apps zinatoka kwa haraka), na gaps za reliability
(hakuna rate limiting, timeouts, SOS queue).

---

## 1. CRITICAL — rekebisha LEO

| # | Tatizo | Wapi | Hatari |
|---|--------|------|--------|
| C1 | **JWT_SECRET = hardcoded default** — `backend/.env` ina halisi `JWT_SECRET=change_me_long_random_string`, na code ina fallback ile ile (`backend/libs/identity/infrastructure/jwt.strategy.ts:31-34`, `identity.module.ts:39`). AUTH_MODE=dual inakubali HS256 local tokens. | backend | Mwenye access kwa API anaweza **kutengeneza token ya SUPER_ADMIN** na allowedSiteIds zozote — full compromise, refresh pia inatumia secret ile ile. |
| C2 | **Credentials za production zime-hardcoded na prefill kwenye login za apps zote 3:** `guard1@highlink.co.tz / ChangeMe123!` (`mobile/guard-app/src/constants/config.ts:19-22`, `app/login.tsx:23-24`), `supervisor1@…` (`mobile/supervisor-app/src/constants/config.ts:1-4`, `app/login.tsx:22-23`), `gate1@…` + hint ya **admin** (`mobile/gate-verification-app/src/constants/config.ts:7-13`, `app/login.tsx:22-23`). Pia `scripts/e2e-*.mjs` defaults. | apps zote | APK yoyote iliyotolewa inabeba login inayofanya kazi ya prod — supervisor app ina authority ya approve/replace/mark-missed. |
| C3 | **DB password ya `pssms_app` ime-commitiwa** kwenye migration: `CREATE ROLE pssms_app LOGIN PASSWORD 'pssms_app_password'` (`backend/prisma/migrations/0003_rls_core/migration.sql:18`). Hakuna `ALTER ROLE` popote (grep-verified). | backend | Prod inaunganisha kama role hii (full DML kwenye schemas zote) — iama password ni ya repo-public, au deploy haiwezi connect. |

**Action ya pamoja:** rotate zote (JWT_SECRET yenye 64+ random chars, passwords za accounts zote
zilizooneshwa, `pssms_app`), kisha **fail-fast kwenye boot** (kata startup iapo JWT_SECRET
ipo/inafanana na default). Toa prefill za login — release builds ziwe na fields tupu.

---

## 2. HIGH — auth chain (tatizo la pande zote)

**Backend (`backend/libs/identity/application/auth.service.ts:188-207`, `jwt.strategy.ts:144-157`):**
- Refresh tokens ni **stateless, hazizungushiwi (no rotation), hazivunjikiwi (irrevocable)** — hakuna session store, `jti`, wala reuse detection. Token ya wizi inaishi siku 7, **na `changePassword` haivunji** refresh tokens zilizopo.
- **`typ` claim haichekwi** — refresh token (7d, `typ:'refresh'`) inakubaliwa kama **Bearer access token** kwenye route zote; `validate()` inajenga AuthUser bila `organizationId`/roles, na `OrgContextInterceptor` inaruka RLS transaction kabisa (`org-context.interceptor.ts:31-37`).
- RBAC inasomwa moja kwa moja kutoka JWT claims — permission changes zinachelewa hadi 15min; mtumiaji aliyezimwa anabaki na access mpaka token ishe.

**Apps zote 3 (`src/services/api.ts` kila app):**
- `refreshAccessToken()` inarudisha `null` kwa **kosa lolote** — pamoja na network error offline/captive portal — na `apiRequest` inaita `invalidateSession()` kwa zote. **Muda mfupi wa mtandao = hard logout** katikati ya shift.
- Sign-out inafuta local state tu; **hakuna revoke endpoint** (backend haipo kabisa).

**Fix pande zote:**
1. Backend: session store ya refresh tokens (Redis/table) + rotation + reuse detection; kagua `typ` kwenye access strategy; bump token version kwenye password change/deactivation; ongeza `POST /auth/logout` (revoke).
2. Apps: invalidate **tu** pale `/auth/refresh` inarudisha 401/403 ya wazi; network errors ziwe "retryable" — session isifutwe.
3. Apps: sign-out ifanye best-effort revoke kwa server.

---

## 3. HIGH — usalama wa mtandao (backend)

- **Hakuna rate limiting kwenye prod na hakuna login lockout.** Throttler (120 req/min) ipo `api-gateway` tu (`api-gateway/src/app.module.ts:8-21`) — ila gateway **haiwepo kwenye prod path** (`docker-compose.prod.yml:41`, Caddy inaelekeza `api.hisgc.co.tz` moja kwa moja kwa core-api). `POST /auth/login` (`auth.service.ts:55-79`) inarekodi failures tu — hakuna lockout/backoff. Gate codes za wageni zinaweza kufanyiwa brute-force (iapo in-memory limit ndogo ya 30/min kwa verify pekee).
  **Fix:** ThrottlerModule + Redis kwenye core-api (login, refresh, gate-verify, field/sync) + account lockout ya taratibu.
- **Internal surface iko internet:** `core-api/src/internal.controller.ts:13-15` (`internal/v1` — pamoja na invoice payments na device/ANPR ingest) ni `@Public()` + ServiceTokenGuard; token ina fallback `'dev_integration_token'` na ulinganisho `!==` (si constant-time) (`service-token.guard.ts:13`). Gateway 404-block haipo tena.
  **Fix:** funga internal routes kwenye docker network (port/hostname toautotoukitwa na Caddy); token lazima iwepo (hakuna default); `timingSafeEqual`.
- **CORS ina-reflect origin yoyote + credentials** (`core-api/src/main.ts:45-50`, pia reporting/api-gateway). **Fix:** allowlist ya domains zinazojulikana.
- **Swagger iko wazi prod** (`core-api/src/main.ts:132-135`, `https://api.hisgc.co.tz/docs` + `/docs-json`). **Fix:** gate kwa NODE_ENV.
- **Kosa la 500 linamwagikia client:** `shared/filters/http-exception.filter.ts:93-95` inarudisha `exception.message` halisi (Prisma/schema details) na **hailogi stack server-side**. **Fix:** log kwa requestId; generic message + requestId kwa client.

---

## 4. HIGH — integrity ya data (guard-app outbox + server)

Hii inaathiri **attendance ya payroll-grade**:

1. **Duplicate clock-in kwa re-press:** kila press inatengeneza UUID mpya (`clock-in.ts:30-40`), server dedupe (kwa `clientEventId`) inalinda retry za event moja tu, si presses mbili za mtumiaji. Offline, `openAttendanceId` inawekwa baada ya ACK tu — Home bado inaonyesha "Clock in" → guard anabonyeza tena → **records mbili za shift moja**.
   **Fix:** block CLOCK_IN mpya wakati CLOCK_IN PENDING/SYNCING ipo kwenye device; server idedupe CLOCK_IN kwa guard+site+open-window kama backstop.
2. **App ikiuawa katikati ya apply:** `markSyncing` → POST → loop ya `applySyncResult`; kill baada ya server kukubali lakini kabla ya `setOpenAttendanceId` → row inabaki SYNCING, `listSyncable` (`offline/outbox.ts:180-188`) inaiona, server ina attendance wazi phone haijui → re-clock-in = duplicate. SYNCING zinarejea queue baada ya sync nyengine yenye mafanikio — inaweza kuchukua siku.
   **Fix:** zaani SYNCING kwenye `listSyncable` (au revert mwanzoni mwa `syncOutboxNow`) — clientEventId dedupe inalinda.
3. **State bleed kwenye simu za pamoja:** `logout()`/`invalidateSession()` (`auth-store.ts:65-69`) zinafuta SecureStore tu — **SQLite outbox, `openAttendanceId`, duty cache zinabaki**. Guard A anaye na CLOCK_IN queued itatumwa kwenye `/field/sync` chini ya token ya guard B (payload haina guard identity), na B anaweza kufunga attendance ya A (`clock-out.ts:19-24`).
   **Fix:** funga outbox rows/openAttendance kwa userId (au wipe/park kwenye login ya mtumiaji mwingine); **server ipinge events ambazo payload haifanani na guard aliye-authenticated**.
4. **Server-side batch isiyo na mipaka:** `/field/sync` ina `@IsArray` bila `@ArrayMaxSize`, payloads ni `Record<string, unknown>` zinazotumiwa kwa `as` casts zisizokaguliwa (`field-sync.service.ts:35-189`); batch nzima ni transaction moja ya 30s — backlog ndefu inaweza kufeli na kurejelea milele.
   **Fix:** cap batch (mf. 200), DTO halisi kwa kila event type, chunk kwa per-event transactions.

---

## 5. MEDIUM — reliability ya apps (mfumo mmoa, tatizo moa)

- **Hakuna timeout/AbortController kwenye fetch zote za apps zote 3** (verified: hakuna matumizi popote). RN haina default timeout kwenye Android → spinner milele, buttons zimekwama, SOS inabaki "inatumwa".
  **Fix:** wrapper yenye AbortController (~15-30s) inayorudisha retryable ApiError.
- **SOS/emergency iko online-only, bila idempotency:** `/attendance/field-alerts` haipati `clientEventId` (tofauti na parking-patrol), na hakuna outbox fallback — **failed send = dharura haifikia ofisi kamwe**; lost response = duplicate panic alert.
  **Fix:** clientEventId + enqueue retryable (au "unsent SOS" state inayoonekana).
- **Hakuna auto-flush ya outbox** kwenye reconnect au foreground (`sync.ts` — ni manual/action-triggered tu). Records zinaweza kukaa siku.
  **Fix:** flush kwenye NetInfo reconnect + AppState foreground, yenye backoff.
- **REJECTED rows:** zinaretry milele (zipo kwenye `listSyncable`), na screens zinabakisha form iliyojaa → re-press = duplicate incident. **Fix:** per-row outcomes, delete/retry action kwenye outbox screen, usiretry codes zisizo-transient.
- **Parking-patrol online-only = silent data loss** (`parking-patrol.ts:37-62`) — eleza kwenye outbox kama events zote nyingine.
- **Stale duty cache** (`duty.ts:42-57`): guard alihamishwa alipo offline anaweza kuqueue events kwa siteId ya zamani. **Fix:** cachedAt + flag kwenye payloads.
- **useOnline:** `isConnected !== false` inahesabu "unknown" kama online na inapuuza `isInternetReachable` — kwa SOS gate tumia `isConnected && isInternetReachable !== false`.
- **Outbox hai-prunii** ACCEPTED/DUPLICATE rows — DB inakua bila mpaka.

---

## 6. MEDIUM — tenant isolation na backend internals

- **RLS inaruka kimyakimya** token isipo na `organizationId` (ona §2 typ-confusion), na Prisma inadondosha `undefined` kutoka `where` → schemas bila RLS zinakuwa unscoped. RLS (migration 0003) inaweka **`iam`, `audit`, `enterprise`, `integrations` nje** — user/loginHistory/audit zinaweza kusomwa cross-tenant. **Fix:** reject requests zisizo na organizationId (isipo service token); ongeza RLS kwenye iam/audit.
- **reporting-service hairegister OrgContextInterceptor** (`reporting-service/src/main.ts:31`) — RLS-eligible tables zinarudisha zero rows, zisizo-RLS ni unscoped.
- **clientEventId ni namespace ya globali** (`schema.prisma:856+`, `@@unique` moja) — dup checks hazina org predicate; mtu anayejua UUID ya org nyingine anapokea record yao (pamoja na `idNumber` kwenye gate verify). **Fix:** `@@unique([organizationId, clientEventId])` + dup lookup scoped.
- **employee-number allocation ni racy** (`workforce/application/employee-number.util.ts:16-37`, commit 8258fa4) — max-scan/probe loop; concurrent provisioning moja inakufa kwa 500. **Fix:** retry kwenye unique violation au per-org sequence.
- **TOTP haina replay protection** (`shared/utils/totp.util.ts:84-109`) — code iliyonasa inarudiwa ndani ya dirisha la ~90s. **Fix:** hifadhi last-used counter.
- **Login timing oracle + expiresIn hardcoded** (`auth.service.ts:55-79`, `:338`). **Fix:** dummy bcrypt compare; derive kutoka config.

---

## 7. Correctness za apps (per-app highlights)

### guard-app
- SOS gate, emergency button spinning (§5). Categories zikikosea kufika offline, default `'SECURITY_BREACH'` inatumwa → REJECTED loop milele. MFA inagundulika kwa **regex kwenye message prose** (`login.tsx:43-45`) — tumia structured error code (ApiError inaibeba). Alertness pending inatoweka list mara moja inapo-queue — REJECTED baadaye = guard aliamini ame-confirm. Sign-out hakuna confirm dialog. ESS "profile missing" pia regex (`/ESS_PROFILE_MISSING|linked/i`). `employee.ts` inadhani array bila normalization.

### supervisor-app
- **Note moja ya pamoja inamwagikia incident mbaya:** `incidents.tsx:21,62-77` — resolution/closure note ni state moja ya list header; Resolve kwenye B inaandika text ya A (audit trail iliyocharibika; closureApprovalNote pia). Pia clock-in/mark-missed remarks (`attendance.tsx:24`, `alertness.tsx:23`). **Fix:** per-item sheet/`Record<id, string>`.
- **Stale-site race:** `attendance.tsx:29-53` (+ alerts/incidents/patrols/eob) — hakuna sequencing/abort; response ya site A inaweza kufika baada ya B na ku-render/approve rows za A chini ya header ya B. **Fix:** request counter/AbortController.
- **Board poll (20s, requests 6):** hakuna overlap guard; `refreshing={busy}` inaflasha spinner kila poll (`index.tsx:101-105`). **Fix:** skip tick ikiwa load inaendelea; flag tofauti kwa user-initiated refresh.
- Lists zote fetched bila pagination (attendance inafetch mara mbili) — ongeza take/cursor.
- `GET /operations/deployments` inafetch unfiltered, client-side filter (`supervise.tsx:22-28`) — tumia `?siteId=`.
- Prod URL ni hardcoded fallback kwenye config (`config.ts:15`) — build isiyokuwa na `EXPO_PUBLIC_API_BASE` inaelekea prod kimyakimya.

### gate-verification-app
- **Entry/exit mode haisync:** `verify.tsx:20-24` inamata mode mara moja (`useState(initialMode)`); push mpya au "Next visitor" hairemount → guard anayetaka exit anaye kwenye screen ya Entry (labels + POST za entry). **Fix:** sync mode kwenye effect au key screen kwa mode.
- **Site/gate fallback za kimya:** `useDuty.tsx:66-72,51-56` — saved code → `DEMO_SITE_CODE` → `available[0]`, gate auto-select `list[0]` → verify dhidi ya gate guard siyo. **Fix:** hakuna fallback; gate selection iwe wajibu kabla ya Verify; ondoa DEMO_SITE_CODE.
- Exit branch inapuuza `response.entry.denyReason` (`verify.tsx:91`) — DENIED bila sababu.
- Raw enums zinapigwa render (`result.tsx:45-48` — `DENIED_GATE_MISMATCH`) — map kwa maneno ya binadamu.
- Late response ya submit inaweza kuvuta guard kwenda result screen aliyoacha (`verify.tsx:70-134`) — abort/ignore baada ya unmount.
- `refresh()` ya duty inafanyika mara mbili startup + kila focus (`useDuty.tsx:92-97`) — dedupe kwa in-flight ref.
- `getStaffAccess().catch(() => [])` inaficha kosa — "Staff: 0" ya uwongo.

---

## 8. Ukaguzi wa contract (apps ⇄ backend) — vinao rudi pamoja

| Dhana ya app | Backend halisi | Hali |
|---|---|---|
| Site scoping kwa `allowedSiteIds` | `assertSiteAccess`/`siteScopeWhere` inatumika consistently (attendance, patrols, OB, incidents, ESS) | ✅ Thibitishwa |
| Server inakataa self-approval | OB ina SoD (recorder≠approver); incidents state machine ni server-driven | ✅ (endelea kwa attendance approve — thibitisha test) |
| Refresh `{refreshToken}` → inaweza kurudisha mpya | Stateless, **haizungushii** — apps zinabaki na ya zamani | ⚠️ Badilisha pamoja (rotation §2) |
| `clientEventId` replay → verdict ile ile | Inafanya kazi, ila namespace globali (§6) | ⚠️ Scope kwa org |
| `/field/sync` payload inabeba guard context | Payload ni open `Record`, hakuna ukaguzi dhidi ya token | ❌ Ongeza validation (§4.3) |
| MFA/ESS errors kwa structured codes | Backend inatuma message prose | ❌ Ongeza `code` kwenye error body, apps zitumie |
| Logout/revoke endpoint | Haipo kabisa | ❌ Ongeza (§2) |
| Gate codes: 8-char HMAC + 30/min in-memory | Imethibitishwa | ✅ (ongeza Redis liming kwa multi-instance) |

---

## 9. Roadmap iliyopangwa

**P0 — leo (security):**
1. Rotate + fail-fast JWT_SECRET; toa prefill/credentials kwenye apps zote 3 + scripts; rotate `pssms_app` (ona §1).
2. `typ` check + refresh sessions (rotation + revoke on password change) + `POST /auth/logout`; apps: invalidate kwa definitive 401 tu.
3. Rate limiting + lockout kwenye core-api (gateway haipo prod).

**P1 — wiki hii (integrity + availability):**
4. Guard-app outbox: duplicate clock-in block, SYNCING re-sync, state keyed kwa userId, server guard-identity validation, batch cap + DTOs.
5. Timeouts kwenye fetch wrapper za apps zote 3; auto-flush kwenye reconnect/foreground; SOS idempotency + queue.
6. Funga internal routes, CORS allowlist, Swagger gate, error scrubbing.

**P2 — kabla ya rollout pana:**
7. Tenant-scope clientEventId; RLS kwa iam/audit; reporting interceptor; pagination caps; TOTP replay; employee-number retry.
8. UX-correctness: gate entry/exit mode sync; supervisor per-item notes + stale-response guards; deny-reason na human-readable results; outbox delete/retry UI; prune.

---

*Imeandaliwa na Code review ya otomatiki (wakagenzi 4 sambamba). Kila finding ilithibitishwa kwa kusoma code halisi; namba za mstari ni za working tree ya 2026-11-25.*
