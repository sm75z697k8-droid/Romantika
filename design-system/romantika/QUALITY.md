# Quality gate and verification matrix

Before each UI release, read MASTER, component inventory, accessibility standards and relevant approved phase docs. Review the skill's local references; run narrowly scoped searches in isolated read-only mode when helpful. Record exact commit, changed components, synthetic data used, test outcomes, screenshots only with synthetic data, and remaining limitations. No new production dependencies or writes for documentation work.

| Gate | Evidence required |
|---|---|
| Scope | Approved change, component diff, existing token reuse, no unrelated refactor; no app/data changes in Phase B. |
| Automated checks | Frozen bun lock, dependency audit, npm test, TypeScript, Vite build via existing release workflow. |
| Browser fixtures | Existing content-reveal, contribution, notification and simple-savings browser tests where Chrome is available; distinguish actual passes from skips; synthetic scenarios only. |
| Responsive | 320,375,390,430,768,1024,1440 CSS px; small phone, large phone, tablet, desktop, landscape, on-screen keyboard, no clipped actions/labels; screenshots or explicit measured checks. |
| Theme and localization | Pearl/Midnight/System, English/Malay, long names/amounts, date formats, no fixed-width clipping. |
| Accessibility | Measured contrast, keyboard focus order/return, VoiceOver, zoom/reflow, reduced motion, target size, non-color state cues, semantic form errors. |
| Interaction | Fast tab changes, open/close interruptions, escape/back/scroll restoration, busy state, unsaved guard, error/retry, offline/expiry. |
| Finance and privacy | Synthetic zero/absent/large values, achieved goals, masked/unmasked geometry and DOM, partner separation, corrections and transfers; no leakage in network/cache/notifications. |
| Security | Existing authorization, session recovery, invite, no-store data and ledger tests; never expose credentials or change flags. |
| Real iPhone | Safari + installed PWA, device safe areas, VoiceOver, keyboard and reduced motion; only with user participation. Explicitly report untested. |
| Release | Review checks and diff; authorized merge only; deployment smoke check if an app release is actually made. No visual implementation before approval. |

Notification Phase D/D.1 remains independent: do not apply migrations, enable flags, provision or rotate credentials, send push, or treat browser mocks as Apple delivery acceptance. Real partner acceptance also remains independent. No fake functionality. Document skipped checks and blockers.

## Phase B status
Source review of tokens, layout, components and interactions plus selected solid contrast calculations. This is not a rendered visual audit, accessibility conformance claim or device acceptance test. Phase A smoke tested skill commands; Phase B uses references without replacing generated tokens. No application source, dependencies, version, flags, database or live deployment changed. CI regression and docs-only diff verification should be recorded at PR review.
