# Duet notifications

This feature branch starts from the accepted Duet build `157b6fe908402e4758cc2447c5b1b64f6b0d776a`. It adds notification handling and device setup to the existing inbox. The [Phase D release hold](phase-d.md) and separate iPhone acceptance still apply. No deployment, change to production configuration, database migration, scheduled job, production credential or live push is part of this change.

## What a couple can choose

- Each signed-in partner controls notifications for new partner contributions and their reversals. The existing opt-in watermarks exclude older events. A correction describes a reversal and uses the existing amount in sen. It never posts or modifies an entry.
- Open the bell and choose alerts. The English and Malay screens use the existing native dialog, focus restoration and reduced-motion behavior. The first-run prompt appears when both categories are off. Changing the switches requires saving. A device can be registered with both topics off and remains quiet until the member saves a category.
- The authenticated inbox shows amounts only when both the inbox preference and the savings privacy setting allow it. The service worker displays the existing generic English message without an amount, person, category or destination supplied by the payload.
- Registration starts only from an explicit button tap in an installed app. The list marks the installation matching the existing HttpOnly cookie as the current device. Other installations have a short reference. The label confirms a server registration, not OS permission or successful screen delivery. If the cookie is missing, the list does not guess which entry belongs to the browser.
- Renewal still uses the original lease and event watermark rules. A failed request cleans up a newly created subscription without unsubscribing a known existing one. Device revocation requires a second tap and an affirmative server receipt. Provider-accepted messages can still arrive.

## Opening an alert

A warm tap focuses an existing same-origin app window and sends a fixed inbox intent. The client checks the origin and worker script. It refreshes the open inbox or waits for a fresh authenticated response before opening it. The current tab stays in place. A notification preference draft or another open dialog takes priority. When the authenticated shell is absent, such as in profile editing, the existing window can receive focus without opening the inbox. The bell remains available on return.

A cold tap opens the fixed path `/app#notifications`. Only this exact additional fragment survives the login return allowlist. The app consumes it once and leaves Home underneath. The URL contains no event identifier or financial details. Disabled or unauthorized responses cannot reveal the inbox. Neither launch path marks any item as read. A passive push does not poll, fetch private data, or extend an idle session.

## Reproduce locally

Use a disposable checkout with the pinned dependencies and a Chromium executable. Run `npm run build` for dependency and lock checks, the full regression suite, type checking and the application bundle. The focused tests are in `tests/auth/notification-browser.test.mjs`, `notification-presentation.test.mjs`, `notifications.test.mjs`, `push.test.mjs` and `finance-d1.test.mjs`. They exercise simulated permissions, warm and cold taps, read actions, privacy, subscription lifecycle, retry and revocation, encrypted transport with test keys, and device isolation in local databases. They never contact a real push provider. The device pane is loaded only on demand.

## Physical iPhone acceptance is outstanding

1. Use a separately approved isolated deployment with synthetic members, independent keys and an expiry plan. Repeat the hosted migration and durable installation checks. The older compact pilot alone cannot verify the Duet shell or login handoff.
2. Install on the Home Screen. Verify first-run setup, denial, an explicit permission gesture, registration, expiry and renewal. Check VoiceOver, large text, reduced motion and focus return. Exercise both languages.
3. From the second test account record a new contribution, replay it, then reverse it. Confirm one eligible update per event, correct private amounts, generic lock-screen copy and accurate read actions. Test each category off and both off.
4. Check a locked phone, a closed app, an already-open tab, a pending edit and a signed-out or expired session. Verify the intended account's inbox only after authentication. Check the badge after marking read and after disabling badges.
5. Test a second installation, explicit revocation, sign-out, account change and recovery. Confirm no new deliveries to a revoked installation. Measure actual scheduler and provider results separately from visible iPhone delivery. Remove the test resources after the pilot.
6. Before any production rollout, follow the backup, recovery, schema comparison and activation sequence in Phase D and obtain separate approval. Keep all three production flags off in this branch.
