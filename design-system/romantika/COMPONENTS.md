# Component and interaction inventory

Source audit, not a visual/browser acceptance test. Paths relative to repository. Preserve existing functionality and approved composition; proposed changes live in REFINEMENTS.md.

| Area | Source and existing behavior | Standard / audit note |
|---|---|---|
| App shell | src/app/App.tsx, routes.ts, shell.css | Verified session/profile/workspace before protected shell; hash navigation and scroll reset; focus/locale consistency needs review. |
| Header | src/components/Header/Header.tsx, header.css | Signature brand, theme picker, optional notification action; native button, Escape/outside close; current theme copy English-only. |
| Mobile dock | src/components/BottomNavigation/ | Five links, aria-current, 54px link height, reduced-motion/cancellable bubble, safe area; labels currently English, 10–11px at narrow widths. |
| Desktop sidebar | src/components/DesktopSidebar/ | Same destinations and aria-current at >=1024px; English labels. |
| Appearance | src/features/appearance/appearance.ts | System/Pearl/Midnight, local preference and theme-color updates. |
| Shared sheets | src/components/SettingsEditor/SettingsEditor.tsx, useSheetMotion.ts, sheet-motion.css | Native dialog, scroll lock, focus entry/return, close/Escape/backdrop, touch handle; cancel/dirty guards, close timeout; test rapid changes, stacked dialogs and keyboard. |
| Skeleton | src/components/Skeleton/, src/features/finance/FinanceSkeletons.tsx | Decorative fixed-size placeholders, labelled status region, no fake values. |
| Home | src/features/home/HomePage.tsx, home.css | MYT greeting, wedding fund, contributions; milestone and actions not yet shown here. |
| Wedding fund | src/features/finance/WeddingFundCard.tsx | Available recorded savings, target and progress, eye privacy control, stale/offline states, accessible progressbar; preserve stable dimensions. |
| Savings | SavingsPage.tsx, AccountManager.tsx, GuidedSetup.tsx, SavingsDisclosure.tsx, finance.css under src/features/finance/ | Shared accounts, target editing, guided setup, detail/record actions, state guards; compact layout retained. Test long amounts/names and scaling. |
| Contributions | ContributionSection.tsx, ContributionEditor.tsx, ContributionSession.tsx, contributions.css under finance/ | Existing attributed contribution and correction flows, read/record states; no ledger reinterpretation. |
| More | src/features/more/MorePage.tsx | Couple connection, milestones, personal, security and sync settings; state-specific invitation copy, confirmation sheets, focus return. |
| Notifications | src/features/notifications/NotificationBell.tsx, DeviceSettings.tsx, notifications.css | Inbox, preferences, generic/privacy-aware content, unread count, device settings; flags and actual iPhone acceptance separate. |
| Auth and activation | src/features/auth/, src/features/invitation/ | Login, session recovery, password recovery, single-link invitation and partner activation; preserve server-verified transitions. |
| Profile/workspace | src/features/profile/, src/features/workspace/ | Onboarding, personal and milestone editing; use shared settings sheet and unsaved guard. |
| Wedding/Journey | src/app/routes.ts and App.tsx placeholder branch | Honest placeholders only; do not simulate unimplemented wedding budget, vendor, guest or memory actions. |

## Pattern contracts
- Actions: use buttons for commands and anchors for navigation, disabled while unsafe/busy; progress and errors remain perceivable. One clear primary action per task; confirm destructive operations with specific consequence, safe cancel, focus return. Avoid nonfunctional links and decorative controls.
- Cards: use gradient for fund hero, semantic surface for secondary groups; avoid nesting every row in a new card. A heading, amount, explanation, state and action are separate hierarchy roles. Stable dimensions for masked/revealed balance, no hidden values in DOM or accessible names.
- Inputs: visible label, decimal keyboard, explicit unit/currency, preserve user draft on failed submit, localized field error and linked description; use error summary when several fields fail. Use server conflict protection and explicit review of latest version.
- Feedback: loading, ready, refreshing, empty, not configured, unavailable, denied, disabled, stale/offline and expired are distinct. Use skeleton for initial fetch, keep already verified information only within existing freshness/privacy constraints, never invent zero or success.
- Navigation: keep five destinations, route title and predictable Back; use existing contextual sheets/details and restore focus/scroll. Provide a non-gesture close/back action.
- Finance: integer MYR sen and authoritative ledger/server rules are unchanged; privacy mask is display-only, not authorization. No bank-live implication, hidden balances in notification previews, estimated returns presented as guaranteed, or mixing wedding/post-marriage goals.
