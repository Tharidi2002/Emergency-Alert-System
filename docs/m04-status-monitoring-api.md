# Module 04: Disaster Status Monitoring

## Backend API (`/api/status`)

### Authentication / Role Headers

Until Module 07 JWT middleware is merged, protected endpoints read role headers via `backend/src/middlewares/roleContext.ts`:

- `x-user-id`: positive integer matching `users.U_ID`
- `x-user-role`: `Administrator` | `Civilian` | `Government_Officer` | `Emergency_Team`
- `x-authority-type-id` (optional): positive integer matching `authority_types.AT_ID`

### Endpoints

| Method | Path | Roles | Requirement |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/status/types` | All | FR-SM-01 |
| `POST` | `/api/status/types` | Administrator | FR-SM-01 |
| `PATCH` | `/api/status/types/:statusId` | Administrator | FR-SM-01 |
| `GET` | `/api/status/disasters` | All | FR-SM-06, US-SM-004 |
| `GET` | `/api/status/disasters/:disasterId` | All | FR-SM-04, FR-SM-06 |
| `PATCH` | `/api/status/disasters/:disasterId/status` | Administrator | FR-SM-07, US-SM-004 (BR-10 enforced) |
| `GET` | `/api/status/incidents` | All | FR-SM-05 |
| `GET` | `/api/status/incidents/:incidentId` | All (sanitized for Civilian) | FR-SM-04, FR-SM-05 |
| `PATCH` | `/api/status/incidents/:incidentId/status` | Emergency_Team (assigned), Administrator | FR-SM-03, US-SM-002 |
| `GET` | `/api/status/responders/:userId/assignments` | Emergency_Team (self), Administrator, Government_Officer | US-SM-001 |
| `GET` | `/api/status/allocations` | Government_Officer, Administrator | FR-SM-02, US-SM-003 |
| `PATCH` | `/api/status/allocations/:allocationId/status` | Government_Officer (own authority), Administrator | FR-SM-02, US-SM-003 |
| `PATCH` | `/api/status/team-allocations/:teamAllocationId/status` | Government_Officer, Emergency_Team (self), Administrator | FR-SM-02, FR-SM-03, FR-SM-04 |

### Business Rule BR-10 (Derived Disaster Status)

- If a disaster has **0 linked active incidents**, its `displayStatus` uses `disasters.StatusID` (`statusSource: "direct"`) and an Administrator may update it directly.
- If a disaster has **1 or more linked active incidents**, its `displayStatus` is derived from those incidents (`statusSource: "derived"`). Direct admin overrides are rejected with HTTP `409`.
- When **all linked incidents are closed/resolved**, `eligibleForClosure` becomes `true`, allowing an Administrator to apply a closure status.

---

## Frontend Integration Guide (For Module 07 Navigation Merge)

Module 04 exports four isolated, role-specific screens from `frontend/src/screens/status/` with **no internal role switcher**. Each screen accepts `{ actor: ActorSession }` from the logged-in session and calls the live `/api/status/*` API by default:

```tsx
import {
  AdminStatusDashboardScreen,
  OfficerDispatchMonitorScreen,
  ResponderAssignmentsScreen,
  CivilianIncidentProgressScreen,
} from './src/screens/status';
```

| Logged-In Role | Screen to Mount in Navigator |
| :--- | :--- |
| `Administrator` | `<AdminStatusDashboardScreen actor={session} />` |
| `Government_Officer` | `<OfficerDispatchMonitorScreen actor={session} />` |
| `Emergency_Team` | `<ResponderAssignmentsScreen actor={session} />` |
| `Civilian` | `<CivilianIncidentProgressScreen actor={session} />` |

Alternatively, mount `<StatusMonitoringScreen actor={session} />` to automatically route by `session.role`.
`frontend/App.tsx` is a temporary development launcher and can be replaced directly by Module 07's navigation root.
