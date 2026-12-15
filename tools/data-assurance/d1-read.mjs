// Read-only administrative transport; no deployment, no D1 or R2 writes.
// Real credentials are provided in-memory by an operator, not a repository,
// browser app, command-line argument, chat transcript or CI log.
const root='https://api.cloudflare.com/client/v4/accounts/';
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
export function createD1ReadTransport({accountId,databaseId,token,fetcher=fetch}){
 if(!/^[a-f0-9]{32}$/i.test(accountId)||!uuid.test(databaseId)||typeof token!=='string'||!token||/\s/.test(token))throw Error('Invalid backup source configuration');
 return async sql=>{
  // Only exact capture queries are supplied by captureDurableSnapshot.
  if(typeof sql!=='string'||!/^SELECT\s/i.test(sql)||/[;]|--|\/\*/.test(sql))throw Error('Read-only query required');
  const response=await fetcher(root+accountId+'/d1/database/'+databaseId+'/query',{method:'POST',redirect:'error',headers:{authorization:'Bearer '+token,'content-type':'application/json'},body:JSON.stringify({sql}),signal:AbortSignal.timeout(30000)});
  if(!response.ok)throw Error('Backup source read failed');
  const body=await response.json(),result=body?.result;
  if(body?.success!==true||!Array.isArray(result)||result.length!==1||result[0].success!==true||result[0].meta?.changed_db===true||!Array.isArray(result[0].results))throw Error('Backup source response rejected');
  return result[0].results;
 };
}
