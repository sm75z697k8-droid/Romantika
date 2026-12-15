// Read-only Cloudflare REST R2 source for the offline archive runner.
const root='https://api.cloudflare.com/client/v4/accounts/';
export function createR2ReadTransport({accountId,bucketName,token,fetcher=fetch}){
 if(!/^[a-f0-9]{32}$/i.test(accountId)||!(/^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$/).test(bucketName)||typeof token!=='string'||!token||/\s/.test(token))throw Error('Invalid backup source configuration');
 const base=root+accountId+'/r2/buckets/'+bucketName+'/objects';
 const get=url=>fetcher(url,{method:'GET',redirect:'error',headers:{authorization:'Bearer '+token},signal:AbortSignal.timeout(30000)});
 return {
  async list({limit=1000,cursor}={}){
   if(!Number.isSafeInteger(limit)||limit<1||limit>1000||cursor!==undefined&&(typeof cursor!=='string'||cursor.length>4096))throw Error('Invalid inventory cursor');
   const params=new URLSearchParams({per_page:String(limit)});if(cursor)params.set('cursor',cursor);
   const response=await get(base+'?'+params);if(!response.ok)throw Error('Backup inventory failed');
   const data=await response.json();if(data?.success!==true||!Array.isArray(data.result)||data.result.length>limit||typeof data.result_info?.is_truncated!=='boolean')throw Error('Backup inventory rejected');
   return {objects:data.result.map(o=>({key:o.key,size:o.size})),truncated:data.result_info.is_truncated,cursor:data.result_info.cursor};
  },
  async get(key){
   if(typeof key!=='string'||!/^journey\/v1\/[a-f0-9]{64}\.jpg$/.test(key))throw Error('Invalid media key');
   const response=await get(base+'/'+key.split('/').map(encodeURIComponent).join('/'));
   if(response.status===404)return null;if(!response.ok||!response.body)throw Error('Backup photo read failed');
   const reader=response.body.getReader(),chunks=[];let size=0;
   try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>2000000){await reader.cancel();throw Error('Backup photo exceeds bound')}chunks.push(Buffer.from(value))}}finally{reader.releaseLock()}
   const bytes=Buffer.concat(chunks,size);return {size,arrayBuffer:async()=>bytes};
  }
 };
}
