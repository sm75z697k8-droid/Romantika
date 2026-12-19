// The pre-Journey V4 format only. This module is also used by the iPhone
// verifier. No arbitrary table, column, query or target is accepted.
export const fields = {
  auth_allowed_users: 'subject',
  profiles: 'user_id display_name locale onboarding_step created_at updated_at',
  workspaces: 'id owner_id anniversary wedding_date created_at updated_at',
  workspace_members: 'user_id workspace_id role joined_at',
  finance_accounts: 'id workspace_id created_by label purpose visibility created_at',
  finance_events: 'event_seq id workspace_id actor_id request_key kind amount_sen source_id destination_id related_id created_at',
  finance_goals: 'workspace_id revision actor_id target_sen created_at',
  finance_account_changes: 'change_seq request_key workspace_id account_id actor_id revision action label archived before_sen after_sen keep_target goal_revision event_watermark reverse_id opening_id created_at',
  finance_contribution_attributions: 'event_id workspace_id contributor_id'
};
const integers = new Set('onboarding_step created_at updated_at joined_at event_seq amount_sen revision target_sen change_seq archived before_sen after_sen keep_target goal_revision event_watermark'.split(' '));
const optional = new Set('anniversary wedding_date source_id destination_id related_id target_sen'.split(' '));
function requireRecord(ok) { if (!ok) throw Error('Invalid checkpoint'); }
function hasFields(obj, names) {
  requireRecord(obj && typeof obj === 'object' && !Array.isArray(obj)
    && Object.keys(obj).length === names.length && names.every(k => Object.hasOwn(obj,k)));
}
export function validateSnapshot(snapshot) {
  hasFields(snapshot, ['format','data']);
  requireRecord(snapshot.format === 'romantika-durable-v4');
  const data = snapshot.data;
  hasFields(data, Object.keys(fields));
  for (const [table, list] of Object.entries(fields)) {
    const rows = data[table], columns = list.split(' ');
    requireRecord(Array.isArray(rows) && rows.length <= 10000);
    for (const row of rows) {
      hasFields(row, columns);
      for (const name of columns) {
        const value = row[name];
        if (value === null && optional.has(name)) continue;
        if (integers.has(name)) {
          requireRecord(Number.isSafeInteger(value) && value >= 0);
          if (name === 'target_sen') requireRecord(value >= 1 && value <= 1000000000000);
        } else requireRecord(typeof value === 'string' && value.length > 0 && value.length <= 1024 && !value.includes('\0'));
      }
    }
  }
  requireRecord(data.workspaces.length === 1 && data.profiles.length >= 1);
  const w = data.workspaces[0], members = data.workspace_members;
  requireRecord(members.length >= 1 && members.length <= 2 && members.every(m => m.workspace_id === w.id));
  requireRecord(members.filter(m => m.role === 'owner' && m.user_id === w.owner_id).length === 1);
  requireRecord(members.every(m => m.role === 'owner' ? m.user_id === w.owner_id :
    m.role === 'partner' && m.user_id !== w.owner_id));
  requireRecord(members.every(m => data.profiles.some(p => p.user_id === m.user_id)));
  requireRecord(data.profiles.every(p => data.auth_allowed_users.some(u => u.subject === p.user_id)
    && p.onboarding_step === (members.some(m => m.user_id === p.user_id) ? members.length + 1 : 1)));
  for (const key of Object.keys(fields).filter(t => t.startsWith('finance_'))) {
    requireRecord(data[key].every(row => row.workspace_id === w.id));
  }
  return true;
}
