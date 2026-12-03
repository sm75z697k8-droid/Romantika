# Financial deployment and recovery procedure

## Before activation
- Verify the exact release SHA and all regression checks. Verify production binding and schema; never point test fixtures at production.
- Obtain a D1 Time Travel bookmark immediately before applying the reviewed additive 008_finance.sql migration. Retain it in a private operational record, not this repository. Verify the configured retention window in Cloudflare. A bookmark is not a portable long-term backup.
- Apply once, with FINANCE_ENABLED off. Compare existing schema and durable row counts before and after; verify all new tables, indexes and triggers, empty ledger, foreign key check. No synthetic rows in production.
- Only deploy the enabled release after verification. If deployment fails, leave finance disabled and retain the additive schema; do not drop financial tables or restore over newer records.

## Recovery
- Freeze writes and disable finance first. Preserve current recovery point before any destructive action. Full D1 Time Travel restore affects the whole database, including auth, and can revive revoked sessions; the isolated rehearsal demonstrated this. Never restore production merely to test.
- For a genuine full recovery, separately approve a maintenance window, block application/auth access before restoring, ensure post-bookmark changes are reconciled, revoke all restored sessions and invalidate restored pending credentials/invitations/recovery claims as appropriate, review allowlist/membership and provider identity, verify integrity, then reopen only after explicit approval. Do not expose recovered session material.
- The encrypted v2 SQLite rehearsal validates durable account, event and target revision ordering and excludes sessions/credentials. This is an offline synthetic test, not a scheduled production export or an independent production backup. Set up a secure off-site encrypted export and key custody before expanding financial write scope. Do not store backups or secrets in GitHub.
- Production Time Travel availability and isolated restoration are verified separately from real-world account acceptance.

## Rollout
Initial owner setup and target management only; no additional transaction actions. The existing server membership/session checks remain enforced for every request. A real partner account must be connected and its authorization/synchronization tested before declaring full couple readiness. Do not create dummy records in the real workspace.

## V0.10.1.3 lifecycle recovery
009_finance_management.sql adds immutable account changes and a managed account view without rewriting existing account, goal or event rows. V3 encrypted synthetic snapshots preserve change order and event watermarks and regenerate audited correction events during isolated restore; v1/v2 remain readable. Cloud D1 Time Travel rehearsal retained three lifecycle changes, four ledger events and the original target after a synthetic target alteration. Initial setup reset requires one active shared wedding account with opening-only history; archive requires zero balance; restoration requires no active shared wedding account and restores zero. No independent production export has been implemented.
