# M08 - Communication and Collaboration Module Implementation Plan

## 1. Purpose and Scope

This document defines the complete implementation flow for the **Communication and Collaboration Module** on the existing `tharidi` Git branch.

The module implements:

- Disaster-specific internal chat rooms
- Disaster chat message history
- Emergency announcements
- Announcement read tracking
- In-app notifications
- Notification target audience mapping
- Registered user device records
- Realtime chat and notification delivery
- Frontend chat, announcement, and notification screens

The module does not implement authentication, user management, disaster reporting, disaster status management, authority dispatch, GIS, or analytics. It only adds M08 functionality using the database tables and relationships already supplied by the project.

No Git commit will be created as part of this plan.

## 2. Database Safety Rules

The DMEAS database is shared by multiple module developers. M08 must follow these rules:

1. Do not execute `CREATE TABLE`, `ALTER TABLE`, `DROP TABLE`, or migration DDL.
2. Do not add, rename, remove, or change columns.
3. Do not add, rename, or change indexes, foreign keys, constraints, or enum values.
4. Do not perform `DELETE` operations on shared production data.
5. Use transactions for inserts that create multiple related records.
6. Use parameterized SQL; never concatenate user, route, or database values into SQL.
7. Validate every disaster, incident, user, and announcement ID before inserting a child record.
8. Respect existing timestamp, audit, and creator fields.
9. Do not update disaster status or authority allocation fields owned by other modules.
10. Use soft deactivation when an existing table supports an active flag.
11. Do not insert test records into the live shared database unless that activity is explicitly approved.
12. Jest and CI tests must mock database and external boundaries.
13. Never print, return, or commit database credentials or device tokens.

## 3. M08 Database Tables

The following tables are owned or directly consumed by M08.

### 3.1 Disaster Chat Information

Table: `disaster_chat_info`

| Column      | Type                   | Key                 | Purpose                      |
| ----------- | ---------------------- | ------------------- | ---------------------------- |
| `DCI_ID`    | bigint, auto_increment | Primary             | Chat room ID                 |
| `DI_ID`     | bigint                 | Unique, foreign key | Disaster linked to this room |
| `StartedAt` | datetime               |                     | Room start time              |
| `EndedAt`   | datetime, nullable     |                     | Room end time                |

Relationship:

- `disaster_chat_info.DI_ID -> disasters.DI_ID`

Expected behavior:

- One chat room per disaster.
- `EndedAt = NULL` means the room is open.
- `EndedAt` is set only when the disaster chat is deliberately closed.

### 3.2 Disaster Chat Messages

Table: `disaster_chat`

| Column    | Type                   | Key         | Purpose         |
| --------- | ---------------------- | ----------- | --------------- |
| `DC_ID`   | bigint, auto_increment | Primary     | Message ID      |
| `DCI_ID`  | bigint                 | Foreign key | Chat room       |
| `SentBy`  | bigint                 | Foreign key | Sender          |
| `SentAt`  | datetime               |             | Send time       |
| `Message` | text                   |             | Message content |

Relationships:

- `disaster_chat.DCI_ID -> disaster_chat_info.DCI_ID`
- `disaster_chat.SentBy -> users.U_ID`

The chat table has no file, reply, edit, deletion, or read-receipt fields.

### 3.3 Announcements

Table: `announcement`

| Column      | Type                   | Key         | Purpose                   |
| ----------- | ---------------------- | ----------- | ------------------------- |
| `AN_ID`     | bigint, auto_increment | Primary     | Announcement ID           |
| `CreatedBy` | bigint                 | Foreign key | Announcement creator      |
| `CreatedAt` | datetime               |             | Creation time             |
| `Title`     | varchar(150), nullable |             | Announcement title        |
| `Message`   | text                   |             | Announcement content      |
| `IsActive`  | tinyint                |             | Active/deactivated status |
| `ExpiresAt` | datetime, nullable     |             | Expiration time           |

Relationship:

- `announcement.CreatedBy -> users.U_ID`

M08 must deactivate announcements by setting `IsActive = 0`; it must not physically delete them.

### 3.4 Announcement Read Receipts

Table: `announcement_reads`

| Column   | Type     | Key                               | Purpose      |
| -------- | -------- | --------------------------------- | ------------ |
| `AN_ID`  | bigint   | Composite primary and foreign key | Announcement |
| `U_ID`   | bigint   | Composite primary and foreign key | Reader       |
| `ReadAt` | datetime |                                   | Read time    |

Relationships:

- `announcement_reads.AN_ID -> announcement.AN_ID`
- `announcement_reads.U_ID -> users.U_ID`

The composite primary key ensures that each user has at most one read record per announcement.

### 3.5 Notifications

Table: `notifications`

| Column      | Type                   | Key         | Purpose                 |
| ----------- | ---------------------- | ----------- | ----------------------- |
| `NF_ID`     | bigint, auto_increment | Primary     | Notification ID         |
| `CreatedBy` | bigint                 | Foreign key | Notification creator    |
| `CreatedAt` | datetime               |             | Creation time           |
| `Message`   | text                   |             | Notification content    |
| `Event`     | enum                   |             | Notification event type |
| `AN_ID`     | bigint, nullable       | Foreign key | Announcement reference  |
| `DI_ID`     | bigint, nullable       | Foreign key | Disaster reference      |
| `IN_ID`     | bigint, nullable       | Foreign key | Incident reference      |

Relationships:

- `notifications.CreatedBy -> users.U_ID`
- `notifications.AN_ID -> announcement.AN_ID`
- `notifications.DI_ID -> disasters.DI_ID`
- `notifications.IN_ID -> incidents.IN_ID`

Allowed `Event` values:

- `Disaster_Alert`
- `Incident_Alert`
- `Safe_Route_Update`
- `Route_Update`
- `Nearby_Location_Update`
- `Announcement`
- `Team_Assignment`
- `Chat_Message`

### 3.6 Notification Audience Types

Table: `notification_user_types`

| Column     | Type   | Key                     | Purpose         |
| ---------- | ------ | ----------------------- | --------------- |
| `NF_ID`    | bigint | Primary and foreign key | Notification    |
| `UserType` | enum   | Primary                 | Target audience |

Allowed `UserType` values:

- `Administrator`
- `Civilian`
- `Government_Officer`
- `Emergency_Team`
- `All`

Relationship:

- `notification_user_types.NF_ID -> notifications.NF_ID`

### 3.7 Registered Devices

Table: `user_devices`

| Column        | Type                   | Key         | Purpose                   |
| ------------- | ---------------------- | ----------- | ------------------------- |
| `UD_ID`       | bigint, auto_increment | Primary     | Device record ID          |
| `U_ID`        | bigint                 | Foreign key | User                      |
| `DeviceToken` | varchar(512)           | Unique      | Push/device token         |
| `Platform`    | enum                   |             | Device platform           |
| `IsActive`    | tinyint                |             | Active/deactivated status |
| `CreatedAt`   | datetime               |             | Registration time         |
| `LastSeenAt`  | datetime               |             | Last activity time        |

Allowed `Platform` values:

- `Android`
- `iOS`
- `Web`

Relationship:

- `user_devices.U_ID -> users.U_ID`

Device tokens must not be logged or returned in normal API list responses.

## 4. Related Tables Needed for M08 Validation

M08 must read or validate these existing tables but should not modify their module-owned fields:

- `users`
- `user_info`
- `authority_types`
- `disasters`
- `disaster_incidents`
- `incidents`
- `status_types`
- `disaster_status`
- `disaster_status_history`
- `incident_status`
- `incident_status_hostory`

The exact existing identifier names must be used. Examples include `U_ID`, `DI_ID`, `IN_ID`, `AN_ID`, `NF_ID`, `DCI_ID`, `DC_ID`, and `UD_ID`.

`incident_status_hostory` and `disaster_status_history.DI_IS` are existing spellings/names. M08 must not assume corrected names.

## 5. Existing Project Entry Points

Backend:

- Application setup: `backend/src/app.ts`
- Route registration: `backend/src/routes/index.ts`
- Server startup: `backend/src/server.ts`
- Database pool: `backend/src/config/db.ts`
- Environment keys: `backend/src/config/env.ts`
- Error handling: `backend/src/middlewares/errorHandler.ts`
- Not-found handling: `backend/src/middlewares/notFound.ts`

Frontend:

- App entry: `frontend/App.tsx`
- API client: `frontend/src/services/api.ts`
- Existing screen: `frontend/src/screens/StatusScreen.tsx`
- Shared frontend code folders: `frontend/src/components`, `frontend/src/hooks`, `frontend/src/constants`, `frontend/src/screens`, `frontend/src/services`, `frontend/src/types`, `frontend/src/utils`

Testing:

- Backend tests: `backend/tests/`
- Frontend tests: `frontend/tests/`
- Backend Jest config: `backend/jest.config.ts`
- Frontend Jest config: `frontend/jest.config.js`

## 6. Target Backend Structure

Create M08 code only under the communication module:

```text
backend/src/modules/communication/
  communication.types.ts
  chat/
    chat.repository.ts
    chat.service.ts
    chat.controller.ts
    chat.routes.ts
  announcements/
    announcement.repository.ts
    announcement.service.ts
    announcement.controller.ts
    announcement.routes.ts
  notifications/
    notification.repository.ts
    notification.service.ts
    notification.controller.ts
    notification.routes.ts
  devices/
    device.repository.ts
    device.service.ts
    device.controller.ts
    device.routes.ts
  dto/
```

Responsibility boundaries:

- Repository: execute parameterized SQL and map database rows.
- Service: validate business rules and coordinate transactions.
- Controller: handle HTTP input and output only.
- Routes: register M08 endpoints.
- DTO: define stable request and response shapes.

### 6.1 Backend File-Level Responsibilities

| File/area                                  | Responsibility                                                                       | Database access                |
| ------------------------------------------ | ------------------------------------------------------------------------------------ | ------------------------------ |
| `chat/chat.repository.ts`                  | Execute chat room and message SQL; map `disaster_chat_info` and `disaster_chat` rows | Read/write M08 chat tables     |
| `chat/chat.service.ts`                     | Validate room state, sender, message content, and chat notifications                 | Calls repository only          |
| `chat/chat.controller.ts`                  | Read HTTP parameters/body, call chat service, return JSON                            | No direct SQL                  |
| `chat/chat.routes.ts`                      | Register chat endpoints under `/api/m08`                                             | No direct SQL                  |
| `announcements/announcement.repository.ts` | Execute announcement and read-receipt SQL                                            | Read/write announcement tables |
| `announcements/announcement.service.ts`    | Validate announcement lifecycle and unread logic                                     | Calls repository only          |
| `announcements/announcement.controller.ts` | Handle announcement HTTP requests                                                    | No direct SQL                  |
| `announcements/announcement.routes.ts`     | Register announcement endpoints                                                      | No direct SQL                  |
| `notifications/notification.repository.ts` | Execute notification and audience SQL                                                | Read/write notification tables |
| `notifications/notification.service.ts`    | Apply event/audience rules and transaction coordination                              | Calls repository only          |
| `notifications/notification.controller.ts` | Handle notification HTTP requests                                                    | No direct SQL                  |
| `notifications/notification.routes.ts`     | Register notification endpoints                                                      | No direct SQL                  |
| `devices/device.repository.ts`             | Register, reactivate, and deactivate device records                                  | Read/write `user_devices`      |
| `devices/device.service.ts`                | Validate user/platform/token and device state                                        | Calls repository only          |
| `devices/device.controller.ts`             | Handle device registration/deactivation HTTP requests                                | No direct SQL                  |
| `devices/device.routes.ts`                 | Register device endpoints                                                            | No direct SQL                  |
| `communication.types.ts`                   | Shared M08 enums, DTO types, and service error types                                 | No direct SQL                  |

