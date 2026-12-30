# Sithum / Module 05 Review

## Issue 1: Whitespace coordinates could become valid zero values

- **File and original line:** `frontend/src/module05/screens/LocationConsentScreen.tsx:74`
- **Issue:** `Number("")` and `Number(" ")` return `0`, so blank manual coordinates could pass validation.
- **Fix:** The original conversion block was commented out and preserved below the issue comment. The fixed implementation now trims latitude and longitude, rejects empty strings, then performs finite and range validation at lines 85-96.
- **Related test:** `frontend/tests/module05/LocationConsentScreen.test.tsx:51` verifies whitespace-only coordinates are rejected.

## Issue 2: Valid zero coordinates were replaced by fallback defaults

- **File and original line:** `frontend/src/module05/screens/LocationConsentScreen.tsx:93`
- **Issue:** The `||` expression changed valid latitude or longitude values equal to `0` into Colombo defaults.
- **Fix:** The original fallback expressions were retained in the review context and fixed by testing whether the trimmed input is blank before conversion. Explicit blank checks now preserve zero at lines 93-94.
- **Test result:** The manual coordinate test passed, and the whitespace test passed.

## Issue 3: Native map did not recenter after coordinate changes

- **File and original line:** `frontend/src/module05/screens/LocationMapPicker.native.tsx:31`
- **Issue:** `initialRegion` only initialized the native map and did not update an already-rendered map.
- **Fix:** The original `initialRegion` use was preserved in the patch context and changed to a controlled `region={region}` property. An English issue comment explains that this makes text-coordinate changes update the map.

## Issue 4: Web map accepted untrusted and invalid messages

- **File and original line:** `frontend/src/module05/screens/LocationMapPicker.tsx:29`
- **Issue:** The message listener accepted matching messages from any window and did not validate coordinate types or ranges.
- **Fix:** The original listener was commented out and preserved. The fixed listener now verifies `event.source` against the iframe at lines 39-40 and rejects non-finite or out-of-range values at lines 41-55.

## Issue 10: Emergency and team maps only represented the first record

- **Emergency map file and original line:** `frontend/src/module05/screens/EmergencyLocationsScreen.tsx:31`
- **Team map file and original line:** `frontend/src/module05/screens/ResponseTeamLocationsScreen.tsx:21`
- **Issue:** Both maps calculated one bounding box and one marker from `locations[0]` or `markers[0]`.
- **Fix:** The original first-record implementations were replaced below issue comments. The fixed implementations now collect all latitude and longitude values, calculate a containing bounding box, and generate marker parameters for every emergency marker or team location.

## Issue 13: Module 05 test mock used `void` workaround statements

- **File and original line:** `frontend/tests/module05/LocationConsentScreen.test.tsx:23`
- **Issue:** The mock callbacks used `void consentGranted` and `void location` instead of meaningful assertions.
- **Fix:** The original callback implementation was replaced with minimal async mocks, and the exact call arguments are asserted by the existing test at lines 29-33.

## Testing

- Frontend ESLint passed: `npm run lint`.
- Frontend TypeScript check passed: `npx tsc --noEmit`.
- Frontend Jest suite passed 5 suites and 9 tests.
- Focused Module 05/07 tests passed 4 suites and 9 tests.
- No live/shared database test data was used for this module review.
