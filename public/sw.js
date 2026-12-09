// No fetch handler, offline shell, CacheStorage, IndexedDB, credentials or private data.
self.addEventListener('push',event=>{
 let data;try{data=event.data?.json();}catch{return;}
 if(data?.v!==1||typeof data.tag!=='string'||!/^[a-f0-9]{32}$/.test(data.tag)||typeof data.badge!=='boolean'||Object.keys(data).length!==3)return;
 event.waitUntil((async()=>{await self.registration.showNotification('Romantika',{body:'You have a new update in Romantika.',tag:data.tag,icon:'/brand/app-icon-192.png',renotify:false});try{if(data.badge)await self.navigator?.setAppBadge?.();else await self.navigator?.clearAppBadge?.();}catch{/* optional OS capability */}})());
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 event.waitUntil((async()=>{
  const target=new URL('/app#home',self.location.origin).href;
  const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  for(const client of windows){if(new URL(client.url).origin===self.location.origin&&new URL(client.url).pathname==='/app'){await client.focus();return;}}
  await self.clients.openWindow(target);
 })());
});
