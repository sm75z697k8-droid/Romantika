-- J2: append-only photo reservations; one album is the set of ready photos for a civil date.
CREATE TABLE journey_photos (
 id TEXT PRIMARY KEY NOT NULL CHECK(length(id)=64),
 workspace_id TEXT NOT NULL REFERENCES workspaces(id),
 author_id TEXT NOT NULL REFERENCES profiles(user_id),
 request_key TEXT NOT NULL CHECK(length(request_key)=64),
 memory_date TEXT NOT NULL CHECK(length(memory_date)=10),
 object_key TEXT NOT NULL UNIQUE,
 sha256 TEXT NOT NULL CHECK(length(sha256)=64),
 byte_size INTEGER NOT NULL CHECK(byte_size BETWEEN 1 AND 2000000),
 width INTEGER NOT NULL CHECK(width BETWEEN 1 AND 1600),
 height INTEGER NOT NULL CHECK(height BETWEEN 1 AND 1600),
 state TEXT NOT NULL CHECK(state IN ('pending','ready')),
 created_at INTEGER NOT NULL,
 UNIQUE(workspace_id,author_id,request_key)
);
CREATE INDEX journey_date ON journey_photos(workspace_id,state,memory_date,id);
CREATE INDEX journey_quota ON journey_photos(workspace_id,byte_size);
