-- Reviewed additive migration. Apply once with finance disabled and a recovery bookmark.
-- All money is MYR integer sen. An event is a single atomic row, including transfers.
CREATE TABLE finance_accounts (
 id TEXT PRIMARY KEY NOT NULL,
 workspace_id TEXT NOT NULL REFERENCES workspaces(id),
 created_by TEXT NOT NULL REFERENCES profiles(user_id),
 label TEXT NOT NULL CHECK(length(trim(label)) BETWEEN 1 AND 80),
 purpose TEXT NOT NULL CHECK(purpose IN ('wedding','life')),
 visibility TEXT NOT NULL CHECK(visibility IN ('shared','private')),
 created_at INTEGER NOT NULL CHECK(typeof(created_at)='integer' AND created_at>=0),
 UNIQUE(workspace_id,id)
);
CREATE TABLE finance_events (
 event_seq INTEGER PRIMARY KEY CHECK(event_seq>0),
 id TEXT NOT NULL UNIQUE,
 workspace_id TEXT NOT NULL REFERENCES workspaces(id),
 actor_id TEXT NOT NULL REFERENCES profiles(user_id),
 request_key TEXT NOT NULL CHECK(length(request_key)=64),
 kind TEXT NOT NULL CHECK(kind IN ('opening','contribution','withdrawal','transfer','expense','refund','dividend','reversal')),
 amount_sen INTEGER NOT NULL CHECK(typeof(amount_sen)='integer' AND amount_sen BETWEEN 1 AND 1000000000000),
 source_id TEXT,
 destination_id TEXT,
 related_id TEXT,
 created_at INTEGER NOT NULL CHECK(typeof(created_at)='integer' AND created_at>=0),
 UNIQUE(workspace_id,id),
 UNIQUE(workspace_id,actor_id,request_key),
 FOREIGN KEY(workspace_id,source_id) REFERENCES finance_accounts(workspace_id,id),
 FOREIGN KEY(workspace_id,destination_id) REFERENCES finance_accounts(workspace_id,id),
 FOREIGN KEY(workspace_id,related_id) REFERENCES finance_events(workspace_id,id),
 CHECK(source_id IS NULL OR destination_id IS NULL OR source_id<>destination_id),
 CHECK((kind IN ('opening','contribution','dividend','refund') AND source_id IS NULL AND destination_id IS NOT NULL)
 OR (kind IN ('withdrawal','expense') AND source_id IS NOT NULL AND destination_id IS NULL)
 OR (kind='transfer' AND source_id IS NOT NULL AND destination_id IS NOT NULL)
 OR (kind='reversal' AND (source_id IS NOT NULL OR destination_id IS NOT NULL))),
 CHECK((kind IN ('refund','reversal') AND related_id IS NOT NULL) OR (kind NOT IN ('refund','reversal') AND related_id IS NULL))
);
CREATE INDEX finance_source ON finance_events(workspace_id,source_id);
CREATE INDEX finance_destination ON finance_events(workspace_id,destination_id);
CREATE INDEX finance_related ON finance_events(workspace_id,related_id);
CREATE UNIQUE INDEX finance_one_reversal ON finance_events(workspace_id,related_id) WHERE kind='reversal';
CREATE VIEW finance_account_balances AS
 SELECT a.workspace_id,a.id,a.created_by,a.purpose,a.visibility,
 COALESCE((SELECT SUM(e.amount_sen) FROM finance_events e WHERE e.workspace_id=a.workspace_id AND e.destination_id=a.id),0)
 - COALESCE((SELECT SUM(e.amount_sen) FROM finance_events e WHERE e.workspace_id=a.workspace_id AND e.source_id=a.id),0) AS balance_sen
 FROM finance_accounts a;
