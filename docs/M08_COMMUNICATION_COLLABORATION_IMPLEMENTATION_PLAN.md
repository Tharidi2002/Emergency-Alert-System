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

| Column | Type | Key | Purpose |
|---|---|---|---|
| `DCI_ID` | bigint, auto_increment | Primary | Chat room ID |
| `DI_ID` | bigint | Unique, foreign key | Disaster linked to this room |
| `StartedAt` | datetime |  | Room start time |
| `EndedAt` | datetime, nullable |  | Room end time |

Relationship:

- `disaster_chat_info.DI_ID -> disasters.DI_ID`

Expected behavior:

- One chat room per disaster.
- `EndedAt = NULL` means the room is open.
- `EndedAt` is set only when the disaster chat is deliberately closed.

### 3.2 Disaster Chat Messages

Table: `disaster_chat`

| Column | Type | Key | Purpose |
|---|---|---|---|
| `DC_ID` | bigint, auto_increment | Primary | Message ID |
| `DCI_ID` | bigint | Foreign key | Chat room |
| `SentBy` | bigint | Foreign key | Sender |
| `SentAt` | datetime |  | Send time |
| `Message` | text |  | Message content |

Relationships:

- `disaster_chat.DCI_ID -> disaster_chat_info.DCI_ID`
- `disaster_chat.SentBy -> users.U_ID`

The chat table has no file, reply, edit, deletion, or read-receipt fields.

### 3.3 Announcements

Table: `announcement`

| Column | Type | Key | Purpose |
|---|---|---|---|
| `AN_ID` | bigint, auto_increment | Primary | Announcement ID |
| `CreatedBy` | bigint | Foreign key | Announcement creator |
| `CreatedAt` | datetime |  | Creation time |
| `Title` | varchar(150), nullable |  | Announcement title |
| `Message` | text |  | Announcement content |
| `IsActive` | tinyint |  | Active/deactivated status |
| `ExpiresAt` | datetime, nullable |  | Expiration time |

Relationship:

- `announcement.CreatedBy -> users.U_ID`

M08 must deactivate announcements by setting `IsActive = 0`; it must not physically delete them.

### 3.4 Announcement Read Receipts

Table: `announcement_reads`

| Column | Type | Key | Purpose |
|---|---|---|---|
| `AN_ID` | bigint | Composite primary and foreign key | Announcement |
| `U_ID` | bigint | Composite primary and foreign key | Reader |
| `ReadAt` | datetime |  | Read time |

Relationships:

- `announcement_reads.AN_ID -> announcement.AN_ID`
- `announcement_reads.U_ID -> users.U_ID`

The composite primary key ensures that each user has at most one read record per announcement.

### 3.5 Notifications

Table: `notifications`

| Column | Type | Key | Purpose |
|---|---|---|---|
| `NF_ID` | bigint, auto_increment | Primary | Notification ID |
| `CreatedBy` | bigint | Foreign key | Notification creator |
| `CreatedAt` | datetime |  | Creation time |
| `Message` | text |  | Notification content |
| `Event` | enum |  | Notification event type |
| `AN_ID` | bigint, nullable | Foreign key | Announcement reference |
| `DI_ID` | bigint, nullable | Foreign key | Disaster reference |
| `IN_ID` | bigint, nullable | Foreign key | Incident reference |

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

| Column | Type | Key | Purpose |
|---|---|---|---|
| `NF_ID` | bigint | Primary and foreign key | Notification |
| `UserType` | enum | Primary | Target audience |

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

| Column | Type | Key | Purpose |
|---|---|---|---|
| `UD_ID` | bigint, auto_increment | Primary | Device record ID |
| `U_ID` | bigint | Foreign key | User |
| `DeviceToken` | varchar(512) | Unique | Push/device token |
| `Platform` | enum |  | Device platform |
| `IsActive` | tinyint |  | Active/deactivated status |
| `CreatedAt` | datetime |  | Registration time |
| `LastSeenAt` | datetime |  | Last activity time |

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

