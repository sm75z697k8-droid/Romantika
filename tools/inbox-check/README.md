# Duet Check

Temporary iPhone acceptance test for the inbox return path in `0fa8012` with the optimized transport from `bacd789`. The release app, login route, notification centre, service worker and push delivery code are exercised together. This harness is outside the release build. Only use the dedicated Duet Check synthetic database. Keep this branch out of production.

## Isolation and limits

- The dedicated test origin accepts a single synthetic partner and a separate temporary code. It uses independent encryption and Web Push keys. No real identity provider, recovery service or email integration is connected.
- A fresh database receives migrations 001–009, the two-member fixture, migrations 010–012 and the test tables in that order. The scheduled handler requires the test marker. The API only permits the required reads, login, logout, notification actions and the sample button. Other changes are blocked.
- A request requires an authenticated test session and its registered device. The test accepts one queued sample, at most once every three minutes and at most six total. The amount is fixed at 100 sen. The caller cannot supply a recipient or alert text.
- A private timer records a due sample and expires the requesting session's idle access. The existing app timer can then deliver one generic alert. Signing out before the sample is recorded cancels it. A previously accepted alert cannot be recalled.
- Requests close on 16 December 2026 at 11:20 AM in Malaysia. On the next timer tick the check revokes active test sessions and registrations and clears their encrypted credentials. This separate timeout only applies to the check.
- At retirement verify that no test device or session remains active. Remove both Duet Check schedules, both Workers and the test database after confirming their identities. Leave the existing Duet Test and main resources alone.

## Separate one-minute timers

- `fixture.mjs` has only a scheduled handler, the dedicated D1 binding, test marker and cutoff. It has no HTTP endpoint, test code, vault key or push signing key. It consumes user-requested samples, maintains the heartbeat and handles expiry cleanup. Monitor its scheduled invocations separately.
- `worker.mjs` retains the app, original secrets, origin, subscription and service worker. Its scheduled handler runs only the one-job delivery path. The pilot's extra SQL condition matches the recorded event, installation, recipient, session, freshness and marker both at enqueue and under the send lease. Partial records cannot be pushed before the timeout is committed. The encrypted endpoint is rechecked against its authenticated context. The sender still enforces the test cutoff and limits push TTL to three minutes or the remaining test window, whichever is shorter.
- The timers can fire in either order. If the sender runs first it picks up the recorded sample the next minute. Allow three minutes after requesting the sample. Do not repeat a request while a sample or delivery is pending.
- Compare the sender's scheduled CPU against the existing iPhone results using the minute of the accepted attempt and the outgoing subrequest count. Sample preparation and phone display times are separate measurements. A successful provider response cannot prove that a phone displayed an alert.
- Before switching versions, verify both builds, the previous app version and its unchanged bindings, the dedicated database and an empty queue. For a rollback stop the sample timer before restoring the prior combined Duet Check version. Preserve the database, origin, secrets and cutoff. Never run the fixture clock alongside the combined version while a sample is queued.

## Local checks

From the repository root with the pinned dependencies installed, run the following commands.

```sh
npm run build
node tools/inbox-check/build.mjs
node tools/inbox-check/check.mjs
```

The local check uses an ephemeral D1 database, an in-memory code and a mock push transport. It checks unfinished samples, expired samples, session changes before and during a claim, sign-out, cleanup and the number of database trips. No test secrets belong in source control. The generated bundle contains the compiled release assets and test-only setup instructions. The harness omits external web fonts.

## iPhone acceptance

1. Install Duet Check from Safari and open it from its own Home Screen icon. Use only the supplied temporary code. The test email is prefilled.
2. Open the bell, choose alerts, enable Partner contributions, save preferences and enable notifications on this device.
3. Close the sheet, open Savings and schedule one RM1.00 sample. Lock the phone without force quitting the app.
4. Tap the generic notification, then enter the same temporary code. The notification centre should open automatically with the contribution unread. Verify that the device remains registered without another permission request.
5. If the alert does not arrive within three minutes, check the test run before requesting another sample. No action in the main app is needed.
