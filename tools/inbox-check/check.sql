CREATE TABLE check_health (
 id INTEGER PRIMARY KEY CHECK(id=1), marker TEXT NOT NULL CHECK(marker='inbox-0fa8012'),
 last_tick INTEGER NOT NULL DEFAULT 0, phase TEXT NOT NULL DEFAULT 'waiting'
);
INSERT INTO check_health(id,marker) VALUES(1,'inbox-0fa8012');
CREATE TABLE check_samples (
 id TEXT PRIMARY KEY NOT NULL, device_id TEXT NOT NULL REFERENCES push_devices(id),
 session_hash TEXT NOT NULL, due_at INTEGER NOT NULL, created_at INTEGER NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('queued','recorded','cancelled')),
 event_id TEXT UNIQUE REFERENCES finance_events(id)
);
CREATE UNIQUE INDEX check_one_queued ON check_samples(state) WHERE state='queued';
