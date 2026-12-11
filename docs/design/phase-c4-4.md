# C4.4 — A Beautiful Tomorrow

Approved scope: final integrated Home quality gate; fix verified defects only. Baseline dfa3b1cce7a8208740d84d79d87fb15d7f8b67b6. Preserve greeting, countdown, milestones, compact fund/contributions, contextual actions, privacy, brand tokens, dock, authentication, data, and disabled notification flags.

## Audit and evidence

- Baseline PR run 48701904465 (c4cbf9d5a42bfb6b554d3169e62eb1e7ba9b062d): 175 existing tests passed, new integration test failed. A synthetic wedding date preceding the anniversary produced countdown "past" and timeline "unavailable". Native Tab-key traversal measured focused controls obscured by the dock at 320×568 and 844×390 in both languages/themes, including 200% root text scale. For example at 320×568 EN 100%, date action bounds 490.73–534.73px overlapped dock beginning at 492px, and its center hit the overlay instead of the action. Delayed-response synchronization and privacy checks passed.
- Fix: use the same pure weddingCountdown validation in both wedding views; reject valid calendar date pairs with contradictory chronology, regardless of whether the anniversary itself is in the future. Retain independently valid planned dates when the anniversary is missing/malformed, and all original null/today/past/future semantics. No inferred marriage, schema or write changes.
- Fix: Home-only focus capture checks keyboard-visible focus after native scroll in requestAnimationFrame. Scroll minimally and instantly only if the focused element is obscured by sticky header, dock or scrim; ignore pointer focus, disconnected/stale targets and native dialogs. No tab reordering, CSS/layout changes or animation changes. Extremely short viewports may not fit a whole control; prioritize its top when needed.
- Visual review: no evidence justifying more typography, spacing, palette or component redesign. Selected existing solid token contrast pairs: light surface muted 6.10:1, accent 13.52:1; dark surface muted 7.22:1, accent 9.99:1; greeting background muted light 5.57:1/dark 8.57:1; fund purple endpoint muted 6.25:1/foreground 9.03:1. These are calculated WCAG contrast ratios for selected pairs, not a complete accessibility certification.
- Performance review: same shared minute clock, existing API paths, no dependency or persistent data additions. Privacy toggle did not issue profile or finance reads in the integration fixture. Focus measurement only on keyboard focus, not continuous scrolling. Existing loading/geometry/motion tests preserved. No measured production latency, Lighthouse, field CLS/LCP or iPhone performance claims.
- UI/UX Pro Max isolated read-only queries for focus not obscured, orientation and layout shift. Focus guidance directly relevant; other top matches indirect (autofill/font loading), so use the pinned quick-reference orientation/reflow/layout-shift rules and approved design system. No generated design persistence.

## Automated verification

Candidate 3bba186e3c120e382ed0c3b1ea73b14eb080c694, GitHub Actions run 48702161491: 177 tests passed, zero failed/skipped; frozen dependencies, audit of 220 packages with zero detected vulnerabilities, TypeScript and production build passed. New native keyboard test runs actual App in real-clock Chromium via DevTools, not dispatched fake Tab events. 224 Tab checks = 2 locales × 4 viewport sizes (320×568,390×844,844×390,1440×800) × 2 root text scales × 2 themes × 7 Home controls. Verifies full control bounds between header and dock, center hit test, focus-visible state, no horizontal overflow and no duplicate stops. Synthetic interrupted profile read + persisted pageshow rejects older snapshot, failure removes Home, explicit retry recovers verified data, finance denial removes private figures; mask preserves dates and does not fetch; no writes. Shared chronology unit cases and all existing 224 C4.3 layout, 336 C4.2 and 280 C4.1 browser combinations, C2/C3 tests remain. Browser uses fallback fonts and emulated viewport/preferences; no physical Apple-device claim.

## Physical iPhone acceptance — still required

Use an approved deployment and authorized test workspace (synthetic data preferred). No credentials, financial screenshots or private records in public issues. Check both Safari and Add to Home Screen installation, portrait and landscape, small and large system text, both languages and appearances:
- [ ] Header, safe areas, dock and final scroll clearance; no clipped long names, dates or amounts.
- [ ] Real typography/loaded fonts, card rhythm, no visible jump during loading or mask/reveal.
- [ ] VoiceOver heading/list semantics, named actions, reading order, rotor and focus restoration; hardware keyboard Tab/Shift-Tab where available.
- [ ] Native contribution editor keyboard, swipe/close/unsaved guard, privacy removal and focus return; no actual financial write required.
- [ ] Saved dates/settings round trip with synthetic records, native date picker, countdown/timeline agreement, foreground refresh and secure recovery.
- [ ] Real reduced-motion preference, appearance switching, navigation, offline/online restoration and installed PWA behavior.
- [ ] Observe real-device responsiveness, load and scroll; investigate measured issues rather than assuming desktop performance.
- [ ] Verify deployed commit/version and flags before acceptance. No deployment performed here.

Notification Phase D/D.1 and real partner invitation acceptance remain separate. Do not provision credentials, send push, apply production migrations or enable flags. No production records changed. Completion of C4 code/automated verification is not completion of physical-device or live deployment acceptance.
