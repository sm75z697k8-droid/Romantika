# Duet notifications

This feature branch starts from the accepted Duet build `157b6fe908402e4758cc2447c5b1b64f6b0d776a`. It adds notification handling and device setup to the existing inbox. The [Phase D release hold](phase-d.md) and separate iPhone acceptance still apply. No deployment, change to production configuration, database migration, scheduled job, production credential or live push is part of this change.

## What a couple can choose

- Each signed-in partner controls notifications for new partner contributions and their reversals. The existing opt-in watermarks exclude older events. A correction describes a reversal and uses the existing amount in sen. It never posts or modifies an entry.
- Open the bell and choose alerts. The English and Malay screens use the existing native dialog, focus restoration and reduced-motion behavior. The first-run prompt appears when both categories are off. Changing the switches requires saving. A device can be registered with both topics off and remains quiet until the member saves a category.
- The authenticated inbox shows amounts only when both the inbox preference and the savings privacy setting allow it. The service worker displays the existing generic English message without an amount, person, category or destination supplied by the payload.
- Registration starts only from an explicit button tap in an installed app. The list marks the installation matching the existing HttpOnly cookie as the current device. Other installations have a short reference. The label confirms a server registration, not OS permission or successful screen delivery. If the cookie is missing, the list does not guess which entry belongs to the browser.
- New registrations follow the ongoing notification policy below. Explicit enrollment still starts at the current ledger watermark. A failed request cleans up a newly created subscription without unsubscribing a known existing one. Device revocation requires a second tap and an affirmative server receipt. Provider-accepted messages can still arrive.

## Ongoing device notifications

This policy supersedes the fixed 30-day enrollment and re-login behavior described in the earlier staged phases. The release hold is unchanged.

- An explicit enable or renewal from this build requests ongoing alerts. When the provider supplies an expiry it remains authoritative. Otherwise the existing non-null integer expiry column uses 253402300799 as its reserved open end, exposed as a null date in the API. A temporary environment can display its earlier cutoff. Existing time-limited registrations and legacy requests keep their original limits. No silent extension or database migration.
- Ordinary web session expiry can stop access to the private app without stopping delivery. On a verified same-account sign-in, the installation cookie, current subscription, full keys, account, membership and non-revoked session must match. The guarded session insert, re-association and old session revocation run in one database batch. A lost race cannot recreate a revoked registration. Device ID, encrypted subscription, opt-in boundary, delivery history and unread status are retained. Neither a subscription nor the installation cookie can sign a user in.
- The browser only inspects the existing subscription at login. A successful recovery refreshes the independent HttpOnly installation cookie with a 400-day maximum age. It never extends web access, prompts for permission, silently subscribes or polls. If this proof is missing, the browser has lost its state or permission, or the provider invalidates the subscription, the member may need to enable the device again. When both the cookie and proof are lost the server cannot associate that browser with an old registration. Revoke the old entry from the device list.
- Category switches determine what can be sent. Turning both off mutes future events. Explicit sign-out, switching accounts, device revocation, password recovery and provider invalidation stop future eligible sends. Previously accepted notifications cannot be recalled. Signing in cannot silently re-enroll a revoked endpoint. App access limits and generic lock screen copy are unchanged.

## Scheduled delivery cost

The scheduler runs inbox reconciliation, device expiry, queue maintenance and the due-job lookup in one ordered D1 batch. The scheduled Worker selects at most one due device and event pair across the app per invocation. The inbox still reconciles all eligible events. An idle tick stops without importing keys. When work is due, a sender setup failure leaves the jobs pending without consuming attempts. Check credential validity separately before activation.

Jobs are ordered by due time, ledger sequence and device ID. Waiting jobs keep their due times and remain unclaimed. With a once-a-minute schedule, a second device usually waits another minute. A backlog or retry can take longer. A retry uses a turn when due. Read, revoked and otherwise ineligible jobs are excluded, and the existing 24-hour event cutoff still applies. The cap limits attempts per invocation and does not guarantee an exact delivery time or exactly-once delivery.

For each candidate, one batch claims the job and checks current eligibility against that exact lease. A separate write records the outcome. A revocation while a prior request is in flight still excludes the next device. The provider request stays outside the database transaction. The existing lease duration, retry rules, event watermarks, payload encryption and account checks are unchanged.