Each repository must separate SQL from service logic. Controllers must not execute SQL or contain database transactions.

## 7. Target Frontend Structure

The frontend work is to be kept in existing folders:

```text
frontend/src/
  services/
  hooks/
  types/
  components/
  screens/
```

Suggested M08 screens:

- `DisasterChatScreen`
- `AnnouncementListScreen`
- `AnnouncementDetailScreen`
- `NotificationListScreen`

Suggested M08 services:

- `communicationApi.ts`
- `socketClient.ts`

No navigation library or state-management library is currently installed. Implement first using React hooks and local state. Do not add new libraries unless a stage requires it and the dependency is approved.

## 8. Proposed API Contracts

The existing `/api` prefix must be retained.

```text
GET    /api/m08/disasters/:diId/chat
POST   /api/m08/disasters/:diId/chat/messages
GET    /api/m08/disasters/:diId/chat/messages
POST   /api/m08/announcements
GET    /api/m08/announcements
GET    /api/m08/announcements/unread-count
POST   /api/m08/announcements/:anId/read
POST   /api/m08/notifications
GET    /api/m08/notifications
POST   /api/m08/devices
DELETE /api/m08/devices/:udId
```

Standard response format:

- Single resource: resource JSON object
- Collections: `{ "items": [], "pagination": {} }`
- Validation and domain errors: `{ "error": "<safe message>" }`
- Route not found: `{ "error": "Route not found" }`

Pagination must be implemented consistently with `limit` and `cursor` or `page`/`pageSize` after one contract is agreed. This plan does not select a pagination style. Do not expose raw database errors.

### 8.1 DTO and Request Rules

The request DTOs must use the following rules:

| DTO                    | Required fields                 | Optional fields        | Validation                                                                                           |
| ---------------------- | ------------------------------- | ---------------------- | ---------------------------------------------------------------------------------------------------- |
| Create chat message    | `diId`, `message`               |                        | `diId` positive integer; message trimmed and non-empty; maximum length defined before implementation |
| Create announcement    | `title`, `message`              | `expiresAt`            | Title maximum 150 characters; message non-empty; expiration must be future if accepted               |
| Mark announcement read | `anId`                          |                        | `anId` positive integer; authenticated user ID comes from trusted auth context                       |
| Create notification    | `message`, `event`, `audiences` | `anId`, `diId`, `inId` | Event and audience values must exactly match database enums                                          |
| Register device        | `deviceToken`, `platform`       |                        | Token non-empty; exact platform enum; token must not be returned/logged                              |

The authenticated user ID must not be accepted as a trusted client field for chat, announcement, read, or device operations. The backend must obtain it from the authenticated identity context.

### 8.2 Exact API Response DTOs

Chat room response:

```json
{
  "dciId": 0,
  "diId": 0,
  "startedAt": "ISO-8601",
  "endedAt": null
}
```

Chat message response:

```json
{
  "dcId": 0,
  "dciId": 0,
  "sentBy": 0,
  "sentAt": "ISO-8601",
  "message": "text"
}
```

Announcement response:

```json
{
  "anId": 0,
  "createdBy": 0,
  "createdAt": "ISO-8601",
  "title": "text",
  "message": "text",
  "isActive": true,
  "expiresAt": null
}
```

Announcement-read response:

```json
{
  "anId": 0,
  "uId": 0,
  "readAt": "ISO-8601"
}
```

Announcement unread-count response:

```json
{
  "unreadCount": 0
}
```

Notification response:

```json
{
  "nfId": 0,
  "createdBy": 0,
  "createdAt": "ISO-8601",
  "message": "text",
  "event": "Chat_Message",
  "anId": null,
  "diId": null,
  "inId": null,
  "audiences": ["All"]
}
```

Device response must contain only `udId`, `uId`, `platform`, `isActive`, `createdAt`, and `lastSeenAt`. It must not contain `deviceToken`.

### 8.3 Pagination Contract

Before implementation starts, select one pagination style for all M08 collection endpoints:

- Recommended: cursor pagination using the primary key and a `limit`.
- Alternative: `page` plus `pageSize`.

Do not mix styles in one module. The recommended initial contract is:

```text
?limit=20&cursor=<primary-key>
```

Responses:

```json
{
  "items": [],
  "pagination": {
    "nextCursor": null,
    "hasMore": false
  }
}
```

## 9. Implementation Stages

Each stage must finish with code, focused tests, and a review of database impact before moving to the next stage.

---

## Stage 1: Branch and Contract Baseline

### Objective

Prepare M08 on the existing `tharidi` branch without creating another branch or commit.

### Work

1. Confirm that the active branch is `tharidi`.
2. Create or update a working implementation plan file.
3. Create M08 backend folder structure.
4. Reserve frontend folders and M08 types.
5. Define DTO and API contracts.
6. Record all database operations that will be read, insert, update, or deactivate.
7. Mount the proposed `/api/m08` endpoints. Until later stages implement behavior, each registered endpoint must return an explicit HTTP 501 response; unknown paths must continue to use the standard 404 response.
8. Define backend and frontend DTOs plus the database-aligned event, audience, and device-platform types.

### Database Work

- No database write.
- No database schema change.
- Read-only database inspection may be used only when approved.

### Tests

- Backend starts successfully.
- Backend health endpoint still passes.
- Frontend builds or type-checks.
- Every proposed M08 route returns the documented 501 placeholder response, and an unknown M08 path returns the standard 404 response.
- Backend and frontend enum/type declarations match the documented M08 API and database contract.
- No contract file contains credentials or live tokens.

### Stage Exit Criteria

- M08 folders exist.
- API contracts are documented.
- Existing database names are mapped exactly.
- No schema or live data changes are made.

---

## Stage 2: Database Repository Foundation

### Objective

Create the safe database access layer for M08.

### Work

1. Add repository functions using parameterized `mysql2/promise` queries.
2. Add transaction support for related inserts.
3. Add DTO mappers that do not expose internal SQL or secret fields.
4. Add safe database error mapping.
5. Centralize allowed event and audience enum values in code constants.

### Database Work

- No writes in this stage.
- Repository read queries may join M08 and related reference tables.

### Tests

- Parameter values are passed separately from SQL text.
- Connection failure is mapped safely.
- Transaction helper commits a successful operation.
- Transaction helper rolls back on failure.
- M08 enum constants match the database enum values exactly.

### Stage Exit Criteria

- Repository conventions are established.
- SQL injection and raw-error exposure risks are covered.
- Read-only and transactional paths are testable.

---

## Stage 3: Entity and Reference Validation

### Objective

Prevent orphan records by validating every referenced ID.

### Work

For chat, announcement, notification, and device operations, validate:

- `U_ID` exists in `users`.
- `DI_ID` exists in `disasters` where disaster context is required.
- `IN_ID` exists in `incidents` where incident context is required.
- `AN_ID` exists in `announcement` where announcement context is required.
- `NF_ID` exists in `notifications` where audience context is required.
- `DCI_ID` exists in `disaster_chat_info` before inserting a message.

Use the exact foreign-key relationships.

### Database Work

- Read-only lookup operations.
- No child record is inserted until all required parent records exist.

### Tests

- Valid parent IDs pass.
- Missing user ID is rejected.
- Missing disaster ID is rejected.
- Missing incident ID is rejected.
- Missing announcement ID is rejected.
- Missing chat room ID is rejected.
- Invalid or negative IDs are rejected.

### Stage Exit Criteria

- All M08 inserts have reference-validation coverage.
- No orphan insert path exists.

---

## Stage 4: Disaster Chat Room Lifecycle

### Objective

Implement one chat room per disaster using `disaster_chat_info`.

### Work

1. Implement room lookup by `DI_ID`.
2. Verify that the disaster exists.
3. Return an existing room if one already exists.
4. Create a room if it does not exist.
5. Set `StartedAt` at creation time.
6. Leave `EndedAt` null for an open room.
7. Set `EndedAt` only through an explicit close-room operation.

### Database Work

Allowed writes:

- Insert into `disaster_chat_info`.
- Update `disaster_chat_info.EndedAt` for closure.

Insert must use an existing `DI_ID`.

### Tests

- First lookup creates a room.
- Existing lookup does not create a duplicate room.
- Duplicate room creation is prevented.
- Closed room rejects new messages.
- Missing disaster rejects room creation.
- Room closure leaves room history readable.

### Stage Exit Criteria

- Exactly one chat room is available for an existing disaster.
- Room open/closed behavior is deterministic.

---

## Stage 5: Chat Message Send and History

### Objective

Implement message sending and ordered chat history.

### Work

1. Validate the room and sender.
2. Trim and validate message content.
3. Reject empty messages.
4. Define a maximum message length and document it in DTO validation.
5. Insert `DCI_ID`, `SentBy`, and `Message`.
6. Let `SentAt` use the database default.
7. Fetch history ordered by `SentAt` and `DC_ID`.
8. Implement pagination.

### Database Work

Allowed insert:

- `disaster_chat`

No chat attachment insert is possible because no chat attachment column or table is defined for this chat flow.

### Tests

- Valid message insert succeeds.
- Empty message fails.
- Oversized message fails.
- Missing sender fails.
- Missing/closed room fails.
- History uses oldest-to-newest ordering.
- Pagination does not duplicate or omit messages.

### Stage Exit Criteria

- Chat message send and history work with existing M08 tables.
- No unsupported attachment or edit behavior is implemented.

---

## Stage 6: Chat Realtime Delivery

### Objective

Deliver accepted chat messages in realtime and retain an HTTP fallback.

### Work

1. Add `socket.io` to the backend.
2. Add `socket.io-client` to the frontend.
3. Join room name `disaster:<DI_ID>`.
4. Emit `chat:new-message` only after the database insert succeeds.
5. Add polling fallback with a defined interval, starting at 15–30 seconds.
6. Prevent duplicate UI messages when polling and Socket.io both receive the same message.

### Database Work

- Socket delivery must follow a successful database insert.
- No Socket event should be emitted before transaction success.

### Realtime Events

```text
chat:join
chat:leave
chat:message
chat:new-message
```

### Tests

- Database success emits exactly one event.
- Database failure emits no event.
- Only the intended disaster room receives the message.
- Reconnect rejoins the room.
- Duplicate event delivery does not duplicate UI state.
- HTTP polling remains available.
- Production socket access is denied without an accepted identity.

### Stage Exit Criteria

- Realtime chat works.
- Polling fallback works.
- Database, Socket.io, and UI states remain consistent.

---

## Stage 7: Emergency Announcements

### Objective

Implement active announcement creation, listing, and deactivation.

### Work

1. Validate `CreatedBy`.
2. Validate optional title and required message.
3. Set `IsActive = 1`.
4. Accept a future `ExpiresAt`; reject past expiration if that is a domain rule.
5. Create announcement.
6. List only active, unexpired announcements unless historical access is explicitly requested.
7. Deactivate announcements with `IsActive = 0`.

### Database Work

Allowed writes:

- Insert into `announcement`.
- Update `announcement.IsActive`.
- Update `announcement.ExpiresAt` only if a future value is required.

Do not physically delete announcement rows.

### Tests

- Valid announcement is created.
- Missing creator is rejected.
- Empty message is rejected.
- Inactive announcements are excluded.
- Expired announcements are excluded from active results.
- Deactivation succeeds.
- Deactivated announcement is not reactivated implicitly.

### Stage Exit Criteria

