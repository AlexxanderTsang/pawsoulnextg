# Change Log

## 2026-02-25 - UAT Readiness Implementation Pass

### Scope
Prepared this version toward a UAT-ready end-to-end baseline for the Pet Health Management mobile app and backend services.

### Backend Changes

1. Added owner-facing pet CRUD API routes.
- File: `backend/src/routes/pets.ts`
- Endpoints added:
  - `GET /api/pets`
  - `POST /api/pets`
  - `GET /api/pets/:petId`
  - `PUT /api/pets/:petId`
  - `DELETE /api/pets/:petId`
- Includes auth + ownership enforcement and input validation.

2. Registered pet routes in server app startup.
- File: `backend/src/app.ts`
- Mounted new pet router under `/api` with API rate limiter.

3. Replaced placeholder hardware/voltage API behavior with database-backed implementations.
- File: `backend/src/routes/voltage.ts`
- Implemented real logic for:
  - `GET /api/voltage-readings/:petId`
  - `POST /api/hardware/status`
  - `GET /api/hardware/devices/:userId`
  - `POST /api/hardware/calibrate`

4. Extended DB schema for hardware workflows.
- File: `backend/src/services/database.ts`
- Added tables:
  - `device_status`
  - `calibration_requests`
- Added relevant indexes.

5. Extended voltage service functionality.
- File: `backend/src/services/voltage.ts`
- Added data/service methods:
  - `getVoltageReadingsByPetId`
  - `recordDeviceStatus`
  - `getDevicesByUserId`
  - `isDeviceOwnedByUser`
  - `getDeviceByIdForUser`
  - `createCalibrationRequest`
  - `updateCalibrationRequestStatus`
- Updated telemetry processing to use stored calibration metadata.

6. Added MQTT calibration command publishing.
- File: `backend/src/services/mqtt.ts`
- Added command dispatch method for device calibration.

7. Tightened secret handling in UAT/production.
- Files:
  - `backend/src/services/auth.ts`
  - `backend/src/services/admin-auth.ts`
  - `backend/src/services/encryption.ts`
- In `NODE_ENV=uat|production`:
  - Missing defaults now fail startup.
  - Secret minimum length enforced (>= 32).

8. Fixed route-level DB initialization risk.
- Files:
  - `backend/src/routes/goals.ts`
  - `backend/src/routes/weekly-reports.ts`
- Added lazy `ensureInitialized()` middleware before handlers.

9. Improved integration test setup logic.
- File: `backend/src/tests/api-endpoints.test.ts`
- Tests now create user + pet via API and reuse resulting `petId`.

### Frontend Changes

1. Replaced mock pet flow with API-backed pet state.
- File: `App.tsx`
- Added authenticated pet loading and state sync after create/update.

2. Expanded API client for pet operations.
- File: `lib/api.ts`
- Added:
  - `fetchPets(token)`
  - `createPet(token, input)`
  - `updatePet(token, petId, input)`
- Added backend<->UI pet model mapping and auth header helper.

3. Refactored screens to consume runtime pets instead of static mocks.
- Files:
  - `screens/CreateProfileScreen.tsx`
  - `screens/ManagePetsScreen.tsx`
  - `screens/PetDetailedDashboard.tsx`
  - `screens/BiomarkerScan.tsx`
  - `screens/JournalEntry.tsx`
- Added safe fallback handling for no-pet state.

4. Updated shared Pet type for API parity.
- File: `types.ts`
- Made `breed` and `image` optional.
- Added optional fields: `birthDate`, `createdAt`, `updatedAt`.

### Validation and Current Status

1. Backend build
- Command: `npm run build` (in `backend`)
- Result: PASS

2. Backend tests
- Command: `npm test` (in `backend`)
- Result summary:
  - 23 passed files, 1 failed file
  - 165 passed tests, 6 failed tests, 6 errors
- Primary blocker in this environment:
  - `listen EPERM: operation not permitted 0.0.0.0` (sandbox restriction)

3. Frontend build/install
- Root `npm run build` could not be fully validated due missing root install state and sandbox limitations during install.

4. Docker/UAT runtime
- Could not validate compose runtime in this environment because Docker is unavailable.

### Readiness Conclusion (Current Folder State)

- The codebase is materially closer to UAT-ready with core pet + hardware API flows and frontend pet lifecycle now connected end-to-end.
- Remaining readiness risk is environment validation (full frontend build + dockerized runtime) rather than identified missing core flow implementation.

### Recommended Final UAT Gate Checks (outside this sandbox)

1. Root dependency install + build:
- `npm install`
- `npm run build`

2. Backend tests in unrestricted environment:
- `cd backend && npm test`

3. UAT container validation:
- `docker compose -f docker-compose.uat.yml build`
- `docker compose -f docker-compose.uat.yml up -d`
- Run smoke tests against live UAT endpoints.

