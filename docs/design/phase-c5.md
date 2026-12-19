# C5 — The First Look / V0.10.2.8 release candidate

## Release hold

This branch prepares the completed UI/UX refinements (A, B, C1–C4.4). It does not authorize an immediate production deployment. Current main is 90a85d761ed2dd55b850f1179779cca9d7f15487. Release identity is 0.10.2+patch.8 (display V0.10.2.8); no dependency upgrade. Build and test the exact candidate, including Worker dry-run packaging, before explicitly approving release. Existing Cloudflare Workers Builds trigger executes npm run build then npx wrangler deploy; merging into a watched branch or starting a build may deploy. Do not merge or trigger a production build during preparation.

## Read-only production audit — 11 December 2026

Cloudflare Worker romantika: version 71 receives 100% traffic, deployed 2026-12-09T17:14:46.850174Z (10 December 01:14 MYT). Previous successful build metadata identifies Git commit aa57a855ff5c24b24431d4247ec5d72b25ba8987 (V0.10.2.7). Source-tree comparison with C4.4 confirms server/, migrations, wrangler.jsonc, dependencies and PWA assets are unchanged. No database migration needed. D1 schema inventory confirms existing auth, workspace, finance, account-management and attribution tables and triggers. Notification/push schema absent as expected. Metadata-only schema query wrote zero rows; current recovery bookmark available. Do not publish bookmark values, personal records or secret material in this public repository.

Worker active version and settings retain AUTH_ENABLED, RECOVERY_ENABLED, ACTIVATION_ENABLED, FINANCE_ENABLED, CONTRIBUTIONS_ENABLED and INVITATION_EMAIL_ENABLED true; NOTIFICATIONS_ENABLED, PUSH_ENABLED and PUSH_SCHEMA_READY false. No schedules. Same AUTH_DB binding, existing secret binding names and compatibility date. Keep keep_vars=true to preserve dashboard-only invitation email flag. Secret presence does not prove validity; do not rotate or reveal credentials. No preview with production bindings. Public HTTP checks could not be independently performed from the available web tool; verify after release through browser and authorized read-only smoke tests.

## Release and rollback procedure

1. Verify exact candidate CI, dry-run package, unchanged server/schema/lock/config, and active version 71 with current flags. Capture a fresh D1 recovery bookmark in a private record immediately before release. Do not run migrations, restore D1, modify triggers, or enable notification delivery.
2. After explicit approval, use the existing Cloudflare build trigger for the exact tested commit (not a moving branch). Confirm build commands and expected Git source, record resulting version/deployment IDs, verify 100% traffic, unchanged binding/flags/schedules. Do not retry ambiguous builds without checking their outcome.
3. Verify public login, auth status, manifest, icons and no-store authenticated routes; confirm anonymous requests cannot retrieve private data. Verify More displays V0.10.2.8 on an authorized iPhone. No live financial writes for smoke testing.
4. Rollback target: Worker version 71 / ac916c0f-46c8-4975-91b9-befdc28228a5. Verified that this exact active version exists and has the expected binding/flag configuration. Cloudflare dashboard > Workers & Pages > romantika > Deployments > select prior version > rollback; or authorized Wrangler rollback with this exact version ID. Rollback restores code/assets/config version, not D1 data. Do not use database restoration for a UI regression. This is a verified available target, not a performed production rollback rehearsal. If account access, privacy, wrong flags, asset loading or critical UI behavior fails, stop and roll back; recheck deployment and live flags. Preserve release candidate for investigation. See https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/.
5. Keep notification Phase D/D.1 on separate hold. No notification credentials, cron or migrations.

## Physical iPhone acceptance (after controlled deployment)

Use Safari at https://romantika.4b9fgkmtpy.workers.dev/app, sign in normally; check More footer version. If already installed, close and reopen the PWA online; do not clear website data or uninstall as the first troubleshooting step. To install: Safari Share > Add to Home Screen > Add (Open as Web App if offered). Check both Safari and standalone. PWA uses network-authorized pages, not offline private cache.

Read-only acceptance checklist (record Pass/Fail/Not tested; redact private screenshots):
- Correct version, sign-in and protected route; no notification bell or permission prompts.
- Personalized greeting, real saved wedding date and relationship dates; compare with More without changing data.
- Fund balance and contributions match existing records; hide/reveal in both screens; no layout jump or amount leak.
- Record contribution / history and milestone settings open, then cancel without saving. Test close, swipe, rapid reopen, back and focus return; avoid actual payment/contribution or production date edits.
- Dock/scroll clearance, portrait and landscape, real fonts, long labels, both appearances, English/Malay (restore preferred locale after any intentional setting save).
- VoiceOver headings and controls, larger text, Reduce Motion, hardware Tab if available. Test native keyboard without saving.
- Background/foreground, online recovery after a brief offline period; no invented offline balances. Sign out only if credentials/recovery are available; verify sign-in returns.
- Record device/OS/browser/PWA mode, version, pass/fail and observations. Roll back critical regressions before proceeding to new feature development.

Prior C4.4 checklist completion in chat is not evidence of the new build on the physical device. No claim of production device acceptance or measured production performance.
