import {captureDurableSnapshot,exportJourneyArchive,snapshot,sealSnapshot} from './rehearsal.mjs';
import {createD1ReadTransport} from './d1-read.mjs';
import {createR2ReadTransport} from './r2-read.mjs';
import {createR2S3ReadTransport} from './r2-s3-read.mjs';
import {withArchiveKey} from './archive-key.mjs';
import {withNewOwnerKey,checkArchiveLocations} from './owner-key.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';

// No live restore or maintenance activation. A whole-app freeze is external.
// The original descriptor/REST integration is retained for compatibility.
export async function createCloudflareBackup(options){
 const {accountId,databaseId,bucketName,d1Token,r2Token,r2S3,directory,keyFd,ownerKey,
  journey=false,notifications=true,quiescent=false,fetcher=fetch}=options;
 let source;
 try{
  if(quiescent!==true)throw Error('Frozen source required');
  if((keyFd===undefined)===(ownerKey===undefined))throw Error('Choose one key source');
  if(ownerKey!==undefined){
   if(notifications!==false)throw Error('Owner checkpoint requires disabled notifications');
   checkArchiveLocations(ownerKey,directory);
  }
  if(journey&&r2S3!==undefined&&r2Token!==undefined)throw Error('Ambiguous photo credentials');
  if(ownerKey!==undefined&&(r2Token!==undefined||journey&&r2S3===undefined||!journey&&r2S3!==undefined)){
   throw Error('Owner backups require scoped S3 access for Journey only');
  }
  const query=createD1ReadTransport({accountId,databaseId,token:d1Token,fetcher});
  if(journey){
   source=r2S3!==undefined
    ?createR2S3ReadTransport({...r2S3,accountId,bucketName})
    :createR2ReadTransport({accountId,bucketName,token:r2Token,fetcher});
  }
  async function capture(key){
   const db=await captureDurableSnapshot({query,journey,notifications,quiescent});
   try{
    if(journey)return await exportJourneyArchive({db,source,directory,key});
    const envelope=sealSnapshot(snapshot(db),key);
    await mkdir(directory,{mode:0o700});
    await writeFile(join(directory,'metadata.json'),JSON.stringify(envelope),{flag:'wx',mode:0o600});
    return {photos:0,bytes:0};
   }finally{db.close()}
  }
  return ownerKey===undefined?await withArchiveKey(keyFd,capture):await withNewOwnerKey(ownerKey,capture);
 }finally{
  for(const value of [ownerKey?.password,ownerKey?.confirmation])if(Buffer.isBuffer(value))value.fill(0);
  source?.close?.();
 }
}
