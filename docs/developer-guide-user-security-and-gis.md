# Developer Guide: User/Security and GIS Modules

This guide explains how to use and extend the implemented User and Security
Management (`module07`) and GIS/Location Tracking (`module05`) features.

## Module locations

| Area | Location |
| --- | --- |
| User registration, login, permissions, profiles, account deletion, audit and notifications | `backend/src/modules/module07` |
| Location consent, saved locations, team tracking and emergency map data | `backend/src/modules/module05/location` |
| Security frontend screens/services | `frontend/src/module07` |
| GIS frontend screens/services | `frontend/src/module05` |
| Backend tests | `backend/tests/module07` and `backend/tests/module05` |
| Frontend tests | `frontend/tests/module07` and `frontend/tests/module05` |

The API is mounted below `/api`. Protected endpoints require:

```http
Authorization: Bearer <access-token>
```

The authentication middleware verifies the token and re-checks that the user
is still active on every protected request.

## Local development

```sh
cd backend
npm install
npm run dev
```

```sh
cd frontend
npm install
npm start
```

For web, `http://localhost:5000/api` is the default API URL. For a physical
phone, set `EXPO_PUBLIC_API_URL` in `frontend/.env` to the development
computer's LAN address, for example:

```env
EXPO_PUBLIC_API_URL=http://192.168.1.20:5000/api
```

Do not use `localhost` from a phone. It refers to the phone itself.

After changing native dependencies or `app.json`, rebuild the development app:

```sh
cd frontend
npx expo run:android
# or
npx expo run:ios
```

## Authentication and registration

### Register a civilian

```http
POST /api/auth/register
Content-Type: application/json
```

```json
{
  "firstName": "Asha",
  "middleName": null,
  "lastName": "Perera",
  "username": "asha.perera",
  "password": "a-strong-password"
}
```

The backend validates required fields, creates a `Civilian` account, hashes the
password, and prevents duplicate usernames. The frontend registration screen
shows success/error feedback and returns the user to login after success.

### Login

```http
POST /api/auth/login
Content-Type: application/json
```

```json
{
  "username": "asha.perera",
  "password": "a-strong-password"
}
```

Store the returned session with the existing frontend `saveSession` helper.
The API client automatically adds the bearer token to subsequent requests.

### Password reset

```http
POST /api/auth/password-reset
Authorization: Bearer <access-token>
```

Emergency-team and other non-civilian users who have `mustResetPassword` set
are sent through the password-reset screen before the dashboard.

## Profiles and civilian account deletion

```http
GET   /api/profile/me
PATCH /api/profile/me
POST  /api/account/deletion-request
POST  /api/account/deletion-confirm
```

Profile updates accept `firstName`, `middleName`, and `lastName`. Account
deletion is a two-step civilian-only flow. Confirmation deactivates and
anonymizes the account while retained historical records remain available for
audit/retention requirements.

## Role-based permissions

Use the backend authorization middleware on new routes:

```ts
router.get(
  '/resource',
  authenticate,
  authorizePermission(PERMISSIONS.AUTHORITY_TEAMS_READ),
  controller,
);
```

Available permission constants are in
`backend/src/modules/module07/auth/permissions.ts`. The permission assignments
are stored in the `permissions` and `role_permissions` database tables; do not
hard-code role checks in every controller when a permission is appropriate.

Important role boundaries currently implemented:

- Civilians can use their own profile, account, location, notifications, and
  emergency map features.
- Government officers can view team information belonging to their own
  authority.
- Emergency teams can submit their own enabled GPS location updates and view
  their own assignments.
- Administrators can access administrator-protected audit data.

## GIS and location APIs

### Location consent and registered location

```http
GET  /api/location/consent
POST /api/location/consent
Authorization: Bearer <access-token>
```

GPS consent example:

```json
{
  "consentGranted": true,
  "latitude": 6.9271,
  "longitude": 79.8612,
  "accuracyMeters": 12,
  "source": "GPS"
}
```

Manual location without continuous GPS tracking:

```json
{
  "consentGranted": false,
  "latitude": 7.2906,
  "longitude": 80.6337,
  "source": "Manual"
}
```

