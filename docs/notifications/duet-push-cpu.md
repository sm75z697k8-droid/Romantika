# Web Push CPU comparison

15 December 2026 · Malaysia time (UTC+8)

Keep the one-attempt-per-minute setting. The candidate used 4.842 ms median CPU for a scheduled delivery, 23.8% below the baseline of 6.352 ms. All eight candidate deliveries completed below the [Workers Free 10 ms scheduled CPU limit](https://developers.cloudflare.com/workers/platform/limits/#cpu-time). This small sample supports an isolated device check. Production activation remains on hold.

## What changed

The Web Push transport now parses each subscription once per send. It uses native byte conversions where available and imports the intermediate HKDF key once for both derivations. Every message still has a fresh random salt, ephemeral key pair and independent signature. Session and subscription ciphertext keep the existing v1 format. No subscription key, credential or decrypted payload is cached across requests. There is no migration or change to registration lifetime, consent, queue order, retry policy or ledger arithmetic.

## Hosted comparison

Two scheduled-only Workers used separate empty D1 databases, synthetic two-member workspaces and disposable credentials. The baseline used revision `0fa8012`. Both ran the same release scheduler under the same compatibility date, one active test installation and eight preloaded RM1.00 contributions. The provider was a local function returning HTTP 201 after checking the destination and encrypted request shape. Signing, encryption, D1 work and queue maintenance ran normally. Neither benchmark could send real alerts.

On 14 December each measured UTC minute contained one scheduled invocation per version. The table pairs those CPU readings with the corresponding D1 acceptance records, converted to Malaysia time. All values are milliseconds of CPU per invocation.

| MYT | Baseline | Candidate |
| --- | ---: | ---: |
| 23:37 | 12.039 | 6.412 |
| 23:38 | 6.351 | 5.160 |
| 23:39 | 12.698 | 3.106 |
| 23:40 | 4.244 | 7.126 |
| 23:41 | 4.499 | 4.524 |
| 23:42 | 4.592 | 3.068 |
| 23:43 | 6.353 | 6.496 |
| 23:44 | 8.293 | 3.106 |
| Median | 6.352 | 4.842 |
| Maximum | 12.698 | 7.126 |
| Runs above 10 ms | 2 of 8 | 0 of 8 |

Each database recorded eight distinct accepted deliveries with one attempt each, eight inbox entries, no pending or discarded jobs and an exact balance of 800 sen. Each acceptance was 60 seconds after the preceding one. Both databases passed integrity and foreign key checks. Cloudflare reported success for all 16 measured invocations, including the two baseline readings above 10 ms.

The earlier iPhone test confirmed that the inbox opened after reauthentication and kept the original registration. Its 14.853 ms sending run included pilot checks and contact with a real provider. It is a different workload. The hosted test does not establish a worst-case time or guarantee delivery on a phone.

## Other checks and cleanup

- The local Worker runtime ran 12 alternating batches of 250 simulated sends per version after warm-up. Median elapsed time per send for vault access, key setup, signing, encryption and mock acceptance fell from 0.442 to 0.300 ms. This excludes D1 and network work.
- The packaged candidate read a registration encrypted by the previous version. With a simulated provider it handled session timeout, a 429 retry, 410 revocation, sign-out and exact balances. Separate two-device rehearsals completed seven distinct deliveries per version without duplicates.
- All 202 local tests passed. The production build and Wrangler dry run succeeded. Run `node --test tests/auth/push-runtime.test.mjs tests/auth/push.test.mjs` for the focused tests.
- Both temporary schedules were stopped and both benchmark Workers and D1 databases were removed. The main Worker retained all three disabled notification flags and no schedule. The two iPhone pilots stayed on their prior versions.

Before enabling production push, check this exact transport on an isolated iPhone with the real provider, including a fresh delivery after timeout and a canceled send after intentional sign-out. Recheck CPU and delivery outcomes, then follow the [release gates](duet-readiness.md) with separate approval.
