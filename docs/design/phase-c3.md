# C3 — Grace in Motion

Approved scope: verified interaction lifecycle fixes only. No visual redesign, animation-duration changes, new dependencies, data mutations, deployment, notification activation or server configuration changes.

## Baseline evidence
- Initial virtual-clock browser audit (run 48687008096) reproduced activation during retained sheet exit; virtual-time results for requestAnimationFrame and Web Animations were inconclusive.
- Real-clock Chromium audit (run 48687262019, commit c3eb768d26dc56ac27b2088c12f57a240a5a6dd7) reproduced closing action activation via dispatched click, repeated native cancel callback during exit, a touch sequence surviving a close/reopen, and the Savings keyboard class remaining after actual DOM blur with a simulated reduced visual viewport. Dock completion was initially sampled at a fixed delay; use settled animation state instead of wall-clock assumptions. No dock source changes.

## Changes
- Shared sheet lifecycle blocks keyboard, click and form-submit events during exit, and always prevents native cancel while calling the existing dismissal/dirty-state guard only when open and not closing. Applied consistently to SettingsSheet, DiscardSheet, MorePage and NotificationBell; no direct bypass of busy or unsaved guards.
- Clear the stored gesture at each open/close lifecycle transition; interrupted swipes cannot dismiss a reopened sheet. Keep existing swipe distance, pointer handling, accessible close action, backdrop, motion duration, native focus and scroll lock behavior.
- Savings keyboard detector schedules a one-task update after focusout, checks settled activeElement, updates immediately on focusin/viewport resize, cancels pending work on subsequent events or unmount, and initializes on mount. This addresses the reproduced blur issue, not every possible iOS keyboard behavior.

## Verification
New real-clock Chromium test mounts actual shared sheets, SavingsDisclosure, BottomNavigation and SavingsPage using a synthetic API. Checks normal close and focus return, native cancel/backdrop, exit activation guard, rapid reopen, stacked focus/scroll locks, repeated cancel, interrupted/cancelled/valid swipe, unmount cleanup, rapid disclosure reversal, dock retargeting/settlement, keyboard blur/resize/unmount. Runs with normal and reduced-motion preferences. Touch sequences and keyboard viewport are synthetic; no physical gestures or OS keyboard were tested.
Existing content-reveal tests verify loading skeleton semantics, transition to real authorized data, compact geometry, no restart during refresh/privacy, reduced motion and denied-data cleanup. Existing notification and contribution interaction tests retain busy/unsaved and privacy coverage. C1/C2 browser and regression checks remain unchanged. The isolated pinned UI/UX Pro Max query suite now adds reduced motion, loading states, keyboard navigation and React focus-management searches; results are advisory only.

Actual iPhone Safari and installed PWA acceptance still required: swipe, rapid reentry, native keyboard and safe-area geometry, VoiceOver focus announcements, live motion preference changes and real fonts. No claim of physical-device acceptance or live deployment. Notification D/D.1 gate remains separate and disabled.
