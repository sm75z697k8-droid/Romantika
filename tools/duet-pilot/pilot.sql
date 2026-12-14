-- Isolated test data only. Never part of the application migration chain.
CREATE TABLE pilot_jobs(
 id TEXT PRIMARY KEY NOT NULL,
 due_at INTEGER NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('queued','recorded')),
 created_at INTEGER NOT NULL,
 related_id TEXT REFERENCES finance_events(id),
 event_id TEXT UNIQUE REFERENCES finance_events(id)
);
CREATE UNIQUE INDEX pilot_only_one_pending ON pilot_jobs(state) WHERE state='queued';
CREATE TABLE pilot_health(
 id INTEGER PRIMARY KEY CHECK(id=1),
 marker TEXT NOT NULL CHECK(marker='duet-2af4698'),
 last_tick INTEGER,
 status TEXT NOT NULL CHECK(status IN ('waiting','ok','running','error','expired'))
);
INSERT INTO pilot_health VALUES(1,'duet-2af4698',NULL,'waiting');