- Announcement create/list/deactivate flows work without changing shared schema.

### Stage 7 Execution Record

- Status: implementation and automated verification complete; live database verification is partial because the authorized test-data policy permits inserts only.
- API: implemented global announcement creation and active/unexpired cursor-paginated listing, plus soft deactivation through `PATCH /api/m08/announcements/:anId/deactivate`. The existing `announcement` table has no audience column, so announcements are global.
- Identity limitation: write routes use the development-only `X-Dev-User-Id` shim and verify that the user exists. This is not authentication or role-based authorization; requests are rejected outside development. Replace the shim with the project's trusted identity and authorization before production use.
- Automated coverage: `backend/tests/communication.announcements.test.ts` and `backend/tests/communication.announcement.routes.test.ts` cover validation boundaries, schema-column-safe insert/update statements, active listing, pagination, missing references, idempotent deactivation, route identity checks, and non-development write rejection.
- Validation: `npm --prefix backend test -- --runInBand` passed (107 tests across 10 suites); `npm --prefix backend run build` passed; `npm --prefix backend run lint` passed; `npm --prefix frontend test` passed (8 tests across 2 suites); `cd frontend; npx tsc --noEmit` passed; `npm --prefix frontend run lint` passed; `npm --prefix backend run test:db-live` passed with a read-only connectivity check.
- Live integration: create and list passed against the configured database. The test inserted announcement `AN_ID=1` with title `M08-STAGE7-INTEGRATION-TEST-20261229T143047817`; the row remains for inspection. No existing row was updated or deleted. Live deactivation was intentionally not invoked because it would update the inserted row, beyond the authorized insert-only test-data scope; its behavior is covered by mocked repository and HTTP tests.
- Database impact: no schema, table, column, or type changes. One marked announcement row was inserted; no row was updated or deleted.
- Git impact: stayed on `tharidi`; no commit or push.
- Gate: do not begin Stage 8's live database verification until a disposable database or explicit approval to update the marked test row is available.

---

## Stage 8: Announcement Read Receipts

### Objective

Implement persistent announcement read/unread behavior.

### Work

1. Validate `AN_ID` and `U_ID`.
2. Insert first read into `announcement_reads`.
3. Use `ReadAt` from the database default.
4. Ignore or return existing receipt for duplicate reads.
5. Exclude inactive and expired announcements from unread results.
6. Calculate unread count as active announcements minus read receipts.

### Database Work

Allowed insert:

- `announcement_reads`

No update or delete is required for duplicate reads.

### Tests

- First read creates one receipt.
- Second read creates no duplicate.
- Invalid announcement or user rejects the operation.
- Active unread count is correct.
- Expired or inactive announcements are excluded.
- Composite key prevents duplicate receipt records.

### Stage Exit Criteria

- Announcement read state is persistent and deterministic.

### Stage 8 Execution Record

- Status: implementation and verification complete for the current development-mode integration contract.
- API: `POST /api/m08/announcements/:anId/read` records the development identity's receipt and returns the persisted `{ anId, uId, readAt }` response. Repeated requests return the existing receipt. `GET /api/m08/announcements/unread-count` returns `{ unreadCount }` for the development identity; the count includes only active, unexpired global announcements without a receipt for that user.
- Persistence: inserts only `AN_ID` and `U_ID` into the existing `announcement_reads` table; the database generates `ReadAt`. No schema/table/type change and no update/delete is used. SQL rechecks announcement eligibility at insert time. A duplicate composite-key race is treated as an idempotent success.
- Identity limitation: endpoints use the development-only `X-Dev-User-Id` shim and reject writes outside development. This is not production authentication or role authorization.
- Automated coverage: `backend/tests/communication.announcement-reads.test.ts` and `backend/tests/communication.announcement.routes.test.ts` cover first/repeated reads, separate users, duplicate-key race, missing references, inactive/expired announcements, guarded insertion, unread-count filters, authenticated development identity, body user-ID ignoring, and production-mode rejection.
- Validation: full backend regression passed (122 tests across 11 suites); backend build/lint passed; full frontend regression passed (8 tests across 2 suites); frontend type-check/lint passed; read-only database connectivity check and `git diff --check` passed.
- Live integration: on the default port `5000`, the first POST read inserted and returned the receipt; a repeated POST returned the same `ReadAt`; the request body `uId` was ignored in favor of the development identity; unread count changed from 1 to 0. A follow-up read-only query confirmed exactly one receipt for the marked Stage 7 announcement (`AN_ID=1`) and test user (`U_ID=1`). The server was stopped after testing and port 5000 is free.
- Database impact: no schema/table/type changes. Exactly one new row was inserted into `announcement_reads` for (`AN_ID=1`, `U_ID=1`); no existing data was updated or deleted.
- Git impact: no commit or push.

---

## Stage 9: Notification Creation

### Objective

Create notifications consistently for M08 events.

### Work

1. Validate `CreatedBy`.
2. Validate the exact `Event` enum.
3. Validate the optional `AN_ID`, `DI_ID`, and `IN_ID` references.
4. Insert notification.
5. Create audience mappings in the same transaction.
6. `Chat_Message` can persist only the explicitly selected role audiences until the team approves a mapping to individual chat rooms/messages; do not present it as room-specific delivery.
7. Use `Announcement` for announcement notifications.

### Database Work

Allowed writes:

- Insert into `notifications`.
- Insert into `notification_user_types`.

### Tests

- All allowed event values create valid records.
- Unknown event value is rejected.
- Missing creator is rejected.
- Invalid related ID is rejected.
- Notification and audience insert commit together.
- Audience insert failure rolls back notification insert.

### Stage Exit Criteria

- Notification and audience data are atomically consistent.

### Stage 9 Execution Record

- Status: implementation and development-mode verification complete.
- API: `POST /api/m08/notifications` validates the development actor, exact event/audience enums, message text, and optional announcement/disaster/incident references. It returns the persisted notification DTO including its selected audience list.
- Persistence: inserts the notification and each selected `notification_user_types` row inside one transaction. `CreatedAt` and `NF_ID` use database defaults/auto-increment. If an audience insert fails, the transaction rolls back the notification row.
- `Chat_Message` audience policy: the caller must explicitly supply role audiences. Current schema does not link a notification to a specific chat room or message, and Stage 9 does not deliver notifications. The live test selected only `Administrator`; Stage 10 owns audience filtering, and room/message-specific delivery remains unimplemented.
- Identity limitation: write route uses the development-only `X-Dev-User-Id` shim and rejects writes outside development; this is not production authentication or role authorization.
- Automated validation: backend regression passed (154 tests across 13 suites); backend build/lint passed; frontend regression passed (8 tests across 2 suites); frontend type-check/lint passed; read-only DB connectivity and `git diff --check` passed.
- Live integration: on default port `5000`, a `Chat_Message` notification with `DI_ID=5` and selected audience `Administrator` was created. API response resolved `CreatedBy` from user `1` despite body `createdBy=999`; a read-only DB query confirmed `NF_ID=4` has exactly one mapping, `Administrator`. The backend was stopped and port 5000 is free.
- Database impact: no schema/table/type changes. One notification row (`NF_ID=4`) and one audience mapping (`Administrator`) were inserted for test; no existing rows were updated or deleted.
- Git impact: no commit or push.

---

## Stage 10: Notification Audience Filtering

### Objective

Deliver notifications only to their configured audiences.

### Work

1. Read `notification_user_types.UserType`.
2. Match `All` to every notification recipient.
3. Match role-specific values to the corresponding `user_info.UserType`.
4. Avoid duplicate audience records.
5. Return a stable notification list for each authenticated user.

### Database Work

Reads:

- `notifications`
- `notification_user_types`
- `user_info`

Allowed insert:

- `notification_user_types`

### Tests

- `All` is visible to supported audiences.
- Civilian sees Civilian and All.
- Government officer sees Government_Officer and All.
- Emergency team sees Emergency_Team and All.
- Administrator sees Administrator and All.
- Duplicate audience mapping is prevented.
- Unknown audience value is rejected.

### Stage Exit Criteria

- Audience filtering uses exact enum values.
- Notification target behavior is testable.

### Stage 10 Execution Record

- Status: implementation and development-mode verification complete.
- API: `GET /api/m08/notifications?limit=20&cursor=<NF_ID>` now requires the current development identity and returns one notification per `NF_ID` with only `All` and exact-role audience matches.
- Role policy: `Administrator` sees only `Administrator` and `All` targets; it is not implicitly elevated to other roles. A user without a `user_info` row sees only `All`-targeted notifications. `notification_user_types.UserType` is validated against the existing enum before it is returned.
- Query behavior: joins audience mappings, groups duplicate matching rows using `GROUP_CONCAT(DISTINCT ...)`, and orders by `CreatedAt`, then `NF_ID`. Cursor pagination uses the existing primary-key cursor contract. Notification reads do not write read-state rows.
- Comments: added short English comments for the no-profile fallback, exact-role administrator policy, and page over-fetch behavior.
- Automated validation: backend regression passed (172 tests across 16 suites); backend build/lint passed; frontend regression passed (8 tests across 2 suites); frontend type-check/lint and `git diff --check` passed.
- Live integration: on default port `5000`, user `U_ID=1` with role `Civilian` received the new `Civilian` notification (`NF_ID=5`) and the `All` notification (`NF_ID=6`), while the existing `Administrator`-only notification (`NF_ID=4`) was excluded. The backend was stopped and port 5000 is free.
- Database impact: no schema/table/type changes. Two marked notification rows and their audience mappings were inserted for the live test; no existing rows were updated or deleted.
- Identity limitation: access still uses the development-only `X-Dev-User-Id` shim; replace it with trusted authentication before production use.
- Git impact: no commit or push.

---

## Stage 11: Device Registration

### Objective

Register push/device information safely.

### Work

1. Validate `U_ID`.
2. Validate `Platform`:
   - `Android`
   - `iOS`
   - `Web`
3. Insert or update `DeviceToken`.
4. Set `IsActive = 1`.
5. Update `LastSeenAt`.
6. Deactivate a device instead of deleting it.

### Database Work

Allowed writes:

- Insert into `user_devices`.
- Update `IsActive`.
- Update `LastSeenAt`.

`DeviceToken` has a unique constraint.

### Tests

- Android, iOS, and Web registration works.
- Unknown platform fails.
- Duplicate token does not create a duplicate row.
- Same token for another user follows an explicit approval/rejection policy.
- Deactivation keeps the row.
- Reactivation works.
- API responses and logs do not expose device tokens.

### Stage Exit Criteria

- Device registration and deactivation are safe and unique.

### Stage 11 Execution Record

- Status: backend implementation and development-mode verification complete.
- API: `POST /api/m08/devices` validates the platform and token, checks the development identity's user row, inserts new registrations, reactivates same-user registrations, and returns a token-free device DTO. `DELETE /api/m08/devices/:udId` scopes its soft update by device and user IDs and returns 204.
- Ownership and uniqueness: tokens already owned by another user return a generic 409. Same-user duplicate registrations and concurrent unique-key collisions safely reactivate the existing row. Tokens are omitted from responses and are not included in validation, conflict, or persistence errors.
- Comments: added short English comments around token redaction, ownership-safe updates, and registration/deactivation route behavior.
- Automated validation: `npm test` passed (188 tests across 17 suites); `npm run build` and `npm run lint` passed. Frontend `npm test -- --runInBand`, `npm run lint`, and `npx tsc --noEmit` passed. `git diff --check` passed.
- Live integration: read-only MySQL connectivity passed. On default port `5000`, a marked synthetic Web device registration for existing `U_ID=1` succeeded and returned persisted `UD_ID=1` without a token field. No existing row was updated or deleted.
- Database impact: no schema/table/type changes. One synthetic device row was inserted for integration verification; no other writes were made.
- Identity limitation: access still uses the development-only `X-Dev-User-Id` shim; this does not provide production authentication.
- Git impact: no commit or push.

