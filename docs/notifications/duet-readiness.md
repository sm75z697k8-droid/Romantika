# Duet notification readiness · 14 December 2026

**Production remains on hold.** This candidate builds on `ae66bd0`. The isolated iPhone pilot runs a different Worker, has no production credentials, and expires on 16 December 2026 at 11:20 AM MYT. Its registrations cannot be transferred to the main app.

## What was verified

| Check | Evidence |
| --- | --- |
| Existing deployment | Main Worker 77 served all traffic. All three notification flags were off, with no schedule and no push credentials. The existing recovery bookmark endpoint and deployed Worker version were available. |
| Database comparison | A disposable hosted D1 database reproduced all 46 application schema objects through migration 010. The comparison used schema definitions only and normalized whitespace outside SQL tokens. No customer records were copied. |
| Migration rehearsal | Applying 011 and 012 added 14 schema objects. All four new tables were empty. The original 15 application tables, 12 synthetic rows and existing schema matched the pre-migration fingerprint. Integrity and foreign key checks passed. |
| Hosted delivery logic | A synthetic contribution of 101 sen and its replay produced one encrypted mock delivery after idle expiry. The expired session could not read device settings. Returning to the same account kept one device, a masked inbox item and correct read state. Sign-out erased the sealed subscription. The subsequent reversal caused zero sends and restored the balance of 23,457 sen. |
| Recovery rehearsal | Restoring the disposable database to its own pre-migration bookmark recovered the identical baseline fingerprint, with no notification objects or foreign key errors. The disposable database was removed. |
| Installed pilot | The tester confirmed a lock-screen alert and the session-timeout case. The same device remained active on reauthentication. During a separate sign-out check the registration was revoked before the scheduled event. The event was recorded with zero delivery jobs. Provider acceptance and on-screen delivery are distinct observations. |

## Transport correction

Local workerd with the main app's compatibility date and flags rejected the former request redirect mode. The pilot explicitly opts into a different runtime flag. The main app now uses manual redirect handling, ignores the destination and discards 3xx responses. The signed request stays on the validated provider endpoint. No compatibility flag, library, auth setting or financial calculation changed.

Run `node --test tests/auth/push-runtime.test.mjs tests/auth/push.test.mjs` for a focused check. The first test uses Wrangler's pinned runtime and routes every outgoing request to a local mock. It covers 201, 307, 429 and 410. The delivery test additionally checks that a redirect does not create a retry or revoke a valid installation. Run `npm run build` and the repository workflow's Wrangler dry run to check the full candidate.

## Remaining release checks

1. Verify the corrected transport on an isolated installation. Check notification taps through the actual Duet login and inbox, badge clearing after read and badge disablement, explicit revocation, denied permission, switching accounts, recovery, and a second installation. Check both languages, large text, VoiceOver and reduced motion. Use synthetic data. The compact pilot uses a test code instead of the main login.
2. Measure the release scheduler against the account's actual Workers CPU allowance. The sampled pilot window had 51 successful scheduled invocations and zero reported errors. Six exceeded 10 ms of CPU, with a high of 15.44 ms. The pilot also creates synthetic contributions and maintains test status. These measurements cannot establish the release scheduler's cost. Verify the account limit and benchmark the corrected candidate with delivery, retries and multiple devices before enabling a schedule.
3. Follow [Phase D](phase-d.md) for explicit production approval, a fresh recovery point, secure independent production keys, exact before/after comparisons, migration and activation. Preserve all existing credentials and settings, including invitation email delivery. Require each installation to opt in. Confirm no historical message is queued.
4. Before migration, retain the current Worker version and a verified recovery path. After migration, pause sending by disabling push and its schedule while keeping schema-aware revocation active. Do not revert to a configuration that disables revocation with enrolled devices. A database restore requires separate review of writes since the bookmark and invalidation of restored sessions, installations and pending jobs.

The [ongoing enrollment policy and physical device checklist](duet.md) remain applicable. Keep secrets, personal data, subscription URLs, raw session identifiers and recovery bookmarks out of release notes.