CREATE TRIGGER finance_account_member BEFORE INSERT ON finance_accounts BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM workspace_members m JOIN auth_allowed_users u ON u.subject=m.user_id AND u.enabled=1 WHERE m.workspace_id=NEW.workspace_id AND m.user_id=NEW.created_by) THEN RAISE(ABORT,'finance membership') END;
END;
CREATE TRIGGER finance_event_rules BEFORE INSERT ON finance_events BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM workspace_members m JOIN auth_allowed_users u ON u.subject=m.user_id AND u.enabled=1 WHERE m.workspace_id=NEW.workspace_id AND m.user_id=NEW.actor_id) THEN RAISE(ABORT,'finance membership') END;
 SELECT CASE WHEN NEW.source_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM finance_accounts a WHERE a.workspace_id=NEW.workspace_id AND a.id=NEW.source_id AND (a.visibility='shared' OR a.created_by=NEW.actor_id)) THEN RAISE(ABORT,'finance source') END;
 SELECT CASE WHEN NEW.destination_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM finance_accounts a WHERE a.workspace_id=NEW.workspace_id AND a.id=NEW.destination_id AND (a.visibility='shared' OR a.created_by=NEW.actor_id)) THEN RAISE(ABORT,'finance destination') END;
 -- Shared/private boundaries are deliberately not crossed by transfers in this first scope.
 SELECT CASE WHEN NEW.source_id IS NOT NULL AND NEW.destination_id IS NOT NULL AND (SELECT visibility FROM finance_accounts WHERE id=NEW.source_id)<>(SELECT visibility FROM finance_accounts WHERE id=NEW.destination_id) THEN RAISE(ABORT,'finance visibility boundary') END;
 SELECT CASE WHEN NEW.source_id IS NOT NULL AND (SELECT balance_sen FROM finance_account_balances WHERE workspace_id=NEW.workspace_id AND id=NEW.source_id)<NEW.amount_sen THEN RAISE(ABORT,'finance insufficient balance') END;
 SELECT CASE WHEN NEW.destination_id IS NOT NULL AND (SELECT balance_sen FROM finance_account_balances WHERE workspace_id=NEW.workspace_id AND id=NEW.destination_id)>1000000000000-NEW.amount_sen THEN RAISE(ABORT,'finance balance limit') END;
 SELECT CASE WHEN NEW.kind='opening' AND EXISTS(SELECT 1 FROM finance_events e WHERE e.workspace_id=NEW.workspace_id AND (e.source_id=NEW.destination_id OR e.destination_id=NEW.destination_id) AND e.kind<>'reversal' AND NOT EXISTS(SELECT 1 FROM finance_events r WHERE r.workspace_id=e.workspace_id AND r.kind='reversal' AND r.related_id=e.id)) THEN RAISE(ABORT,'finance opening already recorded') END;
 SELECT CASE WHEN NEW.kind='refund' AND NOT EXISTS(
  SELECT 1 FROM finance_events e WHERE e.workspace_id=NEW.workspace_id AND e.id=NEW.related_id AND e.kind='expense' AND e.source_id=NEW.destination_id
   AND NOT EXISTS(SELECT 1 FROM finance_events r WHERE r.workspace_id=e.workspace_id AND r.kind='reversal' AND r.related_id=e.id)
   AND NEW.amount_sen<=e.amount_sen-COALESCE((SELECT SUM(f.amount_sen) FROM finance_events f WHERE f.workspace_id=e.workspace_id AND f.kind='refund' AND f.related_id=e.id AND NOT EXISTS(SELECT 1 FROM finance_events r WHERE r.workspace_id=f.workspace_id AND r.kind='reversal' AND r.related_id=f.id)),0)
 ) THEN RAISE(ABORT,'finance invalid refund') END;
 SELECT CASE WHEN NEW.kind='reversal' AND NOT EXISTS(
  SELECT 1 FROM finance_events e WHERE e.workspace_id=NEW.workspace_id AND e.id=NEW.related_id AND e.kind<>'reversal' AND e.amount_sen=NEW.amount_sen AND e.source_id IS NEW.destination_id AND e.destination_id IS NEW.source_id
   AND NOT EXISTS(SELECT 1 FROM finance_events f WHERE f.workspace_id=e.workspace_id AND f.kind='refund' AND f.related_id=e.id AND NOT EXISTS(SELECT 1 FROM finance_events r WHERE r.workspace_id=f.workspace_id AND r.kind='reversal' AND r.related_id=f.id))
 ) THEN RAISE(ABORT,'finance invalid reversal') END;
END;
CREATE TRIGGER finance_events_no_update BEFORE UPDATE ON finance_events BEGIN SELECT RAISE(ABORT,'finance immutable event'); END;
CREATE TRIGGER finance_events_no_delete BEFORE DELETE ON finance_events BEGIN SELECT RAISE(ABORT,'finance immutable event'); END;
CREATE TRIGGER finance_accounts_no_update BEFORE UPDATE ON finance_accounts BEGIN SELECT RAISE(ABORT,'finance immutable account'); END;
CREATE TRIGGER finance_accounts_no_delete BEFORE DELETE ON finance_accounts BEGIN SELECT RAISE(ABORT,'finance immutable account'); END;

-- Target changes are immutable revision records; NULL explicitly clears a target.
CREATE TABLE finance_goals (
 workspace_id TEXT NOT NULL REFERENCES workspaces(id),
 revision INTEGER NOT NULL CHECK(typeof(revision)='integer' AND revision BETWEEN 1 AND 1000000000),
 actor_id TEXT NOT NULL REFERENCES profiles(user_id),
 target_sen INTEGER CHECK(target_sen IS NULL OR (typeof(target_sen)='integer' AND target_sen BETWEEN 1 AND 1000000000000)),
 created_at INTEGER NOT NULL CHECK(typeof(created_at)='integer' AND created_at>=0),
 PRIMARY KEY(workspace_id,revision)
);
CREATE TRIGGER finance_goal_rules BEFORE INSERT ON finance_goals BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM workspace_members m JOIN auth_allowed_users u ON u.subject=m.user_id AND u.enabled=1 WHERE m.workspace_id=NEW.workspace_id AND m.user_id=NEW.actor_id) THEN RAISE(ABORT,'finance membership') END;
 SELECT CASE WHEN NEW.revision<>COALESCE((SELECT MAX(revision) FROM finance_goals WHERE workspace_id=NEW.workspace_id),0)+1 THEN RAISE(ABORT,'finance goal conflict') END;
END;
CREATE TRIGGER finance_goals_no_update BEFORE UPDATE ON finance_goals BEGIN SELECT RAISE(ABORT,'finance immutable goal'); END;
CREATE TRIGGER finance_goals_no_delete BEFORE DELETE ON finance_goals BEGIN SELECT RAISE(ABORT,'finance immutable goal'); END;