---

## Stage 12: Notification Read/Delivery Gap Handling

### Objective

Implement M08 without unsafe schema assumptions.

### Current Limitation

The existing `notifications` table does not provide:

- A per-user notification-read field
- A notification-read table
- Notification delivery status
- Push/SMS/email provider response
- Retry count or delivery timestamp

### Work

1. Do not delete or repurpose notification records.
2. Do not encode read state in `AN_ID`, `DI_ID`, or `IN_ID`.
3. Do not create assumptions about a user notification-read table.
4. Document this gap for team/schema review.
5. Return and test notification content and audience only until a separate schema contract is approved.

### Database Work

- No notification read-state schema change.
- No production notification records updated as read state.

### Tests

- Notification records remain unchanged.
- Audience filtering remains correct.
- Notification list can be paginated.
- Gap behavior is explicitly documented.

### Stage Exit Criteria

- M08 does not implement a fake or unsafe notification read contract.

### Stage 12 Execution Record

- Status: schema gap verified; no read-state or delivery behavior was fabricated.
- Live schema inspection: `notifications` contains only `NF_ID`, `CreatedBy`, `CreatedAt`, `Message`, `Event`, `AN_ID`, `DI_ID`, and `IN_ID`. `notification_user_types` contains only `NF_ID` and `UserType`.
- API contract: notification listing remains audience-filtered and cursor-paginated, with content and audiences only. It performs SELECT-only reads; it does not mark records read, mutate notification rows, or claim delivery.
- Frontend: there is no notification UI to update. The API guidelines and shared response-type comment explicitly state read/delivery status is not tracked; no read/unread indicator was added.
- Comments: added short English documentation at the API boundary and frontend notification response type to prevent future assumptions.
- Automated validation: `npm test` passed (189 tests across 18 suites); focused notification-gap and audience tests passed (20 tests across 4 suites); backend build/lint and frontend tests (8 tests across 2 suites), lint, and type-check passed. The gap test verifies pagination, exact content-only response fields, SELECT-only queries, and absence of nonexistent read/delivery schema references.
- Database impact: no schema/table/type changes and no data writes for this stage.
- Git impact: no commit or push.

---

## Stage 13: Realtime Notification and Announcement Delivery

### Objective

Deliver accepted notifications and announcements to relevant realtime users.

### Work

1. Add Socket rooms:
   - `user:<U_ID>`
   - `authority:<AT_ID>` if authority room contract is approved
   - `disaster:<DI_ID>` for disaster chat context
2. Emit `notification:new` after notification creation.
3. Emit `announcement:new` after announcement creation.
4. Apply audience filtering before emission.
5. Retain API polling fallback.

### Database Work

- Socket emission follows transaction success.
- No Socket event should use uncommitted notification or audience records.

### Tests

- Notification event is emitted once.
- Only matching audience receives event.
- `All` reaches supported recipients.
- Announcement event is emitted once.
- Failed insert emits no event.
- Reconnect restores room membership.

### Stage Exit Criteria

- Realtime notification and announcement behavior is consistent with database records.

### Stage 13 Execution Record

- Status: backend realtime announcement/notification delivery implemented and development-mode verified.
- Socket identity: each authenticated socket automatically joins only `user:<U_ID>` derived from the backend identity. Arbitrary client-selected user rooms are not accepted. Disaster chat room joins remain validated by disaster ID.
- Notification delivery: `notification:new` is emitted only after committed notification/audience data is available. Recipient IDs are resolved through exact `user_info.UserType` matches plus `All`; no role is implicitly elevated.
- Announcement delivery: `announcement:new` is emitted once for committed global announcements. The current announcement schema has no audience field.
- Fallback and chat: HTTP notification/announcement APIs remain available for polling. Chat message delivery remains unchanged and no chat-message notification is emitted without the missing message association.
- Comments: added short English comments around server-derived user rooms, committed notification delivery, audience lookup, global announcement behavior, and reconnect room membership.
- Automated validation: backend passed (197 tests across 18 suites); focused realtime/audience tests passed (39 tests across 4 suites); backend build/lint passed. Frontend passed (8 tests across 2 suites), lint, and type-check.
- Live database health: `npm run test:db-live` was attempted but MySQL returned `ETIMEDOUT`. No live data insert or live Socket smoke was performed. Unit tests cover transaction success/failure, recipient filtering, reconnect, and event emission.
- Database impact: no schema/table/type changes and no live row updates/deletes.
- Git impact: no commit or push.

---

## Stage 14: Frontend Integration

### Objective

Complete the M08 React Native and Expo frontend.

### Work

Create:

- Chat room screen
- Chat message list
- Chat composer
- Announcement list and detail screens
- Announcement read action
- Notification list
- Device registration hook
- Loading, empty, error, and offline states

Create frontend types for:

- Chat room
- Chat message
- Announcement
- Announcement read
- Notification
- Audience
- Device

Extend `frontend/src/services/api.ts` or add a dedicated communication API service.

Add a dedicated Socket.io client service.

Do not expose:

- Device tokens
- Internal IDs that are not required by the UI
- Raw database error details

### Tests

- Chat history renders.
- Empty message is blocked.
- Socket message appends once.
- HTTP fallback restores history.
- Announcement list renders.
- Read action updates UI.
- Notification list renders.
- Unauthorized access shows a safe error.
- API failure shows a retry/error state.
- Mock API and Socket tests require no live backend.

### Stage Exit Criteria

- M08 frontend uses only the documented API and Socket contracts.

### Stage 14 Execution Record

- Status: frontend integration implemented and verified.
- UI: added a tabbed communication screen for chat, announcements, notification list, and device registration. Existing status navigation remains available. Chat supports disaster-ID lookup, message composition, loading/empty/error states, and message deduplication.
- API integration: added a dedicated typed communication API service for chat, announcements, read actions, notifications, and device registration. It uses the existing Axios client and development identity header until shared authentication is integrated.
- Realtime integration: chat uses the existing disaster Socket service with reconnect join and HTTP history fallback. Announcements and notifications use a dedicated Socket/polling fallback service and deduplicate repeated events.
- Notification gap: the UI explicitly shows notification read/delivery as "not tracked"; it does not fabricate persisted read state.
- Device security: device tokens are collected through a secure text field and sent only in the registration request. Tokens are not included in hooks, DTO responses, logs, or UI success state.
- Comments: added short English comments around development identity, secure token handling, realtime deduplication, polling fallback, and notification read-state gaps.
- Automated validation: frontend 15 tests across 4 suites passed, including communication API and screen states; frontend lint and TypeScript type-check passed. Backend 197 tests / 18 suites and backend build/lint passed.
- Database impact: no schema/table/type changes and no live data writes from frontend integration.
- Git impact: no commit or push.

---

## Stage 15: Authorization Integration and Final Verification

### Objective

Apply the shared authentication/RBAC contract and complete M08 verification.

### Work

1. Replace development mock identity with the shared authenticated-user contract.
2. Read identity from the trusted backend auth context, not a client-supplied user ID.
3. Protect chat sending, announcement creation, device registration, and notification access.
4. Apply role checks through the shared module contract.
5. Run read-only database verification.
6. Run lint, build, type-check, and tests.
7. Review changed files for credentials and live database writes.

### Tests

- Unauthenticated chat send is denied.
- Unauthenticated announcement create is denied.
- User cannot impersonate another sender.
- Audience filtering is role-aware.
- Device cannot be registered for another user.
- Production socket connection requires authentication.
- Backend build passes.
- Backend tests pass.
- Frontend type-check passes.
- Frontend tests pass.
- Backend/frontend lint passes.
- Live DB check remains read-only.
- No shared table schema was changed.
- No live M08 record was deleted or unnecessarily updated.

### Commands

Backend:

```sh
cd backend
npm run lint
npm run build
npm test
```

Frontend:

```sh
cd frontend
npm run lint
npx tsc --noEmit
npm test
```

Optional live database connectivity:

```sh
cd backend
npm run test:db-live
```

This live check executes only `SELECT 1 AS ok`.

### Stage Exit Criteria

- M08 is merge-ready.
- No live database schema/data impact outside approved M08 operations.
- Tests pass without live DB credentials in CI.

## 9A. Step-by-Step Stage Execution

This section turns the 15 stage summaries above into the actual implementation sequence. Finish each numbered step and its tests before moving to the next stage. These are implementation instructions; they do not authorize writes to the shared live database.

### Stage 1 - Branch and Contract Baseline: Do This in Order

1. Run `git status --short --branch`; confirm the branch is `tharidi` and note any pre-existing modifications. Do not switch branches, create a branch, or commit.
2. Read `backend/src/routes/index.ts`, `backend/src/app.ts`, and `frontend/src/services/api.ts` to confirm current route and client conventions.
3. Use the existing M08 table/column inventory in this document as the contract source. If actual DB metadata disagrees, stop and get confirmation; do not modify the schema.
4. Create the M08 module in the existing `backend/src/modules/` folder. Keep its initial files together; add subfolders only if later implementation complexity requires them.
5. Add route registration placeholders under the existing API router and confirm their paths do not collide with existing routes.
6. Define request and response DTO files for room, message, announcement, read receipt, notification, audience, and device.
7. Define event/audience/platform constants and make their values exactly match the existing table enums.
8. Record for each planned endpoint whether it is read-only, inserts, or updates a row. Do not include destructive operations.
9. Keep changes on `tharidi`; do not commit.

**Stage 1 tests and gate**

- Run existing backend tests: `cd backend; npm test`.
- Run existing frontend type-check: `cd frontend; npx tsc --noEmit`.
- Check route mount with the focused route test: `cd backend; npx jest tests/communication.routes.test.ts --runInBand`.
- Confirm branch remains `tharidi`, no DB query beyond approved read-only inspection was run, and the working diff contains no credentials.
- Pass only when contracts are reviewed and the existing health/status behavior remains unchanged.

### Stage 2 - Database Repository Foundation: Do This in Order

1. Implement only repository-level database access; controllers and services must not call `pool.query` directly.
2. Reuse the existing `mysql2/promise` pool through database helpers exported from `backend/src/config/db.ts`; do not create a second pool or expose the raw pool to feature code.
3. Implement a transaction helper that acquires a connection, begins a transaction, commits on success, rolls back on failure, and releases the connection in `finally`.
4. Define typed row models using only the actual database columns; do not invent columns such as `ReadAt` in `notifications` or attachment fields in `disaster_chat`.
5. Define repository result mapping to public DTOs. Device token must be omitted from public response DTOs.
6. Define safe repository errors without including SQL values, passwords, tokens, or raw database messages in API responses.
7. Add query parameter binding tests and transaction lifecycle tests before adding feature SQL.
8. Do not insert or update any database row in this stage.

**Stage 2 tests and gate**

- Add `backend/tests/communication.database.test.ts` under the existing `backend/tests/` folder; do not add a test subfolder for this stage.
- Test that query values are passed as bind parameters, not interpolated into SQL strings.
- Test transaction sequence: acquire -> begin -> callback -> commit -> release.
- Test rollback after operation and commit failures, rollback failure aggregation, connection acquisition failure, and connection release.
- Test row-to-DTO mapping, unsafe bigint rejection, safe database error mapping, and that device tokens never appear in public DTOs.
- Run `cd backend; npx jest tests/communication.database.test.ts --runInBand`.
- Run `cd backend; npm run build`.
- Pass only when no feature write query exists, no database connection/write was needed by tests, and build/tests pass.

