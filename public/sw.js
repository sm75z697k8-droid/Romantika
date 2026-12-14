// No fetch handler, offline shell, CacheStorage, IndexedDB, credentials or private data.
self.addEventListener('push',event=>{
 let data;try{data=event.data?.json();}catch{return;}
 if(data?.v!==1||typeof data.tag!=='string'||!/^[a-f0-9]{32}$/.test(data.tag)||typeof data.badge!=='boolean'||Object.keys(data).length!==3)return;
 event.waitUntil((async()=>{await self.registration.showNotification('Romantika',{body:'You have a new update in Romantika.',tag:data.tag,icon:'/brand/app-icon-192.png',renotify:false});try{if(data.badge)await self.navigator?.setAppBadge?.();else await self.navigator?.clearAppBadge?.();}catch{/* optional OS capability */}})());
});
// A tap carries only an intent. Never navigate to a URL from the payload,
// reload an editor, or send an event identifier to a client.
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 event.waitUntil((async()=>{
  const target=new URL('/app#notifications',self.location.origin).href;
  const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  for(const client of windows){
   const url=new URL(client.url);
   if(url.origin!==self.location.origin||url.pathname!=='/app'||client.frameType==='nested')continue;
   try{
    await client.focus();
    client.postMessage('romantika:open-inbox');
    return;
   }catch{/* A window may have closed between enumeration and focus. */}
  }
  await self.clients.openWindow(target);
 })());
});
