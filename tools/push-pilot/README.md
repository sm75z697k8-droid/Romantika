# The First Heartbeat — isolated Web Push pilot

This temporary pilot reuses the release candidate's actual contribution store, notification store/handler, device store/handler, encrypted Web Push transport, delivery runner and service worker. Its compact UI and synthetic authentication are pilot-specific, not a full production-app acceptance test.

## Isolation and configuration
- Dedicated Worker: romantika-push-pilot. Dedicated D1: romantika-push-pilot-v0103. No production database, Supabase configuration, real accounts, real financial records or production credentials.
- Worker bindings: PILOT_DB, PILOT_ONLY=true, PILOT_ORIGIN, PILOT_END, PUSH_CONTACT and three secret_text bindings PILOT_ACCESS_HASH, PUSH_VAULT_KEY, PUSH_VAPID_PRIVATE_JWK. Generate independent cryptographic random values directly in the provisioning context. Never commit or log secret values, access codes or subscription endpoints.
- Compatibility date 2026-11-29; explicit fetch_redirect_error flag required for the existing strict no-redirect transport. Review and set this on production before enabling push.
- Apply canonical migrations 001–012 to the empty pilot DB. Seed exactly pilot-owner and pilot-partner, pilot-space, synthetic shared wedding account with 64 lowercase a characters as its ID, zero ledger events. Add pilot_jobs (maximum 12 jobs, one queued job at a time) and pilot_health. No authentic upstream login; temporary high-entropy code validated by a server-side hash and rate limited. Device enrollment still uses the real handler and consent.
- Only the pilot has a UTC * * * * * cron. Each queue request records a fixed synthetic RM1.00 contribution after at least 90 seconds via the real contribution store and a per-job idempotency key. Device secrets are encrypted. No custom notification recipients, messages or amounts.
- Worker rejects access after 48 hours and the scheduler erases active encrypted subscription credentials after expiry; remove the pilot schedule, Worker and dedicated D1 after acceptance/expiry. Do not delete any production resource.

## Acceptance
1. Install in Safari Add to Home Screen (Open as Web App if offered); open Romantika Pilot. Enter temporary code (never real password).
2. Verify schedule status ok and last tick recent. Tap Enable test notifications and grant iOS permission. Expect registered devices 1 and contribution alerts On.
3. Queue delayed test, lock iPhone. Confirm actual generic notification and optional badge. After scheduled delivery, open pilot, refresh, confirm provider accepted plus unread count, mark read, check badge clears.
4. Queue and expire web session; lock. Confirm notification despite web-session expiry. Re-login to verify old enrollment revoked; enroll again if needed.
5. Revoke all pilot devices on server (leaves local permission/subscription for negative test). Queue another contribution. Confirm no further push and recorded event with no eligible delivery. Test sign-out and permission denied separately. Previously accepted/queued OS notifications can arrive after revocation; distinguish those from new test events.
6. Check real provider response, scheduled runtime and CPU limit before production provisioning/activation. An accepted status alone does not prove screen delivery.

Production notifications, push and schema flags remain false. Live Apple acceptance is not automated by this setup. No production migration, secret provisioning or schedule in this phase. Review the temporary pilot code and cleanup plan before production activation.
