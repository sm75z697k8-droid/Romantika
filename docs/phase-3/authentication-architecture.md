# Phase 3.1 — Authentication architecture (proposal)
Status: proposed for review; no production authentication or storage provisioned.

## Scope and decisions
- Keep the approved React/Vite shell on Cloudflare Workers. Use Supabase Auth for managed email/password identity, D1 for app profiles, memberships, invitations and server sessions. R2 is deferred until uploads are needed.
- Invite-only registration, no public sign-up. Provision the first identity through a restricted admin workflow; after verification and onboarding, that member creates a workspace and invites one partner. Both members have equal shared planning access. Private records are visible only to their owner unless explicitly shared.
- Initial login uses email/password; password-manager support, show/hide password, generic failure messages and verified-email recovery. Social login and TOTP MFA are follow-up options; review MFA before entering real financial data.
- Supabase hosted default SMTP is limited to project team addresses; configure and test a suitable custom SMTP provider before enabling user invites/recovery. Free projects can pause with low activity. RM0 is a target, not guaranteed.
- Design a same-origin Worker backend-for-frontend: no admin keys or refresh tokens in browser JS. Browser receives an opaque random session ID in a Secure, HttpOnly, SameSite=Lax, Path=/ cookie (host only). Store a hash of the ID and encrypted provider refresh credentials server-side, with expiry, revocation and refresh concurrency controls. Supabase handles credential verification; do not implement password hashing ourselves. Validate verified identity and active membership on every protected request; use provider validation for sensitive actions and refresh. Apply CSRF defenses for mutations, origin checks, no-store headers, rate limiting, and secret redaction. Rotate session IDs on sign-in and privilege changes; invalidate app sessions on logout. Provider revocation and app session invalidation tested independently.
- Public static JS/CSS contain no private data. Protected entry routes and API handled by Worker first, fail closed when backend is unavailable. No service-worker caching of private data.
- No secrets or actual user emails in GitHub. Separate preview/test and production state and auth redirects.

## Proposed routes and flow
Public: /login, /activate, /forgot-password, /reset-password, /auth/callback.
Authenticated: /onboarding, /invite/accept, /app (existing shell routes).
First member activates verified account, creates workspace; second member receives a single-use, expiring, email-bound invitation, authenticates, accepts. Membership limit of two enforced atomically, not only in UI. Invite tokens are cryptographically random and stored hashed. No workspace discovery or unauthenticated lookup. Revoke/resend invites; redact token from logs and redirect to clean URL after redemption.

## Data contracts (logical, not migrations)
profiles(user_id provider subject PK, display_name, avatar_key nullable, locale, created_at)
workspaces(id PK, created_at)
workspace_members(workspace_id, user_id, joined_at, status; unique active membership per user; atomic max two active members per workspace)
workspace_invites(id, workspace_id, inviter_user_id, recipient_email, token_hash unique, expires_at, accepted_at, revoked_at)
sessions(session_hash PK, user_id, encrypted_provider_credentials, expires_at, idle_expires_at, revoked_at)
audit_events(id, actor_user_id, workspace_id nullable, action, created_at)
All shared domain data scoped by workspace_id, private domain data additionally scoped by owner_user_id. Membership is server-derived, not trusted from browser inputs. Separate lifecycle rules for leaving/exporting/shared history require approval before implementation.

## Acceptance criteria before real data
- Unauthenticated or expired sessions cannot read/write protected data; a valid unrelated account cannot access a workspace by guessing IDs.
- Wrong-email, expired, replayed and revoked invites fail; concurrent acceptance cannot exceed membership limit.
- Login, verification, recovery, logout, refresh, session rotation and browser navigation work on iPhone Safari; credentials never appear in browser storage, logs or URLs.
- CSRF, rate limiting, cache isolation, and cross-account isolation tests pass; no fake success UI.
- Review deployment configuration, secure cookies, environment separation and backup/restore.

## Implementation sequence
3.1 architecture and login design approval; 3.2 provider configuration and authentication endpoints/UI; 3.3 verified session and protected shell; 3.4 workspace onboarding and partner invitation; 3.5 security tests and review.