## 2026-02-25 - Local Run Unblock Fix (Docker Hub Timeout Workaround)

### Issue
- Local `docker compose` build failed due network timeout reaching Docker Hub OAuth endpoint:
  - `failed to fetch oauth token ... auth.docker.io ... i/o timeout`

### Changes
1. Added backend startup fallback for local environments when MQTT is unavailable.
- File: `backend/src/app.ts`
- Behavior:
  - In `development` / `test` (or when `ALLOW_START_WITHOUT_MQTT=true`), backend no longer exits if MQTT connection fails.

2. Added explicit MQTT bypass for quick local smoke testing.
- File: `backend/src/app.ts`
- Behavior:
  - When `SKIP_MQTT=true`, backend skips MQTT connection attempt entirely and starts immediately.

3. Removed obsolete compose schema version warning.
- File: `docker-compose.uat.yml`
- Removed legacy `version: \"3.9\"` field.

## 2026-03-04 - Remove Mock Historical Data + First-Time Guidance

### Why
- New users should start with clean state and no preloaded historical records.
- Added onboarding guidance to help first-time users understand how to use each feature.

### Key Changes

1. Replaced mock historical views with real user-scoped local data.
- Added file: `lib/userLocalData.ts`
- New data stores (scoped by user):
  - journal entries
  - reminders
  - glucose readings

2. Dashboard no longer uses hardcoded pet metrics/history.
- Updated: `screens/PetDetailedDashboard.tsx`
- Behavior:
  - shows empty-state onboarding when no scans/journal entries exist
  - renders metrics from real stored entries only

3. Weekly report no longer shows prefilled historical weeks.
- Updated: `screens/WeeklyReport.tsx`
- Behavior:
  - shows onboarding card when no weekly data exists
  - computes summary from real last-7-day entries only

4. Health trends no longer generates fake historical charts/readings.
- Updated: `screens/HealthTrends.tsx`
- Behavior:
  - no default historical values
  - shows onboarding and steps when no readings exist
  - shows trend list from real readings when available

5. Journal history no longer ships with seeded past entries.
- Updated: `screens/JournalHistory.tsx`
- Behavior:
  - starts empty for new users
  - supports real search/filter over saved entries
  - reminders are saved for the current user

6. Journal entry now persists real entries.
- Updated: `screens/JournalEntry.tsx`
- Behavior:
  - Save actions now write to user-scoped storage

7. Scan results now save real scan output and linked journal notes.
- Updated: `screens/ScanResults.tsx`
- Behavior:
  - Save writes glucose reading + journal entry for current user/pet

8. Notifications no longer contains hardcoded sample alerts.
- Updated: `screens/NotificationsScreen.tsx`
- Behavior:
  - renders alerts from actual latest readings/reminders only
  - shows onboarding guidance when empty

9. Removed remaining mock pet export.
- Updated: `types.ts`
- Removed `MOCK_PETS` constant.

10. App wiring updated for user-aware screens.
- Updated: `App.tsx`
- Added user/pet props to screens so data and onboarding are contextual.

### Validation
- Frontend build: `npm run build` -> PASS

## 2026-03-04 - Pet Edit Save Failure Fix (413 Upload Limit / HTML Error)

### Issue Observed
- Editing and saving a pet profile failed with frontend error:
  - `Unexpected token '<', "<html> ... is not valid JSON"`
- Root cause: nginx returned `413 Request Entity Too Large` HTML for `PUT /api/pets/:petId` when payload included large `profileImage` base64 content.

### Changes

1. Increased nginx request body size for app/API requests.
- Updated: `deploy/nginx/default.conf`
- Added:
  - `client_max_body_size 10m;`

2. Improved frontend API error handling for non-JSON error responses.
- Updated: `lib/api.ts`
- `requestJson()` now:
  - safely parses response text
  - handles non-JSON response bodies
  - returns explicit message for `413`:
    - `Uploaded image is too large. Please use a smaller image and try again.`

3. Added client-side image size guard for pet profile photo upload.
- Updated: `screens/CreateProfileScreen.tsx`
- Added validation:
  - only image mime types
  - max size 6MB
- Displays clear inline error message and skips oversized file submission.

### Validation
- Frontend build: `npm run build` -> PASS
- Rebuilt web stack with nginx config update.
- End-to-end API test with ~3MB profile image payload:
  - `PUT /api/pets/:petId` -> `200 OK` (previously `413`)

## 2026-03-04 - Login/Registration Reliability Fix (Auth Rate Limiting)

### Issue Observed
- Users were intermittently blocked from sign-up/login with:
  - `Too many authentication attempts. Please try again later.`
- The auth rate limiter was applied to all `/api/auth/*` routes, including `/verify`, which is called during session restore and could consume auth quota unintentionally.

