// Private Node operator only. Inject the reviewed S3 class from @aws-sdk/client-s3 v3.
// The account is fixed here. A listing never decides where the next request goes.
import {createHash} from 'node:crypto';

const photoKey=/^journey\/v1\/[a-f0-9]{64}\.jpg$/;
const maxBytes=2_000_000;
const validKey=key=>typeof key==='string'&&photoKey.test(key);
const validSize=size=>Number.isSafeInteger(size)&&size>0&&size<=maxBytes;
const validCursor=v=>typeof v==='string'&&v.length>0&&v.length<=4096;
const options=()=>({abortSignal:AbortSignal.timeout(30_000)});
function check(value){if(!value)throw Error('Invalid object reader configuration or response')}

export function createR2S3ReadTransport({accountId,bucketName,S3,accessKeyId,secretAccessKey}){
 check(typeof accountId==='string'&&/^[a-f0-9]{32}$/.test(accountId));
 check(typeof bucketName==='string'&&/^[a-z0-9][a-z0-9-]{1,62}[a-z0-9]$/.test(bucketName));
 check(typeof S3==='function'&&typeof accessKeyId==='string'&&/^[a-f0-9]{32}$/.test(accessKeyId));
 check(typeof secretAccessKey==='string'&&/^[a-f0-9]{64}$/.test(secretAccessKey));
 let client;
 try{
  client=new S3({
   endpoint:'https://'+accountId+'.r2.cloudflarestorage.com',
   credentials:{accessKeyId,secretAccessKey},region:'auto',forcePathStyle:true,
   followRegionRedirects:false,maxAttempts:1
  });
 }catch{throw Error('Cannot start object reader')}
 return {
  async list({limit=1000,cursor}={}){
   check(Number.isSafeInteger(limit)&&limit>=1&&limit<=1000);
   check(cursor===undefined||validCursor(cursor));
   try{
    // List the entire bucket. Unknown objects must stop a recovery checkpoint.
    const page=await client.listObjectsV2({Bucket:bucketName,MaxKeys:limit,
     ...(cursor===undefined?{}:{ContinuationToken:cursor})},options());
    const {Contents:items=[],IsTruncated:truncated,NextContinuationToken:next}=page;
    check(page.$metadata?.httpStatusCode===200&&page.Name===bucketName&&typeof truncated==='boolean');
    check(Array.isArray(items)&&items.length<=limit&&items.length===page.KeyCount);
    check(!page.CommonPrefixes?.length&&!page.Prefix&&!page.Delimiter);
    check(truncated?items.length>0&&validCursor(next)&&next!==cursor:next===undefined);
    const objects=items.map(({Key:key,Size:size},i)=>{
     check(validKey(key)&&validSize(size)&&(i===0||items[i-1].Key<key));
     return {key,size};
    });
    return {objects,truncated,...(truncated?{cursor:next}:{})};
   }catch{throw Error('Scoped photo inventory failed')}
  },
  async get(key){
   check(validKey(key));
   let body;
   try{
    const result=await client.getObject({Bucket:bucketName,Key:key},options());
    body=result.Body;
    check(result.$metadata?.httpStatusCode===200&&validSize(result.ContentLength));
    const chunks=[];let size=0;
    for await(const chunk of body){
     check(chunk instanceof Uint8Array);
     size+=chunk.byteLength;check(size<=result.ContentLength);
     if(chunk.byteLength)chunks.push(Buffer.from(chunk));
    }
    check(size===result.ContentLength);
    const bytes=Buffer.concat(chunks,size);
    check(createHash('sha256').update(bytes).digest('hex')===result.Metadata?.sha256);
    return {size,arrayBuffer:async()=>bytes};
   }catch{
    try{body?.destroy?.()}catch{}
    throw Error('Scoped photo read failed');
   }
  },
  close(){client.destroy()}
 };
}
