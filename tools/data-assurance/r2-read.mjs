// Read-only Cloudflare REST R2 source for the offline archive runner.
const root='https://api.cloudflare.com/client/v4/accounts/';
export function createR2ReadTransport({accountId,bucketName,token,fetcher=fetch}){
 if(!/^[a-f0-9]{32}$/i.test(accountId)||!(/^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$/).test(bucketName)||typeof token!=='string'||!token||/\s/.test(token))throw Error('Invalid backup source configuration');
 const base=root+accountId+'/r2/buckets/'+bucketName+'/objects';
 const get=url=>fetcher(url,{method:'GET',redirect:'error',headers:{authorization:'Bearer '+token},signal:AbortSignal.timeout(30000)});
 return {
  async list({limit=1000,cursor}={}){
   if(!Number.isSafeInteger(limit)||limit<1||limit>1000||cursor!==undefined&&(typeof cursor!=='string'||cursor.length>4096))throw Error('Invalid inventory cursor');
   const params=new URLSearchParams({per_page:String(limit)});if(cursor){if(cursor.startsWith('after:'))params.set('start_after',cursor.slice(6));else if(cursor.startsWith('cursor:'))params.set('cursor',cursor.slice(7));else throw Error('Invalid inventory cursor')}
   const response=await get(base+'?'+params);if(!response.ok)throw Error('Backup inventory failed');
   const data=await response.json();if(data?.success!==true||!Array.isArray(data.result)||data.result.length>limit)throw Error('Backup inventory rejected');
   const objects=data.result.map(o=>({key:o.key,size:o.size}));
   if(objects.some((o,i)=>typeof o.key!=='string'||!o.key||i>0&&objects[i-1].key>=o.key||cursor?.startsWith('after:')&&o.key<=cursor.slice(6)))throw Error('Backup inventory order rejected');
   if(data.result_info&&typeof data.result_info.is_truncated==='boolean'){
    const next=data.result_info.cursor;
    if(data.result_info.is_truncated&&(!next||typeof next!=='string'))throw Error('Backup cursor missing');
    return {objects,truncated:data.result_info.is_truncated,cursor:next?'cursor:'+next:undefined};
   }
   // Observed real API returns no result_info. Enumerate until a confirmed empty page.
   return {objects,truncated:objects.length>0,cursor:objects.length?'after:'+objects.at(-1).key:undefined};
  },
  async get(key){
   if(typeof key!=='string'||!/^journey\/v1\/[a-f0-9]{64}\.jpg$/.test(key))throw Error('Invalid media key');
   const response=await get(base+'/'+encodeURIComponent(key));
   if(response.status===404)return null;if(!response.ok||!response.body)throw Error('Backup photo read failed');
   const reader=response.body.getReader(),chunks=[];let size=0;
   try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>2000000){await reader.cancel();throw Error('Backup photo exceeds bound')}chunks.push(Buffer.from(value))}}finally{reader.releaseLock()}
   const bytes=Buffer.concat(chunks,size);return {size,arrayBuffer:async()=>bytes};
  }
 };
}
