# Duet scheduled notifications on Workers Free

14 December 2026 · All times in Malaysia (UTC+8)

**Recommendation** — Keep the candidate at one push attempt per scheduled invocation. With a one-minute schedule this spreads a burst over several minutes while the inbox remains available in full. The four measured successful attempts took 6.194–6.830 ms of CPU. This is a small sample and one failed attempt has no CPU reading. Keep production delivery disabled pending a separately approved test with the real provider and an iPhone.

## Method

Two temporary, scheduled-only Cloudflare Workers used separate D1 databases, synthetic records and independent throwaway keys. Preview URLs and public subdomains were disabled. Both ran the application scheduler with compatibility date 2026-11-29. Contributions were seeded outside the measured handler. Subscription decryption, Web Push encryption and VAPID signing ran normally. An in-process provider checked the request and returned HTTP 201 or a deliberate 429. No phone received a push from this benchmark.

Cloudflare Workers analytics provided the CPU and elapsed time for each minute with one recorded invocation. The [Workers Free CPU limit](https://developers.cloudflare.com/workers/platform/limits/#cpu-time) is 10 ms per Cron Trigger. Elapsed time includes database waits. Neither value measures time to display an alert on a phone.

## Comparison before the one-job limit

The original scheduler (`3a5f07d`) and the batched scheduler (`3141bb0`) ran the same workloads. The first scheduled runs started after a provisioning delay, with seven due jobs each. All readings below are CPU milliseconds in time order, with one value per invocation.

| Time | Work per invocation | Original | Batched |
| --- | --- | ---: | ---: |
| 18:29 | Seven due jobs | 32.190 | 22.041 |
| 18:30–18:32 | One fresh job | 16.748, 8.912, 8.193 | 8.875, 9.417, 3.429 |
| 18:33–18:34 | Two devices | 8.181, 5.846 | 11.198, 4.984 |
| 18:35–18:36 | One previously queued retry | 3.864, 7.591 | 3.196, 3.590 |
| 18:37 | Idle | 2.567 | 2.890 |

Both versions produced 11 inbox entries and 16 accepted device deliveries. For the three fresh single jobs, median elapsed time fell from 1,578.391 to 741.390 ms. Median CPU changed little, from 8.912 to 8.875 ms. Batching alone still exceeded the CPU allowance with seven jobs and on one of the two-device runs.

## One attempt per invocation

Only the isolated candidate Worker changed for this test. Two more events each targeted two installations. Times below identify the scheduled runs. The stored job timestamps for the first pair were 60 seconds apart.

| Time | Event | Installation | Simulated provider result | CPU (ms) |
| --- | ---: | ---: | --- | ---: |
| 18:39 | 12 | 1 | Accepted | 6.830 |
| 18:40 | 12 | 2 | Accepted | 6.738 |
| 18:41 | 13 | 1 | Rate limited, retry after 60 seconds | Unavailable |
| 18:42 | 13 | 2 | Accepted | 6.803 |
| 18:43 | 13 | 1 | Retry accepted | 6.194 |
| 18:44–18:45 | — | — | Idle | 2.136, 0.692 |

The retry moved behind the already-due second installation. Cloudflare returned no CPU sample for 18:41. The stored attempt count and final state confirmed the retry. Across both stages the candidate database had 13 inbox entries, 20 distinct accepted device and event pairs and no duplicate or unfinished jobs. The synthetic totals matched the seeded amounts of 1,100 sen in the original database and 1,300 sen in the candidate. Both databases passed integrity and foreign key checks.

Local regression tests also checked that all three inbox entries were visible while delivery was backed up, equal-time events followed ledger order and a device revoked while waiting received no send. These checks exercise the application logic. Real provider timing, cold starts and large queues still need monitoring.

## Cleanup and release hold

The test schedules continued to invoke the time guards after the workload cutoffs. The guards stopped further queue processing. Both schedules were stopped, both temporary Workers and databases were removed, and their absence was verified. Production Worker 77 retained its disabled notification flags and no schedule. Duet Test v5 stayed unchanged.

For the next isolated trial, measure the capped scheduler with the real provider, check the inbox and lock screen separately, and confirm that revocation prevents a pending send. Keep the [release checks](duet-readiness.md) in place. This report authorizes no deployment, migration or production activation.
