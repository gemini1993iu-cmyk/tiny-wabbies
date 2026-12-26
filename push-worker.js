/* Imported by the existing app service worker, sharing its installation and scope. */
const TW_PUSH_KINDS=new Set(['message','status','call','ai','test']);
self.addEventListener('push',event=>{
  event.waitUntil((async()=>{
    let data;try{data=event.data?.json();}catch{return;}
    if(!data||!TW_PUSH_KINDS.has(data.kind)||!data.id)return;
    if(Number(data.expiresAt)<=Date.now())return;
    const scope=new URL(self.registration.scope);
    await self.registration.showNotification(data.title==='Wr Wabby'?'Wr Wabby':'Tiny Wabbies',{
      body:String(data.body||'You have a new update.').slice(0,160),
      icon:new URL('icon-192.png',scope).href,
      tag:'wabbie-'+data.kind+'-'+data.id,renotify:false,
      data:{kind:data.kind,id:String(data.id)},
    });
  })());
});
self.addEventListener('notificationclick',event=>{
  event.notification.close();
  event.waitUntil((async()=>{
    const data=event.notification.data||{};
    const scope=new URL(self.registration.scope);
    const url=new URL(scope);
    if(TW_PUSH_KINDS.has(data.kind)){url.searchParams.set('push',data.kind);url.searchParams.set('id',String(data.id||''));}
    const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
    const existing=windows.find(c=>{const u=new URL(c.url);return u.origin===scope.origin&&u.pathname.startsWith(scope.pathname);});
    if(existing){
      try{await existing.focus();existing.postMessage({type:'tw-push-open',kind:data.kind,id:data.id});return;}catch{}
    }
    await self.clients.openWindow(url.href);
  })());
});