| File/area | Responsibility | Database access |
|---|---|---|
| `chat/chat.repository.ts` | Execute chat room and message SQL; map `disaster_chat_info` and `disaster_chat` rows | Read/write M08 chat tables |
| `chat/chat.service.ts` | Validate room state, sender, message content, and chat notifications | Calls repository only |
| `chat/chat.controller.ts` | Read HTTP parameters/body, call chat service, return JSON | No direct SQL |
| `chat/chat.routes.ts` | Register chat endpoints under `/api/m08` | No direct SQL |
| `announcements/announcement.repository.ts` | Execute announcement and read-receipt SQL | Read/write announcement tables |
| `announcements/announcement.service.ts` | Validate announcement lifecycle and unread logic | Calls repository only |
| `announcements/announcement.controller.ts` | Handle announcement HTTP requests | No direct SQL |
| `announcements/announcement.routes.ts` | Register announcement endpoints | No direct SQL |
| `notifications/notification.repository.ts` | Execute notification and audience SQL | Read/write notification tables |
| `notifications/notification.service.ts` | Apply event/audience rules and transaction coordination | Calls repository only |
| `notifications/notification.controller.ts` | Handle notification HTTP requests | No direct SQL |
| `notifications/notification.routes.ts` | Register notification endpoints | No direct SQL |
| `devices/device.repository.ts` | Register, reactivate, and deactivate device records | Read/write `user_devices` |
| `devices/device.service.ts` | Validate user/platform/token and device state | Calls repository only |
| `devices/device.controller.ts` | Handle device registration/deactivation HTTP requests | No direct SQL |
| `devices/device.routes.ts` | Register device endpoints | No direct SQL |
| `communication.types.ts` | Shared M08 enums, DTO types, and service error types | No direct SQL |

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
POST   /api/m08/announcements/:anId/read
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

| DTO | Required fields | Optional fields | Validation |
|---|---|---|---|
| Create chat message | `diId`, `message` |  | `diId` positive integer; message trimmed and non-empty; maximum length defined before implementation |
| Create announcement | `title`, `message` | `expiresAt` | Title maximum 150 characters; message non-empty; expiration must be future if accepted |
| Mark announcement read | `anId` |  | `anId` positive integer; authenticated user ID comes from trusted auth context |
| Create notification | `message`, `event`, `audiences` | `anId`, `diId`, `inId` | Event and audience values must exactly match database enums |
| Register device | `deviceToken`, `platform` |  | Token non-empty; exact platform enum; token must not be returned/logged |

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

### Database Work

- No database write.
- No database schema change.
- Read-only database inspection may be used only when approved.

### Tests

- Backend starts successfully.
- Backend health endpoint still passes.
- Frontend builds or type-checks.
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
6. Use `Chat_Message` for chat messages.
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

## 9A. Exact M08 Data-Access Matrix

This matrix defines the table and column usage for every M08 operation. No M08 query should read or write columns outside this matrix unless a separate table/schema decision is approved.

### Chat Room Operations

| Operation | Tables | Selected/validated columns | Write columns | Write type |
|---|---|---|---|---|
| Verify disaster | `disasters` | `DI_ID` | None | Read |
| Find chat room | `disaster_chat_info` | `DCI_ID`, `DI_ID`, `StartedAt`, `EndedAt` | None | Read |
| Create chat room | `disaster_chat_info` | `DI_ID` first | `DI_ID`, `StartedAt`, `EndedAt` | Insert |
| Close chat room | `disaster_chat_info` | `DCI_ID`, `DI_ID`, `EndedAt` | `EndedAt` | Update |
| Find active room | `disaster_chat_info` | `DCI_ID`, `DI_ID`, `EndedAt` | None | Read |

Chat room rules:

- Query chat rooms by `DI_ID`, not by disaster name or location.
- Treat `EndedAt IS NULL` as open.
- Before the first insert, confirm that `disasters.DI_ID` exists.
- Do not insert a second chat room for the same `DI_ID`.
- Do not update `StartedAt` after room creation.

### Chat Message Operations

| Operation | Tables | Selected/validated columns | Write columns | Write type |
|---|---|---|---|---|
| Verify room | `disaster_chat_info` | `DCI_ID`, `DI_ID`, `EndedAt` | None | Read |
| Verify sender | `users` | `U_ID` | None | Read |
| Insert message | `disaster_chat` | `DCI_ID`, `SentBy`, `Message` first | `DCI_ID`, `SentBy`, `Message`, `SentAt` | Insert |
| Fetch message history | `disaster_chat` | `DC_ID`, `DCI_ID`, `SentBy`, `SentAt`, `Message` | None | Read |
| Optional sender display | `user_info` | `U_ID`, `F_Name`, `M_Name`, `L_Name`, `UserType` | None | Read |