**Execution record**

- Status: complete on 2026-12-28.
- Stage 1 prerequisite: complete; API contract routes, shared DTO types, backend build, frontend checks, and route smoke tests passed.
- Stage 2 implementation: shared parameterized-query and transaction helpers in `backend/src/config/db.ts`; M08 row types, DTO mappers, safe repository error, and shared-pool wrappers in `backend/src/modules/communication/communication.repository.ts`.
- Stage 2 tests: `backend/tests/communication.database.test.ts`, 12 tests passed.
- Validation: backend tests, build, and lint passed; frontend tests, type-check, and lint passed.
- Database impact: no database connection or live data write; no schema change; no feature SQL/write query added.
- Git impact: no branch change and no commit.

### Stage 3 - Entity and Reference Validation: Do This in Order

1. Add repository lookup methods for `users.U_ID`, `disasters.DI_ID`, and `incidents.IN_ID`.
2. Add lookup methods for `announcement.AN_ID`, `notifications.NF_ID`, and `disaster_chat_info.DCI_ID` only where the corresponding operation needs them.
3. Validate numeric path IDs as positive safe integers before issuing SQL.
4. Resolve the acting user from trusted backend identity context. Do not trust a submitted `SentBy`, `CreatedBy`, `U_ID`, or `UpdatedBy`.
5. Validate every foreign-key parent before creating a child row. Map missing parent rows to a stable 404 or 400 domain error.
6. Keep these functions read-only; return no sensitive user fields.
7. Add one negative test per missing parent, plus valid-reference tests.

**Stage 3 tests and gate**

- Create `backend/tests/communication.references.test.ts` under the existing `backend/tests/` folder.
- Mock each parent lookup as found/not found; verify no create repository method is called when a parent is absent.
- Test `0`, negative, decimal, non-numeric, and unsafe-large IDs.
- Run `cd backend; npx jest tests/communication.references.test.ts --runInBand`.
- Pass only when the six documented reference lookup paths and shared validation helper pass. Future M08 writes must call this helper before insert; no M08 write endpoint exists yet.

**Execution record**

- Status: complete on 2026-12-28.
- Implementation: `backend/src/modules/communication/communication.validation.ts` validates positive safe-integer IDs and rejects missing references with safe 400/404 errors.
- Repository lookups: `userExists`, `disasterExists`, `incidentExists`, `announcementExists`, `notificationExists`, and `chatRoomExists` select only their primary-key column using a bound ID parameter.
- Tests: `backend/tests/communication.references.test.ts`, 22 focused tests passed.
- Full regression: backend 46 tests passed; backend build, lint, and TypeScript check passed; frontend 1 test passed, type-check and lint passed.
- Database impact: all lookups mocked in tests; no live DB connection, inserted test data, or schema change.
- Git impact: stayed on `tharidi`; no commit or push.

### Stage 4 - Disaster Chat Room Lifecycle: Do This in Order

1. Implement `findChatRoomByDisasterId` using `disaster_chat_info.DI_ID`; select `DCI_ID`, `DI_ID`, `StartedAt`, and `EndedAt`.
2. Reuse Stage 3's `disasterExists` lookup, which selects only `disasters.DI_ID`, for parent validation.
3. Implement `getOrCreateChatRoomForFirstMessage` using `DI_ID`; let the database generate `DCI_ID`, set `StartedAt = CURRENT_TIMESTAMP`, and set `EndedAt = NULL`.
4. Validate the disaster, select an existing room, and insert only if absent.
5. Handle concurrent calls: rely on unique `DI_ID`; if an insert loses a duplicate-key race, re-read and return the already-created room.
6. Implement `closeChatRoom` with a conditional update on `DCI_ID` and `EndedAt IS NULL`. Do not change the disaster status.
7. Keep `GET /disasters/:diId/chat` read-only. Create an absent room only from the first-message flow; do not create rooms on GET.

**Stage 4 tests and gate**

- Add `backend/tests/communication.chat-room.test.ts` under the existing `backend/tests/` folder.
- Test missing disaster, first room creation, existing room, duplicate-key race, open room, already-closed room, close-once behavior, closed-room message rejection, and history remains readable after closure.
- Assert room insert includes `DI_ID` and does not provide an invented timestamp or unrelated columns.
- Run `cd backend; npx jest tests/communication.chat-room.test.ts --runInBand`.
- Use only mocked DB data. If a persistence test is needed, use a dedicated test/staging DB and an approved test disaster; never shared production.

**Stage 4 execution record**

- Status: complete.
- Repository: `findChatRoomByDisasterId`, `findChatRoomById`, `getOrCreateChatRoomForFirstMessage`, and `closeChatRoom` use the existing shared DB helper and bound IDs. Room inserts write only `DI_ID`, `StartedAt`, and `EndedAt`; room closure updates only `EndedAt`.
- Service/API: `GET /api/m08/disasters/:diId/chat` validates the disaster and returns its room without creating one. Missing disasters and rooms produce safe 404 domain errors. A reusable open-room check rejects closed rooms with 409 for the Stage 5 send flow.
- Behavior decision: GET is read-only; Stage 5's first-message flow will create a room if needed. Concurrent creation re-reads the unique-`DI_ID` room rather than making a duplicate.
- Tests: `backend/tests/communication.chat-room.test.ts` covers parent missing, lookup, lazy creation, existing room, unique-key race, insert failure, close/idempotent close, retained room history, and open/closed behavior. `backend/tests/communication.routes.test.ts` covers GET success and 404 responses and ensures GET does not insert.
- Validation: focused Stage 4 tests passed (24 tests across the room and route suites); `cd backend; npm test` passed (60 tests across 5 suites); `cd backend; npm run build` passed; `cd backend; npm run lint` passed; Prettier check passed for the new service and Stage 4 test files; `git diff --check` passed.
- Database impact: all Stage 4 queries mocked in tests; no live shared-DB connection or row write; no schema change.
- Git impact: stayed on `tharidi`; no commit or push.

### Stage 5 - Chat Message Send and History: Do This in Order

1. Implement active-room lookup using `disaster_chat_info.DCI_ID`, `DI_ID`, and `EndedAt`.
2. Verify sender existence using `users.U_ID`. Until the authentication module supplies a trusted request identity, allow `X-Dev-User-Id` only when `NODE_ENV=development`; reject it in every other environment. Never trust `SentBy` from the request body.
3. Normalize message content by trimming whitespace; reject empty content and enforce a maximum of 2,000 Unicode code points.
4. Insert only `DCI_ID`, `SentBy`, and `Message` into `disaster_chat`; allow `DC_ID` auto-generation and `SentAt` default.
5. Return the inserted row by its generated `DC_ID`; include only message DTO fields.
6. Implement history query selecting `DC_ID`, `DCI_ID`, `SentBy`, `SentAt`, and `Message`; optionally join `user_info` only for `U_ID`, `F_Name`, `M_Name`, `L_Name`, and `UserType`.
7. Order deterministically by `SentAt`, then `DC_ID`; use primary-key cursor pagination (`DC_ID > cursor`), default `limit=20`, maximum `limit=100`, and return `limit + 1` rows internally to compute `hasMore`.
8. Reject messages for closed rooms. Do not implement chat attachments, edit/delete, or message read receipts.

**Stage 5 API contract**

- `POST /api/m08/disasters/:diId/chat/messages`, JSON body `{ "message": "..." }`, development-only header `X-Dev-User-Id: <existing U_ID>`, success `201` with one `ChatMessageResponse`.
- `GET /api/m08/disasters/:diId/chat/messages?limit=20&cursor=<DC_ID>`, same development-only identity header, success `200` with `{ "items": [...], "pagination": { "nextCursor": number | null, "hasMore": boolean } }`.
- `cursor` is the last returned `DC_ID`; omit it on the first request. If `hasMore` is true, use `nextCursor` for the next request.
- The temporary development header is not authentication. Both message endpoints reject requests unless the backend runs with `NODE_ENV=development`. Production authentication must be integrated when the security module is ready.

**Stage 5 tests and gate**

- Add `backend/tests/communication.chat-message.test.ts` and `backend/tests/communication.chat-message.routes.test.ts` under the existing flat `backend/tests/` folder.
- Test valid insert, trimmed message, whitespace-only rejection, max length boundary, too-long message, non-string content, missing sender/reader/disaster/room, closed room, chronological tie-break ordering, cursor pagination, invalid limits/cursors, required dev identity, production rejection, and client-supplied `SentBy` being ignored.
- Assert all user-controlled values use SQL bind parameters.
- Run `cd backend; npx jest tests/communication.chat-message.test.ts tests/communication.chat-message.routes.test.ts tests/communication.routes.test.ts --runInBand`.
- Pass only when one valid message maps to one row and all failures occur before insert.

**Stage 5 execution record**

- Status: complete for the current stage contract.
- Implementation: `POST /api/m08/disasters/:diId/chat/messages` validates and trims message content, verifies the sender in `users.U_ID`, uses Stage 4 get-or-create room behavior for the first valid message, rejects closed rooms, inserts only `DCI_ID`, `SentBy`, and `Message`, then reads the generated row by `DC_ID`. `SentAt` remains database-generated.
- History: `GET /api/m08/disasters/:diId/chat/messages` validates the reader and room, returns messages ordered by `SentAt ASC, DC_ID ASC`, and supports a `DC_ID` cursor with default limit 20 and maximum 100.
- Message length: 1 to 2,000 Unicode code points after trimming.
- Identity: because the existing backend has no authentication middleware, `X-Dev-User-Id` is accepted only when `NODE_ENV=development`; both message routes reject other environments with 401. This is a local testing shim, not production authentication; Stage 15 must replace it with the trusted auth context before production use.
- Tests: `backend/tests/communication.chat-message.test.ts` and `backend/tests/communication.chat-message.routes.test.ts`; focused chat-message and route tests passed (31 tests across 3 suites).
- Regression/quality: full backend suite passed (79 tests across 7 suites); backend build and lint passed; Prettier and `git diff --check` passed.
- Runtime verification: local API history GET returned 200; whitespace-only message returned 400; missing development identity returned 401; missing sender returned 404; valid Postman-equivalent POST returned 201 and subsequent GET returned the inserted message.
- Database impact: no schema/table/type change. Runtime verification inserted one clearly labeled test message using the existing room `DCI_ID=1` and existing `U_ID=1`; the database generated `DC_ID=1` and `SentAt`. This test row remains for inspection. Other feature tests used mocked DB calls.
- Git impact: stayed on `tharidi`; no commit or push.

### Stage 6 - Chat Realtime Delivery: Do This in Order

1. Create the HTTP server explicitly so Express and Socket.io share the same server lifecycle; keep the health route intact.
2. From `backend/`, install `socket.io` with `npm install socket.io`. From `frontend/`, install `socket.io-client` with `npm install socket.io-client`. Keep the package manifests and lockfiles in sync; do not hand-edit lockfiles.
3. Keep the HTTP send-message route as the authoritative write path; the client must not bypass validation by emitting a message event directly.
4. After the message insert commits, emit `chat:new-message` to `disaster:<DI_ID>`. If database write fails, emit nothing.
5. Implement authenticated room join/leave handlers and validate the disaster/room association before joining. Until trusted auth exists, use only the Stage 5 development identity shim and reject socket handshakes outside `NODE_ENV=development`.
6. Implement client reconnect behavior and deduplicate by `DC_ID`.
7. Add HTTP history polling fallback every 5 seconds and expose cleanup for the future chat screen's unmount handler.
8. Ensure server shutdown closes Socket.io and the existing database pool.

