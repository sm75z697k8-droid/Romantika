-- Separate, short-lived account activation authorization. No workspace membership is created here.
CREATE TABLE IF NOT EXISTS auth_activations (
 handle_hash TEXT PRIMARY KEY NOT NULL,
 subject TEXT NOT NULL,
 invitation_id TEXT NOT NULL,
 recipient_email TEXT NOT NULL,
 encrypted_credentials TEXT NOT NULL,
 created_at INTEGER NOT NULL,
 expires_at INTEGER NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('verified','working','completed','failed')),
 CHECK(expires_at>created_at)
);
CREATE INDEX IF NOT EXISTS auth_activations_expiry ON auth_activations(expires_at);
CREATE UNIQUE INDEX IF NOT EXISTS auth_activations_live_invite ON auth_activations(invitation_id) WHERE state IN ('verified','working','completed');
