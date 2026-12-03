# Phase 4.0 — Our Tomorrow
Status: 4.2E initial wedding fund setup and target management approved for owner-first rollout after additive migration and release checks. Real partner acceptance remains pending. See ledger.md and finance-recovery.md.

## Existing integration
App.tsx renders the authenticated shell only after /api/profile verifies the session and profile/workspace onboarding is complete. Replace only the Home section preview with a modular HomePage; retain Header, DesktopSidebar, BottomNavigation, all authentication gates, settings and other section previews. Profile and Workspace already provide displayName, locale, partnerName, role and weddingDate. Do not add a second auth flow or expose raw account identifiers.

## Composition
1. Personal greeting: local Malay/English, verified display name, MYT date/time.
2. Wedding savings hero: aggregate funded amount, goal, progress, individual contributions; independent empty/unavailable states.
3. Wedding milestone: civil-date countdown in Asia/Kuala_Lumpur; unset, today and past states.
4. Quick actions: only actions with working destinations; no fake add/expense/task controls.
5. Upcoming payments/tasks: only real server-backed items, sorted by due date; unavailable differs from empty.
6. Responsive layout: mobile single column, desktop balanced grid; use existing brand tokens, typography, safe areas, reduced motion and accessible semantics.

## Financial contract (initial ledger and summary implemented; contribution metrics and full transaction UI planned)
Use integer MYR sen, checked safe arithmetic and currency validation. Future server-authorized read model derives balances from a ledger, with account opening balances separated from contributions, paired transfers net to zero across included accounts, withdrawals and expenses counted once, refunds linked to expenses, and personal/shared visibility enforced by workspace membership and authorization. Contribution metrics represent attributed net contributions rather than account balances; keep post-marriage funds separate. Goal progress is based on eligible wedding funds / target, not total household assets. No target or ledger means not configured, not RM0. No guaranteed returns. A future dashboard read endpoint must derive workspace from the authenticated session, reject nonmembers, return no-store responses, and distinguish unavailable/empty/ready sections. Schema and write rules will be reviewed before implementing any financial features.

## Delivery stages
4.1 Personalized greeting and Home page scaffold using existing profile data only.
4.2 Savings overview and ledger read contract; no financial totals until ledger exists.
4.3 Individual contributions from ledger.
4.4 Wedding countdown using existing verified workspace date.
4.5 Quick actions linked only to built features.
4.6 Upcoming payments and tasks when backing data exists.
4.7 Empty, loading, error and synchronization states.
4.8 Responsive and accessibility review, regression tests, production smoke check.

Each stage is separately approved, built and tested. Existing Phase 3 real recipient acceptance and two-account synchronization checks remain open and must be verified before claiming complete couple readiness. No production records, routes, database schema or credentials changed by this architecture baseline.
