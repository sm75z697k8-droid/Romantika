// Only server-projected status; never infer an invitation from a missing partner.
export function connectionState({role,partner,invitation,checked,now}){
 if(partner)return 'connected';
 if(role!=='owner')return 'unavailable';
 if(!checked)return 'unknown';
 if(invitation===null)return 'none';
 if(invitation?.status==='revoked')return 'revoked';
 if(invitation?.status==='expired')return 'expired';
 if(invitation?.status==='pending'&&Number.isFinite(invitation.expiresAt))return invitation.expiresAt<=now?'expired':'pending';
 return 'unavailable';
}
export function parseInvitationStatus(data){
 if(!data||!Number.isFinite(data.serverTime))throw Error('Invalid status');
 const v=data.invitation;
 if(v===null)return {invitation:null,serverTime:data.serverTime};
 if(!v||!['pending','expired','revoked','connected'].includes(v.status)||!Number.isFinite(v.expiresAt))throw Error('Invalid status');
 return {invitation:{status:v.status,expiresAt:v.expiresAt},serverTime:data.serverTime};
}
