# Duet Test for iPhone

A temporary, isolated test of notifications from Duet commit `2af469809ec0219de19745a29216e37ae20c0dd9`. The install, access-code screen, test dashboard and session are pilot-specific. The inbox, preference and enrollment UI, service worker, D1 notification and contribution stores, registration handlers, Web Push transport and scheduled delivery runner come from the app. No Supabase, production login, real savings, or third-party assets. This pilot does not certify production login redirects or real partner separation.

## Build and verify

From the project root with frozen dependencies, run `node tools/duet-pilot/build.mjs` then `node tools/duet-pilot/check.mjs`. The output is a single ignored Worker bundle under dist-pilot. The test uses a temporary local D1 database, random throwaway credentials and a mock transport response. Its optional local browser mode expects a private pipe from a harness. Do not log access codes, private keys, cookies or subscription data.

## Isolated pilot configuration

Use only the dedicated test Worker named romantika-push-pilot. Never run the app's root deployment command for this bundle. The dedicated database is romantika-duet-pilot-2af4698. From empty, apply server migrations 001 through 009, then fixture.sql, then 010 through 012 and pilot.sql. Compare the preexisting schema and synthetic records and check foreign keys. No production database or shared secret should be present.

The Worker requires PILOT_ONLY=true, its exact HTTPS PILOT_ORIGIN, PILOT_END as an epoch second, an HTTPS PUSH_CONTACT, and only PILOT_DB for data. Supply independent secret bindings for the SHA-256 digest PILOT_ACCESS_HASH of a random 128-bit temporary code, PUSH_VAULT_KEY as 32 random hex-encoded bytes, and PUSH_VAPID_PRIVATE_JWK as a fresh P-256 private JWK. Use the existing compatibility date 2026-11-29 with fetch_redirect_error. The dedicated one-minute schedule is separate from the live app. Public pages and private endpoints use no-store. Only the synthetic partner can sign in. Access expires after 48 hours. No push is triggered by visiting, signing in or opening settings.

## Acceptance

Install from Safari on the Home Screen and open Duet Test. Use the temporary test code only. In Notification settings, save contributions and corrections, then enable this device and consent to notifications. Check Registered devices and Scheduler. Schedule the fixed sample contribution and lock the iPhone. A job becomes due after 90 seconds and runs on the next tick. Tap the generic notification to check the inbox and mark it read. Verify app badge, large text, VoiceOver, reduced motion, denial and dark mode. Repeat for a test reversal. The optional session expiry test keeps the installation lease active. Signing in again requires renewal. Try another test after revocation to check that there is no new push. The pilot supports up to 12 jobs with one pending at a time. No free-form recipients, amounts, destinations or messages.

The dashboard distinguishes provider acceptance from a user-confirmed alert. Verify real scheduler timing, runtime limits, background delivery and account changes separately before any live release. At expiry requests are refused and the next successful scheduled cleanup revokes sessions and erases active sealed subscriptions. Previously accepted OS alerts cannot be recalled. After acceptance or expiry, confirm cleanup and retire the pilot schedule, Worker, secrets and isolated test database. Expiry does not remove Cloudflare resources. Production gates and [release requirements](../../docs/notifications/phase-d.md) are unchanged.