**Stage 6 tests and gate**

- Add `backend/tests/communication.socket.test.ts`, `backend/tests/communication.chat-message.routes.test.ts`, and `frontend/tests/socketClient.test.tsx` in the existing flat `tests/` folders.
- Test room isolation, unauthorized join rejection, reconnect/rejoin, successful insert emits once, failed insert emits zero times, duplicate event deduplication, and polling cleanup.
- Run backend focused Jest test and frontend focused Jest test, then `npm run build` in backend and `npx tsc --noEmit` in frontend.
- Pass only when HTTP remains functional without a socket connection and no event is sent before transaction success.

**Stage 6 execution record**

- Status: complete for the current local-development integration contract.
- Backend: added Socket.IO to the existing HTTP server lifecycle; authenticated development handshake verifies `devUserId` against `users.U_ID`; room join verifies both disaster and its existing `disaster_chat_info` row; leave derives a room name only from a validated `DI_ID`. `chat:new-message` publishes only to `disaster:<DI_ID>` after the HTTP send service has persisted and returned the message. Shutdown closes Socket.IO/HTTP and then the shared DB pool.
- Frontend: added `socket.io-client` service in `frontend/src/services/chatRealtime.ts`. It reconnects, rejoins on each connection, deduplicates by `DC_ID`, and runs cursor-based HTTP history fallback every 5 seconds only while disconnected. Cleanup clears the timer, emits leave, removes listeners, and disconnects. There is no M08 chat screen in the existing frontend yet; screen integration is left for its planned UI stage.
- Identity limitation: the backend still has no real authentication module. Development Socket.IO identity is a test-only development-mode mechanism, not production authentication; Stage 15 must replace it before production use.
- Automated tests: backend socket/controller tests cover valid and rejected handshakes, missing users, authorized room join, missing disaster/room rejection, leave, room-scoped emit, no emit on persistence failure, and regular HTTP route behavior. Frontend tests cover URL derivation, API history request, reconnect/rejoin, duplicate event suppression, paginated polling, cleanup, and join rejection.
- Validation: focused backend realtime tests passed; full backend regression passed (87 tests across 8 suites); backend build/lint passed. Full frontend regression passed (8 tests across 2 suites); frontend type-check/lint passed; changed files passed Prettier and `git diff --check`.
- Live integration: against local MySQL and Socket.IO on port 5001, missing identity handshake was rejected; `U_ID=1` joined existing `DI_ID=5` room; `DI_ID=4` without a chat room was rejected; HTTP POST returned 201, the same message arrived only to the client joined to `DI_ID=5`, and history GET returned the saved row. A marked Stage 6 message remains in the existing `disaster_chat` table for review.
- Database impact: no schema/table/type change. Live validation inserted two clearly marked Stage 6 test message rows using the existing room and user IDs (`DC_ID=2` from the first request probe and `DC_ID=3` from the verified round trip); both remain for review. Tests otherwise used mocked DB operations.
- Git impact: stayed on `tharidi`; no commit or push.

### Stage 7 - Emergency Announcements: Do This in Order

1. Implement announcement reads selecting `AN_ID`, `CreatedBy`, `CreatedAt`, `Title`, `Message`, `IsActive`, and `ExpiresAt`.
2. Implement create DTO validation: title is optional in schema but if supplied max 150; message is required and non-empty; expiration is nullable and, if supplied, must follow the approved future-time rule.
3. Obtain `CreatedBy` from trusted identity and verify `users.U_ID`.
4. Insert `CreatedBy`, `Title`, `Message`, `IsActive = 1`, and `ExpiresAt`; allow `AN_ID` and the confirmed `CreatedAt` database default.
5. Implement active list query where `IsActive = 1` and `ExpiresAt IS NULL OR ExpiresAt > current time`.
6. Implement explicit deactivation by updating only `IsActive = 0` for the specified `AN_ID`; require authorization and verify affected row count.
7. Do not physically delete announcements or overwrite their creator/time.
8. Decide and document whether announcements are global or audience-specific. `announcement` has no direct audience column, but `notifications.AN_ID` can link an announcement notification to `notification_user_types`. Audience-specific listing is possible only if every announcement has a linked notification and the team approves that association as the audience source; otherwise list announcements globally.

**Stage 7 tests and gate**

- Create `backend/tests/communication/announcements.test.ts`.
- Test valid create, title max boundary, blank title policy, blank message, invalid expiration, active listing, expired/inactive exclusion, not found, unauthorized deactivation, and repeat deactivation.
- Assert insert/update touches only the documented announcement columns.
- Run `cd backend; npx jest tests/communication/announcements.test.ts --runInBand`.
- Pass only when the audience policy is documented; if unresolved, ship only global announcement behavior and label it as such.

### Stage 8 - Announcement Read Receipts: Do This in Order

1. Implement `getAnnouncementById` selecting `AN_ID`, `IsActive`, and `ExpiresAt`.
2. Obtain reader ID from trusted identity, verify `users.U_ID`, and reject inactive/expired announcements according to the agreed rule.
3. Query `announcement_reads` by the composite key `AN_ID` + `U_ID`.
4. If a receipt exists, return it as an idempotent success.
5. If not, insert `AN_ID` and `U_ID`; let `ReadAt` use its database default.
6. For unread count, select active/unexpired announcement IDs and exclude IDs with a matching read receipt for the same `U_ID`.
7. Do not change/delete an existing receipt.

**Stage 8 tests and gate**

- Create `backend/tests/communication/announcement-reads.test.ts`.
- Test first read, repeated read, two users reading one announcement independently, missing user, missing announcement, inactive/expired announcement, unread count, and duplicate-key race.
- Run `cd backend; npx jest tests/communication/announcement-reads.test.ts --runInBand`.
- Pass only when repeated read requests produce exactly one composite-key row.

### Stage 9 - Notification Creation: Do This in Order

1. Define and test the exact `Event` enum list from Section 3.5.
2. Validate creator from trusted identity against `users.U_ID`.
3. Validate each provided `AN_ID`, `DI_ID`, and `IN_ID` against its parent table; allow null only when the event contract permits it.
4. Insert `CreatedBy`, `Message`, `Event`, applicable references, and `CreatedAt = CURRENT_TIMESTAMP` into `notifications`; allow `NF_ID` to auto-generate.
5. Insert one `notification_user_types` row for each approved audience.
6. Create the notification and audience records in one transaction.
7. Return notification DTO and audience list, never a raw row with internal fields not in the contract.
8. For chat, note the schema limitation: `notifications` has no `DC_ID` or `DCI_ID`, so a `Chat_Message` notification cannot link to one exact message or room. Do not create such notifications until the intended target and navigation behavior are approved.

**Stage 9 tests and gate**

- Create `backend/tests/communication/notification-create.test.ts`.
- Test every allowed event, unknown event, missing creator, invalid reference, allowed null references, multiple audience inserts, notification insert failure, audience insert failure, and transaction rollback.
- Explicitly test that chat notification creation is disabled or rejected until its missing message/room association behavior is approved.
- Run `cd backend; npx jest tests/communication/notification-create.test.ts --runInBand`.
- Pass only when notification and audience rows are atomic and event-to-reference rules are documented.

### Stage 10 - Notification Audience Filtering: Do This in Order

1. Obtain the current authenticated user's `U_ID` and `UserType` from trusted identity or the existing `user_info` row.
2. Query `notifications` and join `notification_user_types` by `NF_ID`.
3. Apply filter `UserType = currentUserType OR UserType = 'All'`.
4. Prevent duplicates if multiple audience rows match; return one notification per `NF_ID`.
5. Select only `NF_ID`, `CreatedBy`, `CreatedAt`, `Message`, `Event`, `AN_ID`, `DI_ID`, and `IN_ID`, plus audience value when response requires it.
6. Add pagination with stable ordering by `CreatedAt` and `NF_ID`.
7. Do not mark a notification as read; the schema has no per-user notification-read state.
8. Resolve `Administrator` policy explicitly; do not silently assume it can see every role-targeted notification unless that is approved.

**Stage 10 tests and gate**

- Create `backend/tests/communication/notification-audience.test.ts`.
- Test each UserType against matching and `All`, non-matching role exclusion, administrator policy, duplicate audience joins, pagination, and missing user identity.
- Run `cd backend; npx jest tests/communication/notification-audience.test.ts --runInBand`.
- Pass only when results are identity-filtered and no read state is fabricated.

### Stage 11 - Device Registration: Do This in Order

1. Validate platform exactly as `Android`, `iOS`, or `Web`.
2. Obtain `U_ID` from trusted identity and validate `users.U_ID`.
3. Accept the device token only over the authenticated API; never log it or include it in a response.
4. Query by unique `DeviceToken` to identify an existing registration.
5. If token does not exist, insert `U_ID`, `DeviceToken`, `Platform`, `IsActive = 1`, `CreatedAt = CURRENT_TIMESTAMP`, and `LastSeenAt = CURRENT_TIMESTAMP`.
6. If it exists for the same user, update only `IsActive = 1` and `LastSeenAt`.
7. If it exists for another user, reject unless a reviewed account-transfer policy explicitly authorizes reassignment.
8. Deactivate using `UD_ID` plus authenticated `U_ID`; update `IsActive = 0`, `LastSeenAt`; do not delete the row.
9. Return only non-secret device fields.

**Stage 11 tests and gate**

- Create `backend/tests/communication/devices.test.ts`.
- Test all platform values, invalid platform, empty token, same-user duplicate, cross-user duplicate rejection, deactivate, repeated deactivate, ownership mismatch, hidden token in response, and logger redaction.
- Run `cd backend; npx jest tests/communication/devices.test.ts --runInBand`.
- Pass only when unique-token behavior and ownership are enforced.

### Stage 12 - Notification Read/Delivery Gap: Do This in Order

1. Confirm `notifications` has no recipient user ID, read timestamp, or status column.
2. Confirm `notification_user_types` only stores notification ID and audience enum.
3. Keep notification list retrieval read-only.
4. Do not add a read endpoint that writes into unrelated fields.
5. Do not delete notifications to simulate read state.
6. Document read-state and delivery-state gaps in API docs and frontend UI.
7. Keep the UI state as “not tracked” rather than showing a persisted unread/read status.

**Stage 12 tests and gate**

- Create or extend `backend/tests/communication/notification-gap.test.ts`.
- Assert list operations issue only SELECT queries.
- Assert no SQL refers to nonexistent notification-read columns/tables.
- Assert API contract does not claim per-user read status.
- Run `cd backend; npx jest tests/communication/notification-gap.test.ts --runInBand`.
- Pass only when no database mutation is used to fake read state.

### Stage 13 - Realtime Notification and Announcement Delivery: Do This in Order

1. Define delivery rooms based on authenticated identity and the approved audience model; do not let clients choose arbitrary `user:<U_ID>` rooms.
2. After an announcement/notification transaction commits, determine eligible recipients from the same audience filtering policy used by the HTTP list.
3. Emit `announcement:new` or `notification:new` only to authorized recipients.
4. Do not emit chat-message notifications until the missing message-to-notification association is resolved in Stage 9.
5. Add reconnect and polling fallback behavior.
6. Do not describe Socket.io delivery as durable; database notification records remain the source of truth.

**Stage 13 tests and gate**

- Create `backend/tests/communication/notification-socket.test.ts`.
- Test matching audience, nonmatching audience receives nothing, `All`, one event per committed notification, no event after rollback, reconnect, and no arbitrary-room join.
- Run `cd backend; npx jest tests/communication/notification-socket.test.ts --runInBand`.
- Pass only when authorization and audience filtering are enforced on the server.

