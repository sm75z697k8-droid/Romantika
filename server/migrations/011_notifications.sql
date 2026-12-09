-- Additive private notification inbox. Activate only after release gates.
CREATE TABLE notification_preferences (
 workspace_id TEXT NOT NULL REFERENCES workspaces(id),
 recipient_id TEXT NOT NULL REFERENCES profiles(user_id),
 joined_at INTEGER NOT NULL,
 revision INTEGER NOT NULL CHECK(typeof(revision)='integer' AND revision>0),
 contributions INTEGER NOT NULL CHECK(contributions IN (0,1)),
 corrections INTEGER NOT NULL CHECK(corrections IN (0,1)),
 show_amounts INTEGER NOT NULL CHECK(show_amounts IN (0,1)),
 badge INTEGER NOT NULL CHECK(badge IN (0,1)),
 contribution_after INTEGER NOT NULL CHECK(contribution_after>=0),
 correction_after INTEGER NOT NULL CHECK(correction_after>=0),
 PRIMARY KEY(workspace_id,recipient_id,joined_at)
);
CREATE TABLE notification_inbox (
 workspace_id TEXT NOT NULL,
 recipient_id TEXT NOT NULL,
 joined_at INTEGER NOT NULL,
 event_id TEXT NOT NULL,
 read_at INTEGER CHECK(read_at IS NULL OR (typeof(read_at)='integer' AND read_at>=0)),
 PRIMARY KEY(workspace_id,recipient_id,joined_at,event_id),
 FOREIGN KEY(workspace_id,recipient_id,joined_at) REFERENCES notification_preferences(workspace_id,recipient_id,joined_at) ON DELETE CASCADE,
 FOREIGN KEY(workspace_id,event_id) REFERENCES finance_events(workspace_id,id) ON DELETE CASCADE
);
CREATE INDEX notification_unread ON notification_inbox(workspace_id,recipient_id,joined_at,read_at);
-- Only explicit shared wedding contributions and their linked reversals.
-- Opening balances, legacy unallocated events and other ledger kinds are absent.
CREATE VIEW notification_eligible_events AS
 SELECT e.workspace_id,e.id AS event_id,e.event_seq,e.created_at,e.kind,e.amount_sen,c.contributor_id AS sender_id
 FROM finance_events e
 JOIN finance_contribution_attributions c ON c.workspace_id=e.workspace_id AND c.event_id=CASE WHEN e.kind='contribution' THEN e.id ELSE e.related_id END
 JOIN finance_events o ON o.workspace_id=c.workspace_id AND o.id=c.event_id AND o.kind='contribution'
 JOIN finance_accounts a ON a.workspace_id=o.workspace_id AND a.id=o.destination_id AND a.purpose='wedding' AND a.visibility='shared'
 WHERE e.kind IN ('contribution','reversal') AND e.actor_id=c.contributor_id;

-- Database defense in depth: the inbox cannot contain self-addressed, unallocated,
-- cross-workspace or pre-opt-in events even if a future caller bypasses the projection.
CREATE TRIGGER notification_inbox_guard BEFORE INSERT ON notification_inbox BEGIN
 SELECT CASE WHEN NOT EXISTS(
  SELECT 1 FROM notification_preferences p
  JOIN workspace_members m ON m.workspace_id=p.workspace_id AND m.user_id=p.recipient_id AND m.joined_at=p.joined_at
  JOIN auth_allowed_users u ON u.subject=m.user_id AND u.enabled=1
  JOIN notification_eligible_events e ON e.workspace_id=p.workspace_id AND e.event_id=NEW.event_id
  JOIN workspace_members sender ON sender.workspace_id=e.workspace_id AND sender.user_id=e.sender_id AND sender.joined_at<=e.created_at
  JOIN auth_allowed_users su ON su.subject=sender.user_id AND su.enabled=1
  WHERE p.workspace_id=NEW.workspace_id AND p.recipient_id=NEW.recipient_id AND p.joined_at=NEW.joined_at
  AND e.sender_id<>p.recipient_id AND e.created_at>=p.joined_at
  AND ((e.kind='contribution' AND p.contributions=1 AND e.event_seq>p.contribution_after) OR (e.kind='reversal' AND p.corrections=1 AND e.event_seq>p.correction_after))
 ) OR NEW.read_at IS NOT NULL THEN RAISE(ABORT,'invalid notification recipient or event') END;
END;
CREATE TRIGGER notification_inbox_read_only BEFORE UPDATE ON notification_inbox BEGIN
 SELECT CASE WHEN NEW.workspace_id<>OLD.workspace_id OR NEW.recipient_id<>OLD.recipient_id OR NEW.joined_at<>OLD.joined_at OR NEW.event_id<>OLD.event_id OR (OLD.read_at IS NOT NULL AND NEW.read_at IS NOT OLD.read_at) OR NEW.read_at IS NULL THEN RAISE(ABORT,'immutable notification identity or read state') END;
END;