Manual locations are saved even when GPS tracking is denied. The latest
location is selected using `RecordedAt` and `LC_ID`; previous records remain
available as history.

The frontend `LocationConsentScreen` uses an interactive map picker. On web it
uses Leaflet/OpenStreetMap; on Android/iOS it uses `react-native-maps`. Tapping
or dragging the pin updates the coordinate fields.

### Response-team location updates

Emergency teams submit enabled GPS updates through:

```http
POST /api/location/team-update
Authorization: Bearer <emergency-team-token>
```

```json
{
  "consentGranted": true,
  "source": "GPS",
  "latitude": 6.9271,
  "longitude": 79.8612,
  "accuracyMeters": 10
}
```

The server verifies both the request role and the latest persisted location
consent before accepting the update.

Government officers view enabled teams in their own authority through:

```http
GET /api/location/response-teams
Authorization: Bearer <government-officer-token>
```

The response includes `lastUpdatedAt` and `isOutdated`. A location older than
five minutes is marked outdated.

### Civilian emergency map

```http
GET /api/location/emergency
GET /api/location/emergency?disasterId=9
Authorization: Bearer <civilian-token>
```

The response contains the latest emergency markers and active evacuation
routes:

```json
{
  "success": true,
  "data": {
    "markers": [
      {
        "markerId": 4,
        "disasterId": 9,
        "name": "Central Shelter",
        "type": "Shelter",
        "latitude": 6.9271,
        "longitude": 79.8612,
        "updatedAt": "2026-01-01T10:30:00.000Z"
      }
    ],
    "routes": [
      {
        "routeId": 5,
        "disasterId": 9,
        "name": "North evacuation route",
        "coordinates": [
          { "latitude": 6.92, "longitude": 79.86 },
          { "latitude": 6.93, "longitude": 79.87 }
        ],
        "updatedAt": "2026-01-01T10:35:00.000Z"
      }
    ]
  }
}
```

The endpoint reads current administrator-managed records from
`incident_nearby` and `disaster_routes`; available routes are filtered by
`is_aval = 1`.

## Notifications and Firebase

```http
GET  /api/notifications
POST /api/notifications/devices
Authorization: Bearer <access-token>
```

Register a device token with:

```json
{
  "token": "firebase-device-token",
  "platform": "Android"
}
```

Firebase configuration belongs in `frontend/src/module07/config/firebase.ts` and
the notification service is in `frontend/src/module07/services/notifications.ts`.
Web background notifications use `frontend/public/firebase-messaging-sw.js`;
the notification service registers this worker and passes it the public Firebase
configuration before requesting an FCM token.
Do not commit private service-account credentials or production secrets.

## Audit logging for new backend features

Audit records are append-only and stored in the separate `dmeas_audit`
database. There is intentionally no ordinary-user audit-write endpoint.
Backend developers should call the shared service from controllers/services:

```ts
await recordAuditEvent(
  auditEventFromRequest(request, {
    actionCode: 'feature.resource.updated',
    targetType: 'resource',
    targetId: String(resourceId),
    description: 'Resource updated.',
    metadata: { changedField: 'status' },
  }),
);
```

Use stable, dot-separated action codes and include the relevant target and
metadata. Administrators read audit records through:

```http
GET /api/audit/logs
Authorization: Bearer <administrator-token>
```

## Testing and quality checks

Run backend checks:

```sh
cd backend
npm test -- --runInBand
npm run build
npm run lint
```

Run frontend checks:

```sh
cd frontend
npx tsc --noEmit
npm test -- --runInBand
npm run lint
```

Put new backend tests in the relevant `backend/tests/module05` or
`backend/tests/module07` folder. Put screen/service tests in the corresponding
frontend module test folder. Mock database pools and native modules in unit
tests; do not require a live database for normal test runs.

## Common problems

- `EADDRINUSE ... port 5000`: another backend process is already listening;
  stop it or use a different configured port.
- Phone cannot reach the API: use the development computer's LAN IP, not
  `localhost`, and ensure both devices are on the same network.
- GPS unavailable: enable phone Location services and grant precise location
  permission; manual map pinning remains available.
- Native map changes do not appear: rebuild the Expo development app after
  native dependency or `app.json` changes.
