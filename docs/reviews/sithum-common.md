# Sithum / Common and Shared Review

## Issue 8: Mount session restoration used a dependency-suppressed closure

- **File and original line:** `frontend/App.tsx:50`
- **Issue:** The mount effect called `restoreSession` and used an inline `eslint-disable-next-line react-hooks/exhaustive-deps` suppression.
- **Fix:** The original effect and its suppression were commented out and preserved. The fixed mount effect now restores the session directly, guards asynchronous work with `active`, and subscribes to auth-expiry cleanup at lines 65-99.

## Issue 11: Authentication catch misclassified database failures

- **File and original line:** `backend/src/modules/module07/middlewares/authentication.ts:39`
- **Issue:** The outer catch converted both JWT verification failures and database lookup failures into an invalid-token 401.
- **Fix:** The original outer catch flow was retained around the corrected structure. JWT verification now has a dedicated inner try/catch at lines 20-32, so token failures return 401 while database or service failures can reach the outer error path.

## Issue 13: Test callback and profile test quality

- **File and original line:** `frontend/tests/module07/DashboardScreens.test.tsx:22`
- **Issue:** A dashboard test used `as never`, preventing meaningful compile-time validation.
- **Fix:** The original cast was commented out and preserved. The test now declares a typed `PersonalProfile` and passes that object directly at lines 19-34.

## Issue 14: TypeScript suppression is dependency-specific

- **File and original line:** `frontend/src/module07/config/firebase.ts:8`
- **Issue:** A broad missing declaration error could have been left without an exact explanation.
- **Fix:** The export is still intentionally documented with `@ts-expect-error` and an issue/fix comment at line 10, because Firebase 13.5.1's runtime React Native persistence export was missing from public TypeScript declarations.

## Testing

- Frontend ESLint passed.
- Frontend TypeScript passed.
- Full frontend Jest run passed 5 suites and 9 tests.
- Full backend Jest run passed 11 suites and 51 tests.
- Focused backend Module 07 suites passed 3 suites and 23 tests.
- Live/shared database testing was not used; no database schema or shared API contract types were modified.
