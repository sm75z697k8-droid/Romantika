# Duet Test version 5 · 14 December 2026

This acceptance record covers the isolated iPhone pilot only. The deployed source is [6915197](https://github.com/sm75z697k8-droid/Romantika/commit/691519794023af8283a462bd8830023713732a1c), which uses the same transport as [release candidate 3a5f07d](https://github.com/sm75z697k8-droid/Romantika/commit/3a5f07de687e92f138f1b49b89965c02e62ddb26). The Worker compatibility date was 2026-11-29 with no additional flags. The downloaded Worker bundle matched the tested SHA-256 digest `6e6b2bdd0043dc8d9e2fec9a93b27a9515f525e538a240d37c7fb70b92eeff96`.

## Evidence

- The isolated D1 rehearsal and all 16 focused push tests passed before rollout. The pilot kept its database, key bindings, access policy, one-minute schedule and existing expiry. The previous revocation stayed effective until explicit re-enrollment.
- The installed iPhone received the new test alert. The synthetic event was recorded 90 seconds after scheduling, at the configured due time. There was one inbox entry, one push job, one provider attempt and one acceptance. The tester confirmed receipt separately.
- Earlier iPhone checks on version 4 covered expiry with re-login, intentional sign-out, badge clearing after marking all read, and explicit device revocation with continued inbox access.
- The main Worker stayed on version 77 with all three notification switches disabled and no production schedule. No production records were used for testing.

## Measurements and release decision

Cloudflare reported one successful scheduled invocation in each minute from 18:02 through 18:07 MYT, with zero reported errors. The five runs without delivery used 5.935 to 13.607 ms CPU. The 18:07 run consumed 16.100 ms CPU and 3.176 seconds elapsed. These values came from the scheduled invocation metrics grouped by minute, matched to the recorded synthetic event. Elapsed time includes I/O and excludes the 90-second test delay. It does not establish the time at which the iPhone displayed the alert.

The measured invocation includes pilot bookkeeping, creating a synthetic contribution and processing the notification. It is a single sample. The [Workers Free limit for scheduled invocations](https://developers.cloudflare.com/workers/platform/limits/#cpu-time) is 10 ms. The usage model was standard with no custom user limits. The account's billing tier was not verified.

Keep production paused. Measure the scheduler separately from fixture creation, confirm the applicable CPU allowance, and follow the remaining [release checks](../../docs/notifications/duet-readiness.md) before any activation. The pilot ends on 16 December 2026 at 11:20 AM MYT.
