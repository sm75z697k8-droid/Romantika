# Duet notification release audit

14 December 2026 · [Candidate c61f541](https://github.com/sm75z697k8-droid/Romantika/commit/c61f54173ed4682ae57fe57783413623824c969b)

**Hold production activation.** Delivery succeeded on the installed pilot. The main app lost the requested inbox destination in two local simulations of a tap after session expiry. The item remained private, unread and accessible through the bell. No production change was made during this audit.

## Reproducing the navigation issue

1. Sign in to the full app with a synthetic partner account, enable notifications and leave an existing app window on Home or Savings.
2. Create a partner contribution. Let the web session expire while keeping the device registered.
3. Simulate the foreground event and the service worker's fixed inbox message. Repeat with the message first. Complete sign-in with the same account.
4. Expect the private inbox to open once after successful authorization, without changing the read state or displaying private information before sign-in.

| Starting state | Observed result |
| --- | --- |
| Closed app, expired session | The fixed `/app#notifications` target survived sign-in. The inbox opened with the item unread. |
| Existing app, valid session | The inbox refreshed and showed the new reversal. |
| Existing app on Home, expired session, foreground first | Sign-in returned to the app without opening the inbox. The bell still showed the unread item. |
| Existing app on Savings, expired session, message first | Sign-in returned to Savings without opening the inbox. The bell still showed the unread item. |

The service worker posts an inbox request to an existing window. `useInboxLaunch` holds this request in component state. The session check in `App.tsx` uses the current route fragment for the login return URL. When the page navigates to login, the pending request is lost. A fresh launch already has the correct fragment.

A fix should carry only a single fixed inbox intent through the existing return allowlist. Recheck authorization after login. Do not store amounts, event identifiers or account data in the URL or browser storage. Preserve dismissal, unsaved edits and explicit navigation. Check both event orders, existing and closed windows, account changes and disabled notifications.

## Evidence

The local rehearsal exercised the built application and the packaged Worker with a disposable local D1 database, synthetic partner accounts and two separate simulated installations. The browser used the application login form, actual Worker session logic, device handlers, ledger and inbox. The identity provider, browser push APIs and push provider were simulated. No external push, password change or real transaction was sent by this rehearsal.

| Area | Result |
| --- | --- |
| Build | All 200 tests passed, zero skips. Type checking, Vite, the 220-package dependency audit and Wrangler packaging passed. [GitHub release checks](https://github.com/sm75z697k8-droid/Romantika/actions/runs/49286936534) also passed. |
| Privacy | No replay of the earlier contribution on opt-in. The sender could neither mark the recipient's event read nor revoke the recipient's installation. The recipient's amount stayed masked. |
| Two installations | Two eligible devices received one simulated encrypted send each on separate scheduler runs. A third run made no send. Returning to the same account kept the original device without subscribing again. |
| Identity changes | Switching accounts while sending was paused removed the old installation and cleared its badge. Only the other installation received the pending correction. A password recovery revoked the remaining registration before a new alert could send. |
| Financial accuracy | Replayed requests produced no extra entries. The synthetic ledger went from 101 to 2,088 sen, back to 101 after reversal, then to 351 after adding 250. Integrity and foreign key checks passed. |
| Navigation and badges | The cold launch and manual mark-all-read flow passed in English and Malay. Opening the inbox preserved unread status. Explicitly marking read cleared the simulated badge. The two existing-window cases above remain open. |
| Real iPhone | [Duet Test v6](https://github.com/sm75z697k8-droid/Romantika/blob/fcce7daf707a1266f5dc669f8868d20b2905eb0a/tools/duet-pilot/acceptance-v6.md) used one existing registration and one provider attempt. The tester confirmed receipt. The delivery invocation used 6.734 ms CPU. This single delivery does not establish worst-case performance. See the [queue benchmark](duet-free-queue.md). |

The browser rehearsal used a temporary diagnostic harness. Its extra scenarios are separate from the 200 automated repository tests. The compact iPhone pilot uses its own login. It cannot establish the behavior of the full app after a real iOS background transition.

## Production safeguards

- Read-only checks confirmed that Worker 77 served all traffic. All three notification switches were off. No production push schedule or push keys were present. Authentication, recovery, invitation email and financial features remained enabled.
- All 46 application schema objects matched migrations 001–010 after accounting for SQL whitespace. Only schema definitions were compared. Rehearsing migrations 011 and 012 locally added 14 objects and preserved all nine synthetic rows across the 15 pre-existing tables.
- The deployed version and database recovery bookmark were accessible. A fresh recovery point and before-and-after comparisons are still needed at any approved release. No production records were read for the rehearsal.
- Ongoing enrollment has no application expiry for a new subscription without a provider deadline. Device continuity also requires local proof. The installation cookie has a renewable 400-day lifetime. Missing proof, changed permissions, password recovery or provider invalidation may require enrollment again. The pilot cutoff is independent.

## Before release

Resolve the existing-window issue and repeat the affected scenarios. Verify actual iPhone background and closed-app taps with the full sign-in flow, permission denial, account changes, a second installation, large text and VoiceOver in isolation. Keep production off pending explicit approval, independent production credentials, a fresh recovery point and the [release checklist](duet-readiness.md). If sending is paused after enrollment, preserve schema-aware revocation. Do not restore older registrations or switch to a build without revocation controls.
