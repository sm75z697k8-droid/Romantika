export type InvitationStatus={status:'pending'|'expired'|'revoked'|'connected';expiresAt:number};
export type ConnectionState='connected'|'unavailable'|'unknown'|'none'|'revoked'|'expired'|'pending';
export function connectionState(input:{role:'owner'|'partner';partner:string|null;invitation:InvitationStatus|null;checked:boolean;now:number}):ConnectionState;
export function parseInvitationStatus(data:unknown):{invitation:InvitationStatus|null;serverTime:number};
