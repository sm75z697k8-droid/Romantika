-- Depends on 011. Never restore device secrets from backup.
CREATE TABLE push_devices (
 id TEXT PRIMARY KEY NOT NULL CHECK(length(id)=64),
 endpoint_hash TEXT NOT NULL UNIQUE CHECK(length(endpoint_hash)=64),
 workspace_id TEXT NOT NULL REFERENCES workspaces(id),
 recipient_id TEXT NOT NULL REFERENCES profiles(user_id),
 joined_at INTEGER NOT NULL,
 session_hash TEXT NOT NULL,
 browser_hash TEXT NOT NULL CHECK(length(browser_hash)=64),
 sealed_subscription TEXT,
 created_at INTEGER NOT NULL,
 expires_at INTEGER NOT NULL,
 after_seq INTEGER NOT NULL,
 revoked_at INTEGER,
 CHECK((revoked_at IS NULL AND sealed_subscription IS NOT NULL) OR (revoked_at IS NOT NULL AND sealed_subscription IS NULL)),
 UNIQUE(workspace_id,recipient_id,joined_at,id)
);
CREATE TABLE push_deliveries (
 workspace_id TEXT NOT NULL,
 recipient_id TEXT NOT NULL,
 joined_at INTEGER NOT NULL,
 event_id TEXT NOT NULL,
 device_id TEXT NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('pending','sending','accepted','discarded')),
 attempts INTEGER NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 5),
 next_at INTEGER NOT NULL,
 lease TEXT,
 lease_until INTEGER,
 PRIMARY KEY(device_id,event_id),
 FOREIGN KEY(workspace_id,recipient_id,joined_at,event_id) REFERENCES notification_inbox(workspace_id,recipient_id,joined_at,event_id) ON DELETE CASCADE,
 FOREIGN KEY(workspace_id,recipient_id,joined_at,device_id) REFERENCES push_devices(workspace_id,recipient_id,joined_at,id) ON DELETE CASCADE
);
CREATE INDEX push_due ON push_deliveries(state,next_at,lease_until);
CREATE INDEX push_browser ON push_devices(browser_hash,revoked_at);
CREATE INDEX push_recipient ON push_devices(workspace_id,recipient_id,joined_at,revoked_at);

-- Revocation is immediate on the database, independent of browser cleanup.
CREATE TRIGGER push_session_revoked AFTER UPDATE OF revoked_at ON auth_sessions WHEN NEW.revoked_at IS NOT NULL BEGIN
 UPDATE push_devices SET revoked_at=COALESCE(revoked_at,NEW.revoked_at),sealed_subscription=NULL WHERE session_hash=NEW.session_hash AND revoked_at IS NULL;
END;
CREATE TRIGGER push_session_deleted AFTER DELETE ON auth_sessions BEGIN
 UPDATE push_devices SET revoked_at=COALESCE(revoked_at,OLD.expires_at),sealed_subscription=NULL WHERE session_hash=OLD.session_hash AND revoked_at IS NULL;
END;
-- A deliberate full ledger reset cannot leave an obsolete sequence watermark.
-- Existing immutable ledger guards remain in force; this does not authorize deletion.
CREATE TRIGGER notification_ledger_reset AFTER DELETE ON finance_events WHEN NOT EXISTS(SELECT 1 FROM finance_events WHERE workspace_id=OLD.workspace_id) BEGIN
 UPDATE notification_preferences SET contribution_after=0,correction_after=0,revision=revision+1 WHERE workspace_id=OLD.workspace_id;
 UPDATE push_devices SET revoked_at=COALESCE(revoked_at,OLD.created_at),sealed_subscription=NULL WHERE workspace_id=OLD.workspace_id AND revoked_at IS NULL;
END;
