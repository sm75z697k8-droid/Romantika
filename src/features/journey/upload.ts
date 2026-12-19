// J2: normalize photographs on the device and upload one at a time.
export const MAX_SOURCE_BYTES=20000000,MAX_UPLOAD_BYTES=2000000;
export type PreparedPhoto={blob:Blob;requestKey:string};
export async function prepareJourneyPhoto(file:File):Promise<PreparedPhoto>{
 if(file.size===0||file.size>MAX_SOURCE_BYTES||!/^image\/(jpeg|png|webp|heic|heif)$/i.test(file.type))throw Error('unsupported_image');
 const url=URL.createObjectURL(file),image=new Image();
 try{
  image.src=url;await image.decode();
  if(!image.naturalWidth||!image.naturalHeight||image.naturalWidth*image.naturalHeight>64000000)throw Error('image_dimensions');
  const ratio=Math.min(1,1600/Math.max(image.naturalWidth,image.naturalHeight)),canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(image.naturalWidth*ratio));canvas.height=Math.max(1,Math.round(image.naturalHeight*ratio));
  const ctx=canvas.getContext('2d');if(!ctx)throw Error('image_unavailable');
  ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);
  for(const quality of [.86,.72,.58,.44]){
   const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/jpeg',quality));
   if(blob?.type==='image/jpeg'&&blob.size>0&&blob.size<=MAX_UPLOAD_BYTES)return {blob,requestKey:Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('')};
  }
  throw Error('image_too_large');
 }finally{URL.revokeObjectURL(url)}
}
export async function uploadJourneyPhoto(photo:PreparedPhoto,date:string,signal?:AbortSignal){
 const response=await fetch('/api/journey?date='+encodeURIComponent(date),{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'content-type':'image/jpeg','x-journey-request':photo.requestKey},body:photo.blob,signal});
 const data=await response.json().catch(()=>null);
 if(!response.ok||typeof data?.id!=='string'||!/^[a-f0-9]{64}$/.test(data.id)||data.date!==date)throw Error(typeof data?.error==='string'?data.error:'upload_unconfirmed');
 return {id:data.id as string,date:data.date as string};
}
