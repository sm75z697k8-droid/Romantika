import {captureDurableSnapshot,exportJourneyArchive,snapshot,sealSnapshot} from './rehearsal.mjs';
import {createD1ReadTransport} from './d1-read.mjs';
import {createR2ReadTransport} from './r2-read.mjs';
import {withArchiveKey} from './archive-key.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
// Manual read-only integration. Invoke only on an independently frozen
// snapshot/bucket, from a trusted private operator environment. No secrets logged.
// A fresh output root is mandatory. No live restore or maintenance activation.
export async function createCloudflareBackup({accountId,databaseId,bucketName,d1Token,r2Token,directory,keyFd,journey=false,notifications=true,quiescent=false,fetcher=fetch}){
 if(quiescent!==true)throw Error('Frozen source required');
 return withArchiveKey(keyFd,async key=>{
  const query=createD1ReadTransport({accountId,databaseId,token:d1Token,fetcher});
  const db=await captureDurableSnapshot({query,journey,notifications,quiescent});
  try{
   if(journey){
    const source=createR2ReadTransport({accountId,bucketName,token:r2Token,fetcher});
    return await exportJourneyArchive({db,source,directory,key});
   }
   const envelope=sealSnapshot(snapshot(db),key);await mkdir(directory,{mode:0o700});
   await writeFile(join(directory,'metadata.json'),JSON.stringify(envelope),{flag:'wx',mode:0o600});
   return {photos:0,bytes:0};
  }finally{db.close()}
 });
}
