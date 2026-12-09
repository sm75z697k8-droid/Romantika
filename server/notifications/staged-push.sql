-- Staged: depends on staged-notifications.sql. Never restore device secrets from backup.
CREATE TABLE push_devices (
 id TEXT PRIMARY KEY NOT NULL CHECK(length(id)=64),
 endpoint_hash TEXT NOT NULL UNIQUE CHECK(length(endpoint_hash)=64),
 workspace_id TEXT NOT NULL REFERENCES workspaces(id),
 recipient_id TEXT NOT NULL REFERENCES profiles(user_id),
 joined_at INTEGER NOT NULL,
 session_hash TEXT NOT NULL,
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
CREATE INDEX push_recipient ON push_devices(workspace_id,recipient_id,joined_at,revoked_at);
