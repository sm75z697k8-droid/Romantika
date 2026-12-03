-- Additive immutable account lifecycle ledger. Existing accounts are active at revision 0.
CREATE TABLE finance_account_changes (
 change_seq INTEGER PRIMARY KEY CHECK(change_seq>0),
 request_key TEXT NOT NULL UNIQUE CHECK(length(request_key)=64),
 workspace_id TEXT NOT NULL,
 account_id TEXT NOT NULL,
 actor_id TEXT NOT NULL REFERENCES profiles(user_id),
 revision INTEGER NOT NULL CHECK(typeof(revision)='integer' AND revision BETWEEN 1 AND 1000000000),
 action TEXT NOT NULL CHECK(action IN ('rename','correct','reset','archive','restore')),
 label TEXT NOT NULL CHECK(length(trim(label)) BETWEEN 1 AND 80),
 archived INTEGER NOT NULL CHECK(archived IN (0,1)),
 before_sen INTEGER NOT NULL CHECK(typeof(before_sen)='integer' AND before_sen BETWEEN 0 AND 1000000000000),
 after_sen INTEGER NOT NULL CHECK(typeof(after_sen)='integer' AND after_sen BETWEEN 0 AND 1000000000000),
 keep_target INTEGER NOT NULL CHECK(keep_target IN (0,1)),
 goal_revision INTEGER NOT NULL CHECK(typeof(goal_revision)='integer' AND goal_revision BETWEEN 0 AND 999999999),
 event_watermark INTEGER NOT NULL CHECK(typeof(event_watermark)='integer' AND event_watermark>=0),
 reverse_id TEXT NOT NULL CHECK(length(reverse_id)=64),
 opening_id TEXT NOT NULL CHECK(length(opening_id)=64),
 created_at INTEGER NOT NULL CHECK(typeof(created_at)='integer' AND created_at>=0),
 UNIQUE(account_id,revision),
 FOREIGN KEY(workspace_id,account_id) REFERENCES finance_accounts(workspace_id,id)
);
CREATE VIEW finance_managed_accounts AS
 SELECT a.*,COALESCE(c.label,a.label) AS current_label,COALESCE(c.archived,0) AS archived,COALESCE(c.revision,0) AS revision,b.balance_sen,
 NOT EXISTS(SELECT 1 FROM finance_events e WHERE e.workspace_id=a.workspace_id AND (e.source_id=a.id OR e.destination_id=a.id) AND e.kind NOT IN ('opening','reversal')) AND NOT EXISTS(SELECT 1 FROM finance_events r JOIN finance_events e ON e.id=r.related_id WHERE r.kind='reversal' AND (r.source_id=a.id OR r.destination_id=a.id) AND e.kind<>'opening') AS opening_only
 FROM finance_accounts a JOIN finance_account_balances b ON b.id=a.id
 LEFT JOIN finance_account_changes c ON c.account_id=a.id AND c.revision=(SELECT MAX(revision) FROM finance_account_changes WHERE account_id=a.id);
CREATE TRIGGER finance_change_guard BEFORE INSERT ON finance_account_changes BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM workspace_members m JOIN auth_allowed_users u ON u.subject=m.user_id AND u.enabled=1 WHERE m.workspace_id=NEW.workspace_id AND m.user_id=NEW.actor_id) THEN RAISE(ABORT,'finance membership') END;
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM finance_managed_accounts a WHERE a.id=NEW.account_id AND a.workspace_id=NEW.workspace_id AND a.purpose='wedding' AND a.visibility='shared' AND a.revision+1=NEW.revision AND a.balance_sen=NEW.before_sen AND NEW.event_watermark=COALESCE((SELECT MAX(event_seq) FROM finance_events),0) AND
 ((NEW.action='rename' AND a.archived=0 AND NEW.archived=0 AND NEW.after_sen=a.balance_sen AND NEW.label<>a.current_label)
 OR (NEW.action='correct' AND a.archived=0 AND NEW.archived=0 AND a.opening_only=1 AND NEW.after_sen<>a.balance_sen AND NEW.label=a.current_label)
 OR (NEW.action='reset' AND a.archived=0 AND NEW.archived=1 AND a.opening_only=1 AND NEW.after_sen=0 AND NEW.label=a.current_label AND (SELECT count(*) FROM finance_managed_accounts x WHERE x.workspace_id=a.workspace_id AND x.purpose='wedding' AND x.visibility='shared' AND x.archived=0)=1)
 OR (NEW.action='archive' AND a.archived=0 AND NEW.archived=1 AND a.balance_sen=0 AND NEW.after_sen=0 AND NEW.label=a.current_label)
 OR (NEW.action='restore' AND a.archived=1 AND NEW.archived=0 AND a.balance_sen=0 AND NEW.after_sen=0 AND NEW.label=a.current_label AND NOT EXISTS(SELECT 1 FROM finance_managed_accounts x WHERE x.workspace_id=a.workspace_id AND x.purpose='wedding' AND x.visibility='shared' AND x.archived=0)))) THEN RAISE(ABORT,'finance change conflict') END;
END;
CREATE TRIGGER finance_change_apply AFTER INSERT ON finance_account_changes WHEN NEW.action IN ('correct','reset') BEGIN
 INSERT INTO finance_events(id,workspace_id,actor_id,request_key,kind,amount_sen,source_id,related_id,created_at)
 SELECT NEW.reverse_id,NEW.workspace_id,NEW.actor_id,NEW.reverse_id,'reversal',e.amount_sen,NEW.account_id,e.id,NEW.created_at FROM finance_events e WHERE e.workspace_id=NEW.workspace_id AND e.destination_id=NEW.account_id AND e.kind='opening' AND NOT EXISTS(SELECT 1 FROM finance_events r WHERE r.related_id=e.id AND r.kind='reversal');
 INSERT INTO finance_events(id,workspace_id,actor_id,request_key,kind,amount_sen,destination_id,created_at)
 SELECT NEW.opening_id,NEW.workspace_id,NEW.actor_id,NEW.opening_id,'opening',NEW.after_sen,NEW.account_id,NEW.created_at WHERE NEW.after_sen>0;
 SELECT CASE WHEN (SELECT balance_sen FROM finance_account_balances WHERE id=NEW.account_id)<>NEW.after_sen THEN RAISE(ABORT,'finance correction mismatch') END;
END;
CREATE TRIGGER finance_change_no_update BEFORE UPDATE ON finance_account_changes BEGIN SELECT RAISE(ABORT,'finance immutable change'); END;
CREATE TRIGGER finance_change_no_delete BEFORE DELETE ON finance_account_changes BEGIN SELECT RAISE(ABORT,'finance immutable change'); END;
CREATE TRIGGER finance_archived_event_guard BEFORE INSERT ON finance_events BEGIN
 SELECT CASE WHEN EXISTS(SELECT 1 FROM finance_managed_accounts a WHERE a.archived=1 AND (a.id=NEW.source_id OR a.id=NEW.destination_id)) AND NOT EXISTS(SELECT 1 FROM finance_account_changes c WHERE c.action='reset' AND c.reverse_id=NEW.id AND c.account_id=NEW.source_id AND c.revision=(SELECT MAX(revision) FROM finance_account_changes WHERE account_id=c.account_id)) THEN RAISE(ABORT,'finance archived account') END;
END;
