-- J3, staged with 013 until Journey recovery is implemented.
ALTER TABLE journey_photos ADD COLUMN caption TEXT NOT NULL DEFAULT '' CHECK(length(caption)<=500);
ALTER TABLE journey_photos ADD COLUMN revision INTEGER NOT NULL DEFAULT 0 CHECK(revision>=0);
CREATE TABLE journey_days (
 workspace_id TEXT NOT NULL REFERENCES workspaces(id),
 memory_date TEXT NOT NULL CHECK(length(memory_date)=10),
 title TEXT NOT NULL CHECK(length(title)<=100),
 note TEXT NOT NULL CHECK(length(note)<=2000),
 cover_id TEXT REFERENCES journey_photos(id),
 revision INTEGER NOT NULL CHECK(revision>=1),
 PRIMARY KEY(workspace_id,memory_date)
);