### Stage 14 - Frontend Integration: Do This in Order

1. Add frontend DTOs in `frontend/src/types/communication.ts` matching the backend response shapes.
2. Add `frontend/src/services/communicationApi.ts` using the existing Axios instance/configuration.
3. Add a Socket.io client service that connects only when the user session is available; clean up listeners on disconnect/unmount.
4. Implement chat list/composer, announcement list/detail, and notification list screens using existing React Native `StyleSheet` conventions.
5. Implement loading, empty, API error, offline, retry, and unauthorized states.
6. Deduplicate chat messages by `dcId`; do not display a persisted notification read state that the DB cannot store.
7. Ensure device token is sent only to the backend registration route and never shown or logged.
8. Wire screens only into existing navigation when that navigation is available; do not invent a parallel navigation stack.

**Stage 14 tests and gate**

- Add `frontend/tests/communicationApi.test.tsx`, `frontend/tests/DisasterChatScreen.test.tsx`, `frontend/tests/AnnouncementListScreen.test.tsx`, and `frontend/tests/NotificationListScreen.test.tsx`. Frontend Jest currently matches `*.test.tsx`, so keep these suffixes unless the Jest configuration is deliberately changed and tested.
- Test successful API response, empty/loading/error states, retry, send validation, socket message append/deduplication, announcement read action, and hidden token behavior.
- Run each focused Jest test from `frontend/`, then run `npm run lint`, `npx tsc --noEmit`, and `npm test` as separate commands. Check each command's exit result before continuing.
- Pass only when screens compile and all data comes from the documented API/Socket contract.

### Stage 15 - Authorization Integration and Final Verification: Do This in Order

1. Identify the actual trusted authenticated-user request context and its exact shape.
2. Replace the Stage 5 development-only `X-Dev-User-Id` header with that context and remove the development header support. Mock identity is allowed only in isolated unit tests.
3. Protect all M08 writes and user-targeted reads with authentication.
4. Enforce role checks for announcement creation/deactivation and notification audience administration according to an approved policy.
5. Enforce ownership for device deactivation and prevent sender impersonation.
6. Authenticate Socket.io handshakes and validate each room join server-side.
7. Run focused M08 backend and frontend tests.
8. Run complete backend lint/build/tests and frontend lint/type-check/tests.
9. Inspect the final diff for schema changes, destructive SQL, credential values, token logging, and writes to tables outside M08.
10. Run only the existing read-only live DB health check if explicitly required.
11. Confirm the branch is still `tharidi`; do not commit.

**Stage 15 tests and gate**

- Add auth tests for `401`, role-forbidden `403`, identity binding, device ownership, and Socket handshake rejection.
- From `backend/`, run `npm run lint`, `npm run build`, and `npm test` as separate commands. Check each command's exit result.
- From `frontend/`, run `npm run lint`, `npx tsc --noEmit`, and `npm test` as separate commands. Check each command's exit result.
- Live check, if approved: `cd backend; npm run test:db-live`; this must remain `SELECT 1 AS ok` only.
- Pass only if all commands pass, database schema is unchanged, and no unapproved live data write occurred.

## 9B. Exact M08 Data-Access Matrix

This matrix defines the table and column usage for every M08 operation. No M08 query should read or write columns outside this matrix unless a separate table/schema decision is approved.

### Chat Room Operations

| Operation        | Tables               | Selected/validated columns                | Write columns                   | Write type |
| ---------------- | -------------------- | ----------------------------------------- | ------------------------------- | ---------- |
| Verify disaster  | `disasters`          | `DI_ID`                                   | None                            | Read       |
| Find chat room   | `disaster_chat_info` | `DCI_ID`, `DI_ID`, `StartedAt`, `EndedAt` | None                            | Read       |
| Create chat room | `disaster_chat_info` | `DI_ID` first                             | `DI_ID`, `StartedAt`, `EndedAt` | Insert     |
| Close chat room  | `disaster_chat_info` | `DCI_ID`, `DI_ID`, `EndedAt`              | `EndedAt`                       | Update     |
| Find active room | `disaster_chat_info` | `DCI_ID`, `DI_ID`, `EndedAt`              | None                            | Read       |

Chat room rules:

- Query chat rooms by `DI_ID`, not by disaster name or location.
- Treat `EndedAt IS NULL` as open.
- Before the first insert, confirm that `disasters.DI_ID` exists.
- Do not insert a second chat room for the same `DI_ID`.
- Do not update `StartedAt` after room creation.

### Chat Message Operations

| Operation               | Tables               | Selected/validated columns                       | Write columns                           | Write type |
| ----------------------- | -------------------- | ------------------------------------------------ | --------------------------------------- | ---------- |
| Verify room             | `disaster_chat_info` | `DCI_ID`, `DI_ID`, `EndedAt`                     | None                                    | Read       |
| Verify sender           | `users`              | `U_ID`                                           | None                                    | Read       |
| Insert message          | `disaster_chat`      | `DCI_ID`, `SentBy`, `Message` first              | `DCI_ID`, `SentBy`, `Message`, `SentAt` | Insert     |
| Fetch message history   | `disaster_chat`      | `DC_ID`, `DCI_ID`, `SentBy`, `SentAt`, `Message` | None                                    | Read       |
| Optional sender display | `user_info`          | `U_ID`, `F_Name`, `M_Name`, `L_Name`, `UserType` | None                                    | Read       |

Chat message rules:

- `SentAt` is a database/default value; do not supply a client timestamp unless a separate requirement is approved.
- `Message` must be trimmed and checked for empty content.
- The sender must come from the authenticated identity.
- No chat attachment, edit, delete, reaction, or read-receipt column is used because those fields do not exist in `disaster_chat`.

### Announcement Operations

| Operation                       | Tables         | Selected/validated columns                                                     | Write columns                                                         | Write type |
| ------------------------------- | -------------- | ------------------------------------------------------------------------------ | --------------------------------------------------------------------- | ---------- |
| Verify creator                  | `users`        | `U_ID`                                                                         | None                                                                  | Read       |
| Create announcement             | `announcement` | `CreatedBy`, `Title`, `Message`, `ExpiresAt` first                             | `CreatedBy`, `Title`, `Message`, `IsActive`, `ExpiresAt`, `CreatedAt` | Insert     |
| List active announcements       | `announcement` | `AN_ID`, `CreatedBy`, `CreatedAt`, `Title`, `Message`, `IsActive`, `ExpiresAt` | None                                                                  | Read       |
| Deactivate announcement         | `announcement` | `AN_ID`, `CreatedBy`, `IsActive`                                               | `IsActive`                                                            | Update     |
| Get one announcement            | `announcement` | `AN_ID`, `CreatedBy`, `CreatedAt`, `Title`, `Message`, `IsActive`, `ExpiresAt` | None                                                                  | Read       |
| Validate announcement reference | `announcement` | `AN_ID`, `IsActive`, `ExpiresAt`                                               | None                                                                  | Read       |

Announcement rules:

- Set `IsActive = 1` on create.
- Set `IsActive = 0` on deactivate.
- Do not use `DELETE FROM announcement`.
- Do not update `CreatedBy` or `CreatedAt`.
- `Title` has a maximum length of 150 characters.
- A null `ExpiresAt` means the announcement has no expiration in the current schema.

### Announcement Read Operations

| Operation           | Tables                               | Selected/validated columns                                                   | Write columns             | Write type |
| ------------------- | ------------------------------------ | ---------------------------------------------------------------------------- | ------------------------- | ---------- |
| Verify announcement | `announcement`                       | `AN_ID`, `IsActive`, `ExpiresAt`                                             | None                      | Read       |
| Verify reader       | `users`                              | `U_ID`                                                                       | None                      | Read       |
| Find existing read  | `announcement_reads`                 | `AN_ID`, `U_ID`, `ReadAt`                                                    | None                      | Read       |
| Insert read         | `announcement_reads`                 | `AN_ID`, `U_ID` first                                                        | `AN_ID`, `U_ID`, `ReadAt` | Insert     |
| Calculate unread    | `announcement`, `announcement_reads` | `announcement.AN_ID`, `announcement_reads.U_ID`, `announcement_reads.ReadAt` | None                      | Read       |

Unread calculation pattern:

- Include only `announcement.IsActive = 1`.
- Exclude expired records.
- Exclude records for which `announcement_reads.AN_ID` and `announcement_reads.U_ID` both match.
- Do not update or delete an existing `announcement_reads` row.

### Notification Operations

| Operation                   | Tables                    | Selected/validated columns                                                       | Write columns                                                           | Write type |
| --------------------------- | ------------------------- | -------------------------------------------------------------------------------- | ----------------------------------------------------------------------- | ---------- |
| Verify creator              | `users`                   | `U_ID`                                                                           | None                                                                    | Read       |
| Verify announcement         | `announcement`            | `AN_ID`                                                                          | None                                                                    | Read       |
| Verify disaster             | `disasters`               | `DI_ID`                                                                          | None                                                                    | Read       |
| Verify incident             | `incidents`               | `IN_ID`                                                                          | None                                                                    | Read       |
| Create notification         | `notifications`           | `CreatedBy`, `Message`, `Event`, `AN_ID`, `DI_ID`, `IN_ID` first                 | `CreatedBy`, `Message`, `Event`, `AN_ID`, `DI_ID`, `IN_ID`, `CreatedAt` | Insert     |
| Fetch notifications         | `notifications`           | `NF_ID`, `CreatedBy`, `CreatedAt`, `Message`, `Event`, `AN_ID`, `DI_ID`, `IN_ID` | None                                                                    | Read       |
| Add audience                | `notification_user_types` | `NF_ID`, `UserType` first                                                        | `NF_ID`, `UserType`                                                     | Insert     |
| List notification audiences | `notification_user_types` | `NF_ID`, `UserType`                                                              | None                                                                    | Read       |

Notification rules:

- `Event` must be one exact database enum value.
- Use `AN_ID`, `DI_ID`, or `IN_ID` only when the matching event has that relation.
- Do not insert an audience as a comma-separated value.
- Create notification and audience rows in one transaction.
- Notification insert and audience insert must both succeed or both roll back.

### Device Operations

| Operation              | Tables         | Selected/validated columns                                                        | Write columns                                                            | Write type |
| ---------------------- | -------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------ | ---------- |
| Verify user            | `users`        | `U_ID`                                                                            | None                                                                     | Read       |
| Find device token      | `user_devices` | `UD_ID`, `U_ID`, `DeviceToken`, `Platform`, `IsActive`, `CreatedAt`, `LastSeenAt` | None                                                                     | Read       |
| Register device        | `user_devices` | `U_ID`, `DeviceToken`, `Platform` first                                           | `U_ID`, `DeviceToken`, `Platform`, `IsActive`, `CreatedAt`, `LastSeenAt` | Insert     |
| Reactivate/update seen | `user_devices` | `UD_ID`, `U_ID`                                                                   | `IsActive`, `LastSeenAt`                                                 | Update     |
| Deactivate device      | `user_devices` | `UD_ID`, `U_ID`                                                                   | `IsActive`, `LastSeenAt`                                                 | Update     |

Device rules:

- `DeviceToken` must be unique across `user_devices`.
- `Platform` must be exactly `Android`, `iOS`, or `Web`.
- Device registration uses soft state rather than physical deletion.
- API responses must not include `DeviceToken`.
- Logs must not include `DeviceToken`.

## 9C. Transaction Boundaries

