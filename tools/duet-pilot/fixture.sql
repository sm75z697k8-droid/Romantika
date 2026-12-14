-- Empty isolated pilot database only, after migrations 001 to 009.
INSERT INTO auth_allowed_users VALUES('pilot-owner',1),('pilot-partner',1);
INSERT INTO profiles VALUES('pilot-owner','Test Owner','en',1,100,101),('pilot-partner','Test Partner','en',1,100,101);
INSERT INTO workspaces VALUES('pilot-space','pilot-owner',NULL,NULL,102,103);
INSERT INTO workspace_invitations VALUES('pilot-space','test-invite','test-invite-hash','synthetic@example.test',104,86504,NULL,NULL,NULL);
UPDATE workspace_invitations SET accepted_at=105,accepted_by='pilot-partner' WHERE workspace_id='pilot-space';
INSERT INTO finance_accounts(id,workspace_id,created_by,label,purpose,visibility,created_at)
VALUES('aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa','pilot-space','pilot-owner','Test fund','wedding','shared',106);
