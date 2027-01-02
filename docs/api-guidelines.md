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

Socket clients authenticate with the shared bearer access token. The server
verifies that the account is active and derives `user:<U_ID>` rooms from the
authenticated identity; clients cannot select another user's room. Disaster
chat history, sends, and Socket.IO joins also check the existing project
relationships: administrators can access all disasters, emergency-team users
need a team assignment, government officers need an incident assigned to their
authority, and civilians need a linked report of their own.

The Socket.IO browser origin allowlist is configured with
`SOCKET_CORS_ORIGINS`. Native clients without an `Origin` header are still
required to authenticate with the bearer access token.

`announcement:new` is emitted for committed global announcements.
`notification:new` is emitted only to exact-role or `All` recipients based on
the committed notification audience. Socket delivery is not durable; HTTP
polling remains the source-of-truth fallback. A realtime publish failure after
a database commit must not be reported as if that write had rolled back. The
write response carries `X-M08-Realtime-Status: publish-failed` in this case;
clients must treat the write as committed and use HTTP refresh/catch-up rather
than retrying it as a new write.
