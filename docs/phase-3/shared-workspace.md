# Chapter 02 — A Future for Two
Apply migration 003 before deploying. A workspace is created only through a verified owner session. The INSERT trigger atomically inserts owner membership and advances profile progress to 2. Unique membership per user and unique owner/partner role per workspace prepare for invitations; partner membership is not created by this release. GET resolves workspace through membership plus session/allowlist guard. PUT uses conditional INSERT/UPSERT and owner-only mutation. Dates are nullable ISO civil dates, anniversary cannot be in the future in Asia/Kuala_Lumpur; target wedding may be in the past for retrospective planning but cannot precede a provided anniversary. No invented countdown/date. Existing profiles resume at Chapter 02, existing workspace owners can edit dates in More. Full UI localization, partner invitation and auth refresh remain deferred.

V0.8.2: Final layout uses saved profile initial, empty partner slot, connected timeline, optional localized dates and native date controls. Unsaved dates remain in memory while going back to Chapter 01, not across reloads. No fake partner status. No database migration required.

## Shared milestone editing in Duet

This change supersedes earlier read-only partner guidance for the two shared dates. Both the owner and the accepted partner can set, change or clear the relationship anniversary and target wedding date in More. No role change, new invitation or data migration is required.

The editor uses PATCH /api/workspace. The same statement checks the active session, allowlist and current workspace membership and compares both previous dates, including null values. Successful saves return the caller's own role. If a member saves an outdated draft, the server returns 409 with the current dates for review. The editor leaves the draft intact and asks before replacing it. An account without access receives no dates. Workspace creation and the legacy setup PUT remain owner-only. Invitation management, profiles, financial records and notification behavior are unchanged.

To verify with synthetic accounts, open both editors, save from one, then try saving the old draft from the other. Review the saved dates, choose whether to load them and retry. Check the other account after refreshing More or bringing the app to the foreground. Repeat with the roles reversed.
