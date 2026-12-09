-- 010: Additive contribution attribution. Self-attribution is explicit, never inferred
-- from existing actor_id. The original ledger remains the sole balance authority.
CREATE TABLE finance_contribution_attributions (
 event_id TEXT PRIMARY KEY NOT NULL,
 workspace_id TEXT NOT NULL,
 contributor_id TEXT NOT NULL REFERENCES profiles(user_id),
 FOREIGN KEY(workspace_id,event_id) REFERENCES finance_events(workspace_id,id)
);
CREATE TRIGGER finance_attribution_guard BEFORE INSERT ON finance_contribution_attributions BEGIN
 SELECT CASE WHEN NOT EXISTS(SELECT 1 FROM finance_events e JOIN finance_accounts a ON a.workspace_id=e.workspace_id AND a.id=e.destination_id JOIN workspace_members m ON m.workspace_id=e.workspace_id AND m.user_id=NEW.contributor_id JOIN auth_allowed_users u ON u.subject=m.user_id AND u.enabled=1 WHERE e.workspace_id=NEW.workspace_id AND e.id=NEW.event_id AND e.kind='contribution' AND e.actor_id=NEW.contributor_id AND a.visibility='shared' AND a.purpose='wedding' AND NOT EXISTS(SELECT 1 FROM finance_events r WHERE r.workspace_id=e.workspace_id AND r.related_id=e.id AND r.kind='reversal' AND r.actor_id<>NEW.contributor_id)) THEN RAISE(ABORT,'finance invalid attribution') END;
END;
CREATE TRIGGER finance_attribution_no_update BEFORE UPDATE ON finance_contribution_attributions BEGIN SELECT RAISE(ABORT,'finance immutable attribution'); END;
CREATE TRIGGER finance_attribution_no_delete BEFORE DELETE ON finance_contribution_attributions BEGIN SELECT RAISE(ABORT,'finance immutable attribution'); END;
CREATE TRIGGER finance_attributed_reversal_guard BEFORE INSERT ON finance_events WHEN NEW.kind='reversal' BEGIN
 SELECT CASE WHEN EXISTS(SELECT 1 FROM finance_contribution_attributions c WHERE c.workspace_id=NEW.workspace_id AND c.event_id=NEW.related_id AND c.contributor_id<>NEW.actor_id) THEN RAISE(ABORT,'finance attribution owner') END;
END;
