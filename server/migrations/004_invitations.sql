CREATE TABLE IF NOT EXISTS workspace_invitations (workspace_id TEXT PRIMARY KEY NOT NULL REFERENCES workspaces(id), invitation_id TEXT NOT NULL UNIQUE, token_hash TEXT NOT NULL UNIQUE, recipient_email TEXT NOT NULL, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, revoked_at INTEGER, accepted_at INTEGER, accepted_by TEXT REFERENCES profiles(user_id), CHECK(expires_at=created_at+86400), CHECK((accepted_at IS NULL)=(accepted_by IS NULL)));
CREATE TRIGGER IF NOT EXISTS workspace_invitation_accepted AFTER UPDATE OF accepted_at ON workspace_invitations WHEN OLD.accepted_at IS NULL AND NEW.accepted_at IS NOT NULL BEGIN
 INSERT INTO workspace_members(user_id,workspace_id,role,joined_at) VALUES(NEW.accepted_by,NEW.workspace_id,'partner',NEW.accepted_at);
 UPDATE profiles SET onboarding_step=3,updated_at=NEW.accepted_at WHERE user_id IN (NEW.accepted_by,(SELECT owner_id FROM workspaces WHERE id=NEW.workspace_id));
END;
