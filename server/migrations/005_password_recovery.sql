-- Additive password-reset fence; no existing rows are modified.
CREATE TABLE IF NOT EXISTS auth_password_resets (
 subject TEXT PRIMARY KEY NOT NULL REFERENCES auth_allowed_users(subject),
 claim TEXT NOT NULL,
 started_at INTEGER NOT NULL,
 cutoff INTEGER NOT NULL,
 pending INTEGER NOT NULL CHECK(pending IN (0,1))
);