| Operation                      | Transaction                                                                                                                                                                                                                                                                 |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Chat room creation             | One insert in `disaster_chat_info`                                                                                                                                                                                                                                          |
| Chat room close                | One update in `disaster_chat_info`                                                                                                                                                                                                                                          |
| Chat message plus notification | Do not create by default: current notification schema cannot associate a notification with one message or chat room. If the team approves a safe association/targeting contract, insert `disaster_chat`, `notifications`, and `notification_user_types` in one transaction. |
| Announcement plus notification | If announcements are audience-targeted, insert `announcement`, linked `notifications` (`AN_ID`), and audience rows in one transaction. If announcements are global, create the announcement independently and do not invent audience semantics.                             |
| Announcement read              | Insert `announcement_reads`; duplicate receipt may be ignored inside a unique-key-safe flow                                                                                                                                                                                 |
| Notification plus audience     | Insert `notifications`, insert all audience rows in one transaction                                                                                                                                                                                                         |
| Device registration            | Insert or update `user_devices` in one transaction                                                                                                                                                                                                                          |
| Device deactivation            | One update in `user_devices`                                                                                                                                                                                                                                                |

A transaction must not include writes owned by disaster reporting, dispatch, status, or user management modules.

## 9D. Detailed Stage Test Matrix

Every stage must have unit tests and integration-contract tests. Unit tests use mocked database boundaries. Integration-contract tests use controlled test/staging data only.

| Stage                      | Required unit tests                                                      | Required integration/contract tests                   | Database write in test           |
| -------------------------- | ------------------------------------------------------------------------ | ----------------------------------------------------- | -------------------------------- |
| 1. Branch and contract     | App route mount, contract DTO validation                                 | Existing route/health behavior                        | None                             |
| 2. Repository foundation   | Parameter binding, SQL mock success/failure, transaction commit/rollback | Repository executes against approved test database    | Staging/test only                |
| 3. Reference validation    | Missing/valid ID branches                                                | All parent reference lookups                          | None in live DB                  |
| 4. Chat room               | Existing room, new room, duplicate room, closed room                     | One room per approved test disaster                   | Staging/test only                |
| 5. Chat messages           | Empty/oversized/safe message; sender; room                               | Insert and fetch approved test message                | Staging/test only                |
| 6. Realtime chat           | One event after insert, no event after rollback                          | Join room and reconnect; receive once                 | Staging/test chat insert         |
| 7. Announcements           | Create, list, expire, deactivate                                         | Create/list/deactivate one approved test row          | Staging/test only                |
| 8. Announcement reads      | First read, duplicate read, unread count                                 | Composite key and duplicate behavior                  | Staging/test only                |
| 9. Notifications           | Event enum, references, rollback                                         | Notification plus audiences commit atomically         | Staging/test only                |
| 10. Notification audiences | Exact role/audience filtering                                            | Civilian, administrator, officer, emergency team, All | None, read only if data exists   |
| 11. Devices                | Platform enum, duplicate token, deactivate/reactivate                    | Unique token behavior with approved test user         | Staging/test only                |
| 12. Notification read gap  | No data mutation, stable list response                                   | No live notification update                           | None                             |
| 13. Realtime notification  | Event success/failure and audience room behavior                         | Socket receive by matching audience only              | Staging/test notification insert |
| 14. Frontend               | Success/loading/empty/error, socket duplicate handling                   | API and mocked Socket only                            | None                             |
| 15. Auth/final             | 401/403/identity binding                                                 | Protected route contract                              | Staging/test only                |

No test may use live database credentials inside Jest or GitHub Actions. A live database test may only execute `SELECT 1 AS ok`.

## 9E. Stage Evidence and Stop Conditions

At the end of every stage, record:

- Files changed
- Database table names used
- Database columns read
- Database columns inserted or updated
- Tests executed
- Test pass/fail result
- Live database write count
- Credentials/tokens/secrets found
- Remaining known gap

Stop the stage immediately if any of these occurs:

- An existing table or enum is absent on the connected database.
- A foreign key or parent ID is not approved or does not exist.
- A live shared row would be deleted or overwritten.
- The implementation requires changing a table or enum.
- A user-provided ID could be used instead of the authenticated user identity.
- A device token would appear in logs or API output.
- A chat, announcement, or notification insert would fail without a rollback.
- A test would require live database credentials or writes in CI.

## 10. Known M08 Limitations of the Current Database

The following functionality cannot be fully persisted with the current table set:

- Chat message read receipts
- Chat message edit history
- Chat message deletion history
- Chat attachments
- Notification read/unread state per user
- Notification delivery provider status
- Notification retry status
- Push delivery success/failure history
- Typing and presence indicators

These items must not be implemented by changing or redefining existing M08 tables. They require a separate team/schema decision.

## 11. Recommended Implementation Order

Follow these stages sequentially:

1. Branch and contract baseline
2. Database repository foundation
3. Reference validation
4. Chat room lifecycle
5. Chat send/history
6. Realtime chat
7. Announcements
8. Announcement reads
9. Notifications
10. Notification audiences
11. Devices
12. Notification read/delivery gap
13. Realtime notifications
14. Frontend
15. Authorization and final verification

Do not proceed to realtime or frontend write flows until repository, validation, and transaction tests pass.

## 12. Completion Definition

M08 is complete only when:

- All chat, announcement, notification, audience, and device HTTP operations are implemented.
- Existing database tables and enum values are respected exactly.
- No schema or live shared data is deleted or modified outside the approved M08 scope.
- Realtime delivery and fallback behavior are tested.
- Frontend screens cover success, loading, empty, error, and offline states.
- Authentication integration is complete.
- Focused tests pass for every stage.
- Full backend/frontend lint, build/type-check, and test suites pass.
- The implementation is reviewed for credentials, tokens, SQL safety, and database impact.

## 13. Current M08 Status and Final Verification

This section supersedes earlier stage execution records where they describe an
older implementation state. M08 behavior is implemented and its automated
backend/frontend checks pass. The live database connectivity check passes, but
the database's M08 schema was not verified because the read-only metadata query
timed out. No database rows or schema were changed during this final pass.

### Implemented

- M08 HTTP routes use shared bearer-token authentication and derive the actor
  from trusted request identity; clients cannot choose the sender or device
  owner.
- Chat room lookup, history, send, and Socket.IO join enforce the existing
  project boundaries: administrators can access all disasters; emergency-team
  users need a team assignment; government officers need an incident assigned
  to their authority; civilians need a linked report of their own.
- Announcement and notification administration is administrator-only.
  Announcement read receipts use the existing table; notification read and
  delivery status remains explicitly untracked.
- Socket.IO authenticates active accounts and derives user rooms server-side.
  Browser origins use the configured allowlist.
- Chat, announcements, and role-audience notifications have HTTP APIs and
  realtime events. Notification audiences are stored transactionally with
  their notifications. HTTP remains the source of truth for catch-up.
- A post-commit Socket.IO publish failure is logged and marked with
  `X-M08-Realtime-Status: publish-failed`; frontend callers keep the committed
  result and receive a refresh/catch-up warning rather than retrying the write.
- The frontend supports role-aware announcement controls, read feedback,
  cursor-based history/list paging, reconnect catch-up, and the existing
  Module 7 emergency push-registration flow. M08 does not expose raw device
  tokens.
- The missing `@react-native/jest-preset` peer dependency was added at the
  React Native 0.88.2-compatible version so the configured Expo Jest tests run.

### Final Verification

- `npm --prefix backend test -- --runInBand` — passed, 40 suites / 362 tests.
- `npm --prefix backend run build` — passed.
- `npm --prefix backend run lint` — passed.
- `npm --prefix frontend test -- --runInBand` — passed, 15 suites / 79 tests.
- `Set-Location .\frontend; npx tsc --noEmit` — passed.
- `npm --prefix frontend run lint` — passed.
- `Set-Location .\frontend; npx expo export --platform web` — passed.
- `npm --prefix backend run test:db-live` — passed; read-only connectivity only.
- `git diff --check` — passed.

### Communication Unit Test Organization

- Communication backend unit and route suites are grouped in
  `backend/tests/communication/`.
- Communication frontend API, screen, realtime, and Socket.IO client suites
  are grouped in `frontend/tests/communication/`.
- Test filenames describe their specific concern without repeating the folder
  name (for example `chat-message.test.ts` and `screen.test.tsx`).
- Backend communication-only run:
  `npm --prefix backend test -- --runInBand tests/communication` passed with
  17 suites and 207 tests.
- Frontend communication-only run:
  `npm --prefix frontend test -- --runInBand tests/communication` passed with
  4 suites and 26 tests.
- The complete backend and frontend suites were rerun after organization and
  pass: backend 40 suites / 362 tests; frontend 15 suites / 79 tests.

### Live Database and Postman-Style HTTP Verification

- JWT login passed for live marked accounts in all four roles:
  `Civilian`, `Administrator`, `Government_Officer`, and `Emergency_Team`.
- Missing bearer tokens and invalid JWT values return `401`.
- Civilian report, government-officer, and emergency-team role routes passed
  their role matrix samples. Civilian and emergency-team reporting routes
  rejected unauthorized report/admin operations with `403`.
- M08 chat:
  - first civilian send for disaster `1` returns `201`;
  - lazy room lookup and history then return `200`;
  - civilian access to disaster `2` returns `403`;
  - administrator access and lazy room creation for disaster `2` return `201/200`;
  - government-officer and emergency-team access to disaster `1` return `200`.
- M08 announcement create/list/read/deactivate:
  - administrator create `201`;
  - civilian read `200`;
  - civilian create denied `403`;
  - administrator deactivate `204`;
  - marked read receipts and soft-deactivated rows were confirmed in the live DB.
- M08 notification and device:
  - administrator role/`All` notification create `201`;
  - civilian notification creation denied `403`;
  - civilian device registration `201`;
  - device deactivation `204`;
  - device response omitted the raw token.
- Full-project samples:
  - profile update `200`;
  - incident and disaster create/edit `201/200`;
  - status type create/disable `201/200`;
  - officer and admin reports `200`;
  - civilian/team report access denied `403`;
  - location consent/update and team-location read-back passed after consent;
  - audit and operations role checks passed.
- Live marked disaster `DI_ID=1` initially lacked live alert location/radius
  data and correctly exposed that configuration gap as `409`. It was given only
  test location/radius data for a marked test row; no schema or migration
  change was made. Nearby-civilian retest then passed `200`.
- Live test data was marked with `M08 LIVE TEST 20270102` names or role-specific
  `M08LIVE_20270102_*` usernames. Test passwords, JWT access tokens, database
  passwords, and device tokens are not stored in this document or in source.

### Remaining Sign-off

| Priority | Work item | Status / acceptance criteria |
| --- | --- | --- |
| P1 - database contract | Independently verify the M08 table, column, index, foreign-key, and enum contract against the configured database. | Pending: the read-only metadata query timed out even though the repository's connectivity check passed. Retry against a controlled test database or approved read-only connection. Do not write to the live/shared database or run migrations. |
| P2 - manual runtime | Exercise role-specific chat, announcement, notification, and push-registration flows in an Expo client/browser using test accounts. | Automated tests and web export passed; a manual interactive browser/device session was not performed. |

### Project Rules Applied

Chat authorization follows existing Module 5/7 role, authority, assignment, and
civilian report-ownership boundaries. M08 remains in-app/Socket.IO delivery,
while Firebase push remains in the existing emergency-alert flow. Notification
audiences remain role-based, and per-user notification read/delivery state stays
untracked. No shared schema or live-data changes were made. Work remains on
`tharidi`; no commit or push was made.
