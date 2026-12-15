# Scheduled Web Push reliability

15 December 2026 · Malaysia time (UTC+8)

**Keep production delivery paused.** The candidate claims queued work more efficiently when scheduled runs overlap. The CPU measurements still do not demonstrate consistent operation below the [Workers Free 10 ms allowance](https://developers.cloudflare.com/workers/platform/limits/#cpu-time). The production release and isolated iPhone pilots were left unchanged.

## Candidate

The comparison starts from `bacd789`. For a scheduled run, the oldest due job is now chosen, leased for 60 seconds and checked for eligibility in the same D1 transaction that reconciles missed events and maintains the queue. The usual send takes two database trips instead of three. Idle runs still use one trip and skip key setup. One invocation can attempt at most one delivery.

The checks on account, workspace, membership, consent, read status, event age, device expiry and the registration watermark still apply. If the clock changes during the initial batch or key setup, the sender verifies the claim again. It refuses to start a send after the lease expires. Invalid key configuration releases only the matching claim and restores its attempt count. A stale response, including HTTP 410, cannot complete a newer lease or revoke that lease's device. Custom openers retain a separate claim after their asynchronous work. No changes to the ledger, database schema, service worker, ciphertext format or device lifetime are required.

This improves handling of contention and stale results. If a provider accepts a message and the Worker stops before persisting acceptance, a later retry may still occur. The retry keeps the original topic and notification tag. A notification can therefore arrive more than once.

## Cloudflare comparison

Two isolated Workers ran once per minute, with identical synthetic workspaces, independent disposable keys and separate D1 databases. Each had two devices with expired idle sessions and four contributions of 100 sen. A third private Worker emulated the push service through a service binding. It checked the encrypted request shape and counted tags separately for each version. The first attempt for the same chosen tag returned HTTP 429 with a 60-second retry request. The remaining attempts returned HTTP 201. Neither queue had a route to a real push provider.

Cloudflare reported CPU by UTC minute. The table pairs attempts in each queue's run order and displays time in Malaysia. Only one invocation with a provider subrequest contributes to each reading. The schedules started at different offsets. CPU is distinct from queue delay, database waits and when an iPhone displays an alert.

| Attempt | Baseline MYT | Baseline CPU (ms) | Candidate MYT | Candidate CPU (ms) |
| --- | --- | ---: | --- | ---: |
| 1 · Rate limited | 08:13 | 11.788 | 08:12 | 6.590 |
| 2 · Accepted | 08:14 | 6.105 | 08:13 | 2.637 |
| 3 · Accepted | 08:15 | 6.821 | 08:14 | 6.139 |
| 4 · Accepted | 08:16 | 8.735 | 08:15 | 16.775 |
| 5 · Accepted | 08:17 | Unavailable | 08:16 | 3.744 |
| 6 · Accepted | 08:18 | 5.029 | 08:17 | 3.646 |
| 7 · Accepted | 08:19 | 5.914 | 08:18 | 3.408 |
| 8 · Accepted | 08:20 | 4.733 | 08:19 | 6.142 |
| 9 · Retry accepted | 08:21 | 5.552 | 08:20 | 5.161 |

Both versions completed all eight deliveries on nine attempts. Four inbox entries remained unread per test workspace. Each test balance was exactly 400 sen. No duplicate acceptance, discarded job, integrity error, foreign key violation or pending job was observed. The provider confirmed matching attempt counts for all eight unique tags in each test.

The median of the available CPU readings was 6.010 ms for the baseline and 5.161 ms for the candidate. The highest recorded values were 11.788 and 16.775 ms respectively. Both versions had one observed run above 10 ms. Cloudflare reported success on both of those runs. The baseline's 08:17 CPU sample was unavailable even when queried separately. The database confirmed acceptance during that minute. The medians therefore cover eight and nine observations respectively. The lower observed median does not establish a reliable improvement in CPU usage.

These are small samples under varying host load. The prior [transport-only comparison](duet-push-cpu.md) used an in-process provider stub. The live Duet Check sender also has extra pilot consent restrictions. Treat these as separate workloads.

## Reliability checks

- All 208 local regression tests passed. The dependency audit, build and Wrangler packaging dry run succeeded. The added tests cover concurrent claims, backoff, invalid sender setup, expiry, revocation during a slow claim and a stale 410.
- The packaged candidate accepted a registration encrypted by the previous version, handled a 429 retry, removed a 410 subscription, honored sign-out and preserved the expected 400 sen balance in an isolated test.
- The local Worker runtime also ran a separate 100-event, two-device workload with four simultaneous invocations. The mock deliberately returned a mix of 408, 429, 503, 400 and 201 responses. Every round invoked the scheduler once per remaining delivery, four at a time. The simulation advanced retry deadlines between rounds to test terminal outcomes. Independent clock-based tests verified real backoff rules.
- An initial six-round cutoff stopped the baseline with only 191 distinct tags seen by the mock. Allowing pending work to drain reproduced identical results in three complete comparisons. The baseline needed 11 rounds and the candidate needed 5. Each produced 181 accepted jobs, 19 deliberate terminal failures, 273 total attempts, zero outstanding jobs, 100 inbox records and a balance of 10,000 sen. Per-event and device outcomes matched. The accelerated rounds measure handling of competing requests. They exclude network delivery to an iPhone.

## Verification and release

Run `node --test tests/auth/push.test.mjs tests/auth/push-runtime.test.mjs` for the focused checks. Run `npm run build` and the Wrangler deployment dry run for the full candidate. Use a disposable database and a private provider for hosted testing. Keep the [production release gates](duet-readiness.md) in place. A future activation requires separate approval and a verified recovery point.

After confirming final state, both schedules were stopped. The two test senders, private mock, two queue databases and mock receipt database were removed. The release branch has no production deployment trigger.
