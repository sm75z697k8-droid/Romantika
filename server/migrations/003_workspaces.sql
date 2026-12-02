CREATE TABLE IF NOT EXISTS workspaces (id TEXT PRIMARY KEY NOT NULL, owner_id TEXT NOT NULL UNIQUE REFERENCES profiles(user_id), anniversary TEXT, wedding_date TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, CHECK(anniversary IS NULL OR length(anniversary)=10), CHECK(wedding_date IS NULL OR length(wedding_date)=10), CHECK(anniversary IS NULL OR wedding_date IS NULL OR anniversary<=wedding_date));
CREATE TABLE IF NOT EXISTS workspace_members (user_id TEXT PRIMARY KEY NOT NULL REFERENCES profiles(user_id), workspace_id TEXT NOT NULL REFERENCES workspaces(id), role TEXT NOT NULL CHECK(role IN ('owner','partner')), joined_at INTEGER NOT NULL, UNIQUE(workspace_id,role));
CREATE TRIGGER IF NOT EXISTS workspace_owner_created AFTER INSERT ON workspaces BEGIN
 INSERT INTO workspace_members(user_id,workspace_id,role,joined_at) VALUES(NEW.owner_id,NEW.id,'owner',NEW.created_at);
 UPDATE profiles SET onboarding_step=MAX(onboarding_step,2),updated_at=NEW.updated_at WHERE user_id=NEW.owner_id;
END;