An idle invocation takes one database round trip and one successful delivery takes three. Two successful deliveries normally take two invocations with three trips each. See the [Workers Free benchmark](duet-free-queue.md) for CPU measurements and limitations. Run `node --test tests/auth/push.test.mjs tests/auth/finance-d1.test.mjs tests/auth/push-runtime.test.mjs` to exercise the queue, concurrency, key setup failures, revocation and encrypted requests.

## Opening an alert

A warm tap focuses an existing same-origin app window and sends a fixed inbox intent. The client checks the origin and worker script. It refreshes the open inbox or waits for a fresh authenticated response before opening it. The current tab stays in place. A notification preference draft or another open dialog takes priority. When the authenticated shell is absent, such as in profile editing, the existing window can receive focus without opening the inbox. The bell remains available on return.

An accepted request to open the inbox sets a temporary flag in the current window before revalidation. If the web session has expired, the profile, savings and inbox checks can all return through `/login?session=ended#notifications`. The inbox check only initiates sign-in for an explicit warm launch with a 401 response. A 403, disabled notifications, failed refresh, navigation away or unmount clears the request. A successful refresh consumes it once. Ordinary session expiry preserves the current section, and explicit return destinations still take priority.

A cold tap opens the fixed path `/app#notifications`. Only this exact additional fragment survives the login return allowlist. The app consumes it once and leaves Home underneath. The URL contains no event identifier or financial details. Disabled or unauthorized responses cannot reveal the inbox. Neither launch path marks any item as read. A passive push does not poll, fetch private data, or extend an idle session.

## Reproduce locally

Use a disposable checkout with the pinned dependencies and a Chromium executable. Run `npm run build` for dependency and lock checks, the full regression suite, type checking and the application bundle. The focused tests are in `tests/auth/notification-browser.test.mjs`, `notification-presentation.test.mjs`, `notifications.test.mjs`, `push.test.mjs` and `finance-d1.test.mjs`. They exercise simulated permissions, warm and cold taps, read actions, privacy, subscription lifecycle, retry and revocation, encrypted transport with test keys, and device isolation in local databases. They never contact a real push provider. The device pane is loaded only on demand.

## Expired-session verification

The [release audit](https://github.com/sm75z697k8-droid/Romantika/blob/83cab5e3efddd57b507137a8355c3d18e3b8ca12/docs/notifications/duet-release-audit.md) reproduced the lost return destination on Home and Savings. The updated browser fixture checks the destination before the first render and while an inbox request is pending. It also checks cancellation, blocked messages, drafts and successful consumption.

The packaged application and Worker were exercised separately with disposable local D1 data and simulated identity, device and push providers. For each case, expire the partner's web session, leave one enrolled installation and one unread alert, and send the fixed service worker message. Try foregrounding before the message on Home, after the message on Savings, and sending the message while already visible. Each returned through the sign-in screen, opened the inbox once, preserved the registration and kept the item unread after reload. Without a tap, sign-in returned to Savings. Signing in as the other partner exposed only that account's inbox and removed the old installation. The compact pilot uses a different login screen, so the full sign-in path still needs physical iPhone verification.

## Physical iPhone acceptance is outstanding

1. Use a separately approved isolated deployment with synthetic members, independent keys and an expiry plan. Repeat the hosted migration and durable installation checks. The older compact pilot alone cannot verify the Duet shell or login handoff.
2. Install on the Home Screen. Verify first-run setup, denial, an explicit permission gesture, registration, expiry and renewal. Check VoiceOver, large text, reduced motion and focus return. Exercise both languages.
3. From the second test account record a new contribution, replay it, then reverse it. Confirm one eligible update per event, correct private amounts, generic lock-screen copy and accurate read actions. Test each category off and both off.
4. Check a locked phone, a closed app, an already-open tab, a pending edit and a signed-out or expired session. After a natural timeout sign in as the same member, confirm the same device and send another test without enabling again. After explicit sign-out verify no subsequent test is delivered. Verify the intended account's inbox only after authentication. Check the badge after marking read and after disabling badges.
5. Test a second installation, explicit revocation, sign-out, account change and recovery. Confirm no new deliveries to a revoked installation. Measure actual scheduler and provider results separately from visible iPhone delivery. Remove the test resources after the pilot.
6. Before any production rollout, follow the backup, recovery, schema comparison and activation sequence in Phase D and obtain separate approval. Keep all three production flags off in this branch.
