-- J4: irreversible logical tombstones, physical purge only during quiescent maintenance.
ALTER TABLE journey_photos ADD COLUMN deleted_at INTEGER CHECK(deleted_at IS NULL OR deleted_at>=created_at);
ALTER TABLE journey_photos ADD COLUMN purged_at INTEGER CHECK(purged_at IS NULL OR (deleted_at IS NOT NULL AND purged_at>=deleted_at));
CREATE INDEX journey_cleanup ON journey_photos(deleted_at,purged_at,created_at);
CREATE INDEX journey_upload_rate ON journey_photos(workspace_id,author_id,created_at);
CREATE TRIGGER journey_no_resurrection BEFORE UPDATE ON journey_photos WHEN OLD.deleted_at IS NOT NULL AND (NEW.deleted_at IS NOT OLD.deleted_at OR NEW.state<>OLD.state OR NEW.memory_date<>OLD.memory_date OR NEW.object_key<>OLD.object_key) BEGIN SELECT RAISE(ABORT,'journey tombstone'); END;
CREATE TRIGGER journey_cover_relocation AFTER UPDATE OF memory_date,deleted_at ON journey_photos WHEN OLD.state='ready' AND OLD.deleted_at IS NULL AND (NEW.deleted_at IS NOT NULL OR OLD.memory_date<>NEW.memory_date) BEGIN
 UPDATE journey_days SET cover_id=CASE WHEN cover_id=OLD.id THEN NULL ELSE cover_id END,revision=revision+1 WHERE workspace_id=OLD.workspace_id AND memory_date=OLD.memory_date;
 UPDATE journey_days SET revision=revision+1 WHERE workspace_id=OLD.workspace_id AND memory_date=NEW.memory_date AND OLD.memory_date<>NEW.memory_date AND NEW.deleted_at IS NULL;
END;
