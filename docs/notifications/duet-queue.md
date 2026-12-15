# Duet queue delivery trial

15 December 2026 · Workers Free · isolated synthetic data

The candidate is off by default. No production queue, migration, billing change or device enrollment is part of this branch.

## How delivery works

After a committed contribution or reversal and inbox capture, the request schedules a generic wake using waitUntil. The only message contents are a versioned constant and optionally a bounded count for follow-up work. No user, device, subscription, amount or event identifier enters the queue. The database remains authoritative for eligibility and attempt counts.

Each consumer invocation can claim one job. The existing lease and eligibility checks protect against concurrent duplicates and revoked registrations. After finishing, a wake can start up to three more immediate runs if other deliveries are due. The per-minute recovery handler reconciles missed events and sends one wake only when work is due. Provider backoff is stored before publishing a delayed wake. Early or duplicate messages must pass the same deadline and consent checks. A crash after provider acceptance but before database completion can still cause a repeat alert.

## Test setup

Use a separate private test Worker and disposable D1 with synthetic data and keys. Bind PUSH_QUEUE as a producer and the same queue as consumer with batch size 1, concurrency 1, 1 second batch timeout and 3 infrastructure retries. Set PUSH_QUEUE_NAME to that queue's exact name. PUSH_QUEUE_ENABLED must be true alongside the existing authorization, notification, schema and push gates. Leave production configuration untouched. Turning the queue flag off alone restores the scheduled sender when push is enabled. Disable PUSH_ENABLED to pause both paths.

Run npm run build and a Wrangler deployment dry run. The five added tests cover duplicate signals and replay, a failed publish after commit, source and consent checks, bounded draining and a delayed retry after idle session expiry. All 213 tests passed locally, the audit found no known vulnerabilities in 220 packages and Worker packaging passed.

## Hosted comparison

Each run used twelve new RM1 contributions, two synthetic devices with expired idle sessions, disposable signing keys and a private simulated provider. The bundled consumer had its network transport replaced by a service binding. The mock checked request shape, counted opaque tags and returned HTTP 429 on the first request in each run with Retry-After of 60 seconds. Other requests received HTTP 201. Initial signals were injected directly into the queue. The contribution handler was exercised locally. Times measure mock receipt, excluding time before the first request and any real iPhone delivery.

| Trial | Initial signals | Time to first attempt for all 24 jobs | Time to accept all 24 | Recovery |
| --- | ---: | ---: | ---: | --- |
| Queue with scheduled recovery only | 6 | 25 s | 196 s | Manual wake after the new schedule failed to pick up the due retry during observation |
| Queue with delayed retries | 12 | 30 s | 70 s | Automatic delayed message, with the schedule disabled |

The first schedule was newly created. The cause of the delay is unconfirmed. The second trial used one wake per event and completed with the same tag on its retry. The runs used different initial signal counts and cannot establish a speedup. Across both runs there were 48 distinct accepted tags on 50 attempts, 24 unread entries, zero duplicate acceptances and zero pending jobs. The RM1,670 opening amount plus RM24 in contributions gave RM1,694. The database quick check passed and the foreign key check returned no violations.

Cloudflare reported 36 successful invocations and 25 provider subrequests in the revised trial window (03:52:54–03:54:35 UTC). Median CPU was 3.768 ms and p99 was 11.505 ms across that window, including wakes without sends. The first trial's initial 24 requests had a 10.684 ms p99. These are small samples. The [Queues limits](https://developers.cloudflare.com/queues/platform/limits/) discuss consumer defaults and shared Worker limits. The [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) give a 10 ms Free allowance for HTTP and cron. Treat 10 ms as a conservative engineering target for this trial. A measurement above it does not establish a consumer failure.

Keep production push paused. Validate scheduled recovery after propagation, test more cold starts and confirm the effective free consumer allowance before considering activation. No production deployment or additional iPhone acceptance is included.
