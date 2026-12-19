# V0.10.2.11 — Every Penny, Together / S4 release gate

## Release hold
Based on exact live V0.10.2.10 revision 7a1b15591df31f58a83ff706e2acc311fbabd940. S3 baseline 30ee3a7ccffb440b60543ec90161a3dc15cb1db7 verified 185/185. Draft PR #42, feat/every-penny-together. Release version 0.10.2+patch.11. No merge to production-watched main or deploy without explicit approval.

## Audit and scope
S1 measured balance card 194.39→184.59px at 350px content width, normal text, Pearl, fallback fonts; 1920 browser layout scenarios. S2 measured ordinary activity section 123.34→110.39px, row 60.92→54.39px; 200 scenarios, reconstructed baseline. S3 expanded accounts panel 218.78→198.58px, collapsed header 48→58px (count now visible); 240 scenarios, reconstructed baseline. These are fixture measurements, not physical-device measurements. S4 replaces generic Savings overview/management placeholders with neutral goal, activity and collapsed-account geometry; initial account count, history length and goal configuration are unknown, so exact total loading height cannot be guaranteed. No fake financial data or clickable loading controls. Existing Home skeletons and motion unchanged. Integrated synthetic browser checks cover delayed summary/management requests, superseded snapshots, privacy while loading, stale/retry and denied/recovery behavior. Existing account mutation and conflict tests retained. No new successful production mutations. No new production dependency, endpoint, timer, request or migration. Build packaging and source comparison are not actual iPhone performance/CLS/Lighthouse or WCAG certification.

## Production read-only preflight (11 December 2026)
Worker 74 / d9bf8f32-db8b-4deb-a2cb-e3b114773809 at 100% traffic. Successful Cloudflare build f39a7073-c3ca-4993-9156-40fa899b3181 maps to deployed baseline above. Binding metadata matches live settings; authentication, activation, recovery, finance, contributions, invitation email enabled; NOTIFICATIONS_ENABLED, PUSH_ENABLED, PUSH_SCHEMA_READY false; no schedules. D1 recovery bookmark available, foreign_key_check zero violations/zero writes. Secret presence does not verify secret contents. Refresh private bookmark just before approved deployment; do not publish it. No rollback rehearsal or database restore performed.

## Release and rollback
1. Require separate approval for exact final CI-passing commit. Reconfirm active Worker 74, build trigger and no concurrent build, recovery bookmark, bindings/flags and database integrity. Main watched by Cloudflare Builds; do not merge automatically. Existing Python preflight/build command and wrangler deploy retained.
2. Trigger exact verified branch revision through existing Cloudflare build. Require exact GitHub CI success (Cloudflare lacks Chromium). Verify build outcome, active revision/version/traffic and binding metadata. Verify auth readiness, anonymous sign-in, protected profile/finance denial, push disabled, PWA manifest when accessible. No financial writes for smoke tests.
3. Critical failure: restore Worker 74 via Workers & Pages > romantika > Deployments > previous version > rollback to d9bf8f32-db8b-4deb-a2cb-e3b114773809; verify active traffic, binding metadata, auth readiness and flags. Worker rollback is not a database restore. Never restore D1 automatically.
4. Reconcile main only under separately controlled plan after acceptance.

## Physical iPhone acceptance (after approved deployment)
Open https://romantika.4b9fgkmtpy.workers.dev/app, sign in, More footer V0.10.2.11. Test Safari and installed Home Screen app separately, Pearl/Midnight and English/Malay. Do not clear site data or uninstall initially. Prefer read-only inspection or authorized synthetic workspace.
- [ ] Correct version, sign-in, no notification prompt.
- [ ] Balance card and six-dot mask; identical card geometry, no private account/target/activity visible when masked.
- [ ] Target unset/configured presentation and exact progress; open/cancel editor without changing real target.
- [ ] Malaysia date/time, signed event types and actor labels; no fake transfers or withdrawals.
- [ ] Expand accounts and archive; count, exact balance, archive dates; open detail and back restores focus/scroll.
- [ ] Verify disabled eligibility controls; cancel editor and contribution sheet without saving.
- [ ] Initial skeletons, refresh, offline/stale and recovery; observe real transitions and responsiveness.
- [ ] VoiceOver, larger text, Reduce Motion, native keyboard, portrait/landscape, safe areas and dock unchanged.
- [ ] Home refinements intact; report any regressions with redacted screenshots.
- [ ] Confirm notification hold and rollback availability.
Record pass/fail/not tested for each mode. Real fonts, native Safari/PWA and performance require user acceptance; no claim of completion from synthetic browser tests.
