-- J4.1: serializes maintenance against all Journey mutations.
CREATE TABLE journey_maintenance (
 singleton INTEGER PRIMARY KEY CHECK(singleton=1),
 lock_id TEXT CHECK(lock_id IS NULL OR length(lock_id)=64)
);
INSERT INTO journey_maintenance(singleton,lock_id) VALUES(1,NULL);
CREATE TABLE journey_mutations (
 id TEXT PRIMARY KEY NOT NULL CHECK(length(id)=64),
 created_at INTEGER NOT NULL
);