Chat message rules:

- `SentAt` is a database/default value; do not supply a client timestamp unless a separate requirement is approved.
- `Message` must be trimmed and checked for empty content.
- The sender must come from the authenticated identity.
- No chat attachment, edit, delete, reaction, or read-receipt column is used because those fields do not exist in `disaster_chat`.

### Announcement Operations

| Operation | Tables | Selected/validated columns | Write columns | Write type |
|---|---|---|---|---|
| Verify creator | `users` | `U_ID` | None | Read |
| Create announcement | `announcement` | `CreatedBy`, `Title`, `Message`, `ExpiresAt` first | `CreatedBy`, `Title`, `Message`, `IsActive`, `ExpiresAt`, `CreatedAt` | Insert |
| List active announcements | `announcement` | `AN_ID`, `CreatedBy`, `CreatedAt`, `Title`, `Message`, `IsActive`, `ExpiresAt` | None | Read |
| Deactivate announcement | `announcement` | `AN_ID`, `CreatedBy`, `IsActive` | `IsActive` | Update |
| Get one announcement | `announcement` | `AN_ID`, `CreatedBy`, `CreatedAt`, `Title`, `Message`, `IsActive`, `ExpiresAt` | None | Read |
| Validate announcement reference | `announcement` | `AN_ID`, `IsActive`, `ExpiresAt` | None | Read |

Announcement rules:

- Set `IsActive = 1` on create.
- Set `IsActive = 0` on deactivate.
- Do not use `DELETE FROM announcement`.
- Do not update `CreatedBy` or `CreatedAt`.
- `Title` has a maximum length of 150 characters.
- A null `ExpiresAt` means the announcement has no expiration in the current schema.

### Announcement Read Operations

| Operation | Tables | Selected/validated columns | Write columns | Write type |
|---|---|---|---|---|
| Verify announcement | `announcement` | `AN_ID`, `IsActive`, `ExpiresAt` | None | Read |
| Verify reader | `users` | `U_ID` | None | Read |
| Find existing read | `announcement_reads` | `AN_ID`, `U_ID`, `ReadAt` | None | Read |
| Insert read | `announcement_reads` | `AN_ID`, `U_ID` first | `AN_ID`, `U_ID`, `ReadAt` | Insert |
| Calculate unread | `announcement`, `announcement_reads` | `announcement.AN_ID`, `announcement_reads.U_ID`, `announcement_reads.ReadAt` | None | Read |

Unread calculation pattern:

- Include only `announcement.IsActive = 1`.
- Exclude expired records.
- Exclude records for which `announcement_reads.AN_ID` and `announcement_reads.U_ID` both match.
- Do not update or delete an existing `announcement_reads` row.

### Notification Operations

| Operation | Tables | Selected/validated columns | Write columns | Write type |
|---|---|---|---|---|
| Verify creator | `users` | `U_ID` | None | Read |
| Verify announcement | `announcement` | `AN_ID` | None | Read |
| Verify disaster | `disasters` | `DI_ID` | None | Read |
| Verify incident | `incidents` | `IN_ID` | None | Read |
| Create notification | `notifications` | `CreatedBy`, `Message`, `Event`, `AN_ID`, `DI_ID`, `IN_ID` first | `CreatedBy`, `Message`, `Event`, `AN_ID`, `DI_ID`, `IN_ID`, `CreatedAt` | Insert |
| Fetch notifications | `notifications` | `NF_ID`, `CreatedBy`, `CreatedAt`, `Message`, `Event`, `AN_ID`, `DI_ID`, `IN_ID` | None | Read |
| Add audience | `notification_user_types` | `NF_ID`, `UserType` first | `NF_ID`, `UserType` | Insert |
| List notification audiences | `notification_user_types` | `NF_ID`, `UserType` | None | Read |

Notification rules:

- `Event` must be one exact database enum value.
- Use `AN_ID`, `DI_ID`, or `IN_ID` only when the matching event has that relation.
- Do not insert an audience as a comma-separated value.
- Create notification and audience rows in one transaction.
- Notification insert and audience insert must both succeed or both roll back.

### Device Operations

| Operation | Tables | Selected/validated columns | Write columns | Write type |
|---|---|---|---|---|
| Verify user | `users` | `U_ID` | None | Read |
| Find device token | `user_devices` | `UD_ID`, `U_ID`, `DeviceToken`, `Platform`, `IsActive`, `CreatedAt`, `LastSeenAt` | None | Read |
| Register device | `user_devices` | `U_ID`, `DeviceToken`, `Platform` first | `U_ID`, `DeviceToken`, `Platform`, `IsActive`, `CreatedAt`, `LastSeenAt` | Insert |
| Reactivate/update seen | `user_devices` | `UD_ID`, `U_ID` | `IsActive`, `LastSeenAt` | Update |
| Deactivate device | `user_devices` | `UD_ID`, `U_ID` | `IsActive`, `LastSeenAt` | Update |

Device rules:

- `DeviceToken` must be unique across `user_devices`.
- `Platform` must be exactly `Android`, `iOS`, or `Web`.
- Device registration uses soft state rather than physical deletion.
- API responses must not include `DeviceToken`.
- Logs must not include `DeviceToken`.

## 9B. Transaction Boundaries

| Operation | Transaction |
|---|---|
| Chat room creation | One insert in `disaster_chat_info` |
| Chat room close | One update in `disaster_chat_info` |
| Chat message plus notification | Insert `disaster_chat`, insert `notifications`, insert `notification_user_types` in one transaction |
| Announcement plus notification | Insert `announcement`, insert `notifications`, insert audience rows in one transaction |
| Announcement read | Insert `announcement_reads`; duplicate receipt may be ignored inside a unique-key-safe flow |
| Notification plus audience | Insert `notifications`, insert all audience rows in one transaction |
| Device registration | Insert or update `user_devices` in one transaction |
| Device deactivation | One update in `user_devices` |

A transaction must not include writes owned by disaster reporting, dispatch, status, or user management modules.

## 9C. Detailed Stage Test Matrix

Every stage must have unit tests and integration-contract tests. Unit tests use mocked database boundaries. Integration-contract tests use controlled test/staging data only.

| Stage | Required unit tests | Required integration/contract tests | Database write in test |
|---|---|---|---|
| 1. Branch and contract | App route mount, contract DTO validation | Existing route/health behavior | None |
| 2. Repository foundation | Parameter binding, SQL mock success/failure, transaction commit/rollback | Repository executes against approved test database | Staging/test only |
| 3. Reference validation | Missing/valid ID branches | All parent reference lookups | None in live DB |
| 4. Chat room | Existing room, new room, duplicate room, closed room | One room per approved test disaster | Staging/test only |
| 5. Chat messages | Empty/oversized/safe message; sender; room | Insert and fetch approved test message | Staging/test only |
| 6. Realtime chat | One event after insert, no event after rollback | Join room and reconnect; receive once | Staging/test chat insert |
| 7. Announcements | Create, list, expire, deactivate | Create/list/deactivate one approved test row | Staging/test only |
| 8. Announcement reads | First read, duplicate read, unread count | Composite key and duplicate behavior | Staging/test only |
| 9. Notifications | Event enum, references, rollback | Notification plus audiences commit atomically | Staging/test only |
| 10. Notification audiences | Exact role/audience filtering | Civilian, administrator, officer, emergency team, All | None, read only if data exists |
| 11. Devices | Platform enum, duplicate token, deactivate/reactivate | Unique token behavior with approved test user | Staging/test only |
| 12. Notification read gap | No data mutation, stable list response | No live notification update | None |
| 13. Realtime notification | Event success/failure and audience room behavior | Socket receive by matching audience only | Staging/test notification insert |
| 14. Frontend | Success/loading/empty/error, socket duplicate handling | API and mocked Socket only | None |
| 15. Auth/final | 401/403/identity binding | Protected route contract | Staging/test only |

No test may use live database credentials inside Jest or GitHub Actions. A live database test may only execute `SELECT 1 AS ok`.

## 9D. Stage Evidence and Stop Conditions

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
