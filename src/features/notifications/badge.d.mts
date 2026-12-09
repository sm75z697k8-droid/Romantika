export function syncBadge(target:{setAppBadge?:(count?:number)=>Promise<void>;clearAppBadge?:()=>Promise<void>}|undefined,count:number,enabled?:boolean):Promise<void>;
