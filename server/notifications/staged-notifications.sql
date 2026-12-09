-- Staged only: no production migration or push credentials.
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
