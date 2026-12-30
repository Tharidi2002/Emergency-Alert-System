# API guidelines

- Prefix application routes with `/api`.
- Use resource-oriented nouns for future business endpoints and standard HTTP
  methods/status codes.
- Return JSON with stable, documented response shapes.
- Validate request inputs at the API boundary before passing data to services.
- Keep controllers focused on HTTP concerns and place application logic in
  services.
- Use the central error handler for unexpected failures; do not expose stack
  traces or secrets to clients in production.
- Protect future endpoints with appropriate authentication, authorization,
  rate limits, and input validation before exposing them beyond development.
- Do not add schema or data changes as part of this scaffold. The database
  health check is intentionally limited to `SELECT 1 AS ok`.

The initial endpoint is `GET /api/health`. It reports API and database
availability; HTTP 503 indicates the API is running but its configured
database check failed.

## M08 notification read and delivery state

`GET /api/m08/notifications` returns audience-filtered, cursor-paginated
notification content. It does not report per-user read state or delivery
state. The current schema has no notification recipient-user, read timestamp,
or delivery-status fields, and `notification_user_types` stores only `NF_ID`
and `UserType`.

Do not add read or delivery fields to the API response, use notification
foreign-key fields as read markers, or delete notifications to simulate
reading. Announcement read receipts are a separate feature and do not imply
notification read tracking. The frontend should label notification read and
delivery state as "not tracked" until an approved schema contract exists.

## M08 Socket.IO delivery

Socket clients authenticate with the development identity only while the
development shim is enabled. The server derives `user:<U_ID>` rooms from that
identity and does not accept client-selected user rooms. Disaster chat rooms
remain scoped by validated disaster ID.

`announcement:new` is emitted for committed global announcements.
`notification:new` is emitted only to exact-role or `All` recipients based on
the committed notification audience. Socket delivery is not durable; HTTP
polling remains the source-of-truth fallback.
