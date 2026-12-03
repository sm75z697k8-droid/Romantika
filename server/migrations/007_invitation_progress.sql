-- Additive, deliberately excludes recipient emails, credentials and proof tokens.
CREATE TABLE IF NOT EXISTS invitation_email_progress (
 invitation_id TEXT PRIMARY KEY NOT NULL,
 attempt_id TEXT NOT NULL,
 attempted_at INTEGER NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('unknown','submitted','account_exists','rate_limited','failed'))
);