### Changes

1. Applied auth limiter only to sensitive auth actions.
- Updated: `backend/src/routes/auth.ts`
- Added `rateLimiters.auth` only on:
  - `POST /api/auth/register`
  - `POST /api/auth/login`
- `POST /api/auth/verify` is no longer counted as an authentication attempt.

2. Removed blanket auth limiter from route mount.
- Updated: `backend/src/app.ts`
- Changed:
  - from `this.express.use('/api/auth', rateLimiters.auth, createAuthRoutes(...))`
  - to `this.express.use('/api/auth', createAuthRoutes(...))`

3. Corrected client IP resolution behind nginx and made auth threshold configurable.
- Updated: `backend/src/middleware/rate-limit.ts`
- Added:
  - `x-forwarded-for` parsing fallback in key generation
  - env-based config helpers:
    - `AUTH_RATE_LIMIT_WINDOW_MS` (default 15m)
    - `AUTH_RATE_LIMIT_MAX_REQUESTS` (default 20)
- Updated env files:
  - `backend/.env.uat`
  - `backend/.env.example`
  - `backend/.env.uat.example`

4. Enabled proxy trust for reverse-proxy deployments.
- Updated: `backend/src/app.ts`
- Added: `this.express.set('trust proxy', 1);`

### Validation
- Backend compile: `cd backend && npm run build` -> PASS
- UAT docker stack rebuilt and restarted -> healthy
- API checks through nginx:
  - `POST /api/auth/register` -> `201 Created`
  - `POST /api/auth/login` -> `200 OK`

## 2026-03-04 - Detector Connection Flow + Journal Photo Upload

### Issue Observed
- Detector connection UI was mock-loop based (simulated discovery/always-connected behavior) and did not reflect real connection state.
- Journal image upload/capture button was present but not wired to functional file input flow.

### Changes

1. Reworked detector discovery/connect flow to remove hardcoded mock behavior.
- Updated: `screens/ConnectDevice.tsx`
- New behavior:
  - Bluetooth scan (Web Bluetooth API) on user action
  - manual detector add fallback when Bluetooth is unavailable
  - persistent detected device list
  - explicit active-device selection and connect action

2. Added persistent detector state storage per user.
- Updated: `lib/userLocalData.ts`
- Added:
  - `LocalDetectorDevice` model
  - `getDetectorDevices`
  - `saveDetectorDevice`
  - `setActiveDetectorDevice`
  - `getActiveDetectorDevice`

3. Updated biomarker scan screen to use real active detector state.
- Updated: `screens/BiomarkerScan.tsx`
- New behavior:
  - shows `No detector connected` when none is active
  - directs user to detector connection screen first
  - only enables real scan progression when a detector is connected

4. Wired app routing with user context for detector screens.
- Updated: `App.tsx`
- Passes `userId` into `ConnectDevice` and `BiomarkerScan`.

5. Implemented functional image capture/upload in Journal Entry.
- Updated: `screens/JournalEntry.tsx`
- New behavior:
  - hidden image file input with `accept="image/*"` + `capture="environment"`
  - photo picker opens from camera icon button
  - preview thumbnails with remove option
  - limit to 3 photos (up to 6MB each)
  - saved with journal entry

6. Added journal entry image persistence and rendering.
- Updated: `lib/userLocalData.ts` (`LocalJournalEntry.images`)
- Updated: `screens/JournalHistory.tsx` to display saved image attachments.

### Validation
- Frontend build: `npm run build` -> PASS
- Runtime health:
  - `http://localhost:3001/health` -> healthy
  - `http://localhost:8080/healthz` -> ok

## 2026-03-04 - Add Pet Flow Navigation Fix

### Issue Observed
- From `Manage Pets`, tapping `Add New Pet` opened the onboarding-style `Step 2 of 3` screen.
- Back navigation from that screen incorrectly returned to account registration (`Step 1`) instead of `Manage Pets`.

### Changes

1. Added explicit create-profile flow context in app state.
- Updated: `App.tsx`
- Added `createProfileFlow` with values:
  - `onboarding`
  - `manage_pets`
- Set flow to `manage_pets` when opening create profile from add/edit pet actions.
- Set flow to `onboarding` for new-user session paths with no pets.

2. Updated create-profile screen behavior by flow.
- Updated: `screens/CreateProfileScreen.tsx`
- Added prop: `flow?: 'onboarding' | 'manage_pets'`
- In `manage_pets` flow:
  - header/title now use add-pet copy (not onboarding step text)
  - back button returns to `Manage Pets`
  - save action returns to `Manage Pets`
- Onboarding flow remains unchanged (`Step 2 of 3` and continue to device connection).

### Validation
- Frontend build: `npm run build` -> PASS
