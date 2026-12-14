# Duet Test v6 · iPhone delivery check

14 December 2026 · Malaysia time (UTC+8)

**Passed for one existing installation.** The tester confirmed receipt on the iPhone. The provider accepted the alert on the first attempt. The device registration predated the v6 rollout and remained active afterward. The test produced one inbox entry and one accepted device delivery, with no retry, duplicate job or pending delivery.

## Timeline

| Time | Observed event |
| --- | --- |
| 20:40:49 | Duet Test v6 deployed to the isolated Worker. |
| 20:45:17 | The tester scheduled a synthetic RM1.00 contribution. |
| 20:46:47 | The 90-second delay ended. |
| 20:47:39 | The next scheduled run recorded the synthetic contribution and inbox entry. |
| 20:48:40 | The delivery run claimed the job. The provider accepted the encrypted push. |

The 3 minutes 23 seconds from scheduling to the start of the send include the pilot delay and two scheduled runs. The exact time iOS displayed the alert was not measured. The main application does not schedule synthetic contributions.

## Cloudflare measurements

Worker analytics reported one successful scheduled invocation per minute from 20:41 through 20:50, with zero reported errors. The times below refer to individual invocations.

| Work | CPU (ms) | Elapsed (ms) |
| --- | ---: | ---: |
| Sample creation at 20:47 | 8.293 | 1,348.119 |
| Push delivery at 20:48 | 6.734 | 1,849.175 |

Both readings were below the [Workers Free limit of 10 ms per Cron Trigger](https://developers.cloudflare.com/workers/platform/limits/#cpu-time). The other eight runs used 2.623–7.017 ms CPU. Delivery includes pilot health checks. Version 5 combined sample creation and sending in one invocation, so its CPU reading is not directly comparable. This single real send does not establish a worst-case bound. See the [isolated queue benchmark](../../docs/notifications/duet-free-queue.md) for retry and backlog results.

## Scope and safeguards

- [Pilot source](https://github.com/sm75z697k8-droid/Romantika/commit/89743fd099473bce955e2513ee6b9cf8d56dc4e8) uses the [release candidate](https://github.com/sm75z697k8-droid/Romantika/commit/c61f54173ed4682ae57fe57783413623824c969b) delivery runner with one attempt per invocation. The deployed module matched the tested SHA-256 digest `a1d3dcddfa9af9c8d9fed3283767ac3fb127b867a0030f3119033faa602f2f66`.
- All 200 application tests passed with no skips. The local pilot rehearsal verified the split runs, backlog, revocation between runs and expiry cleanup. Browser simulations covered registration, re-login and explicit sign-out. The live pilot rejected signed-out status and device requests. Its database passed integrity and foreign key checks.
- The isolated pilot retains its fixed cutoff of 16 December 2026 at 11:20 AM MYT. Follow the [cleanup procedure](README.md) after testing. Production Worker 77 remained unchanged, with all three notification flags off and no schedule.
- Keep production paused. Real partner separation, the full application login and inbox handoff, and the remaining [release checks](../../docs/notifications/duet-readiness.md) require separate verification and approval.
