/* Imported by sw.js. Web Push and open-tab Realtime events share this one display path. */
const TW_PUSH_KINDS=new Set(['message','status','call','ai','test']);
const pushScope=new URL(self.registration.scope);
const stateKey=new URL('./.tw-notification-state',pushScope).href;
const profileKey=new URL('./.tw-notification-profile',pushScope).href;
const tagFor=(kind,id)=>'wabbie-'+kind+'-'+id;
const messageKind=k=>k==='message'||k==='ai';
const pushDay=86400000;
let work=Promise.resolve(),lastState;
const queue=fn=>{
  const task=work.then(fn);
  work=task.catch(()=>{});
  return task;
};
// Keep IDs and expiry times only. Serializing operations also handles a read racing a push.
async function readPushState(){
  if(lastState)return lastState;
  try{
    const store=await caches.open('tw-notifications-v1');
    const r=await store.match(stateKey);
    if(r)lastState=await r.json();
  }catch{}
  return lastState ||= {seen:{},shown:{}};
}
async function savePushState(s){
  for(const group of [s.seen,s.shown]){
    for(const tag of Object.keys(group))if(group[tag]<=Date.now())delete group[tag];
  }
  try{
    const store=await caches.open('tw-notifications-v1');
    await store.put(stateKey,new Response(JSON.stringify(s)));
  }catch{}
}
// Keep portraits separate from read receipts. A closed tab has no session to refresh
// a private image URL, so use only the last thumbnail synced by this account.
let savedProfile;
async function readProfile(){
  if(savedProfile!==undefined)return savedProfile;
  try{
    const response=await (await caches.open('tw-notifications-v1')).match(profileKey);
    if(response)return savedProfile=await response.json();
  }catch{}
  return savedProfile=null;
}
async function clearProfile(){
  savedProfile=null;
  try{await (await caches.open('tw-notifications-v1')).delete(profileKey);}catch{}
}
function png(value){
  return typeof value==='string'&&value.length<=250000&&value.startsWith('data:image/png;base64,')?value:'';
}
async function saveProfile(data){
  const s=await readPushState();
  if(!s.owner||data.uid!==s.owner||!data.sender||data.sender===s.owner)return;
  const old=await readProfile();
  const same=old?.uid===data.uid&&old.sender===data.sender?old:null;
  savedProfile={
    uid:data.uid,sender:data.sender,name:String(data.name||'').trim().slice(0,80),
    photo:data.hasPhoto?(png(data.photo)||same?.photo||''):'',
    initials:png(data.initials),wr:png(data.wr)||same?.wr||'',badge:png(data.badge),
  };
  try{
    const store=await caches.open('tw-notifications-v1');
    await store.put(profileKey,new Response(JSON.stringify(savedProfile)));
  }catch{}
}
async function closeMatching(match){
  const visible=await self.registration.getNotifications?.()||[];
  for(const n of visible)if(match(n))n.close();
}
async function changeOwner(uid){
  const s=await readPushState();
  if(s.owner===uid)return;
  const previous=s.owner;
  s.owner=uid;
  await clearProfile();
  if(previous!==undefined){s.seen={};s.shown={};}
  await savePushState(s);
  await closeMatching(n=>n.tag?.startsWith('wabbie-')&&
    (!uid||(previous!==undefined && previous!==uid)||(n.data?.recipient && n.data.recipient!==uid)));
}
async function dismiss(data){
  const s=await readPushState();
  if(s.owner!==undefined&&s.owner!==data.uid)return;
  const tags=new Set();
  for(const kind of ['message','ai']){
    for(const id of data[kind]||[]){
      const tag=tagFor(kind,id);
      tags.add(tag);
      s.seen[tag]=Date.now()+pushDay;
      delete s.shown[tag];
    }
  }
  if(!tags.size)return;
  await Promise.all([savePushState(s),closeMatching(n=>tags.has(n.tag))]);
}
function previewText(m){
  const text=String(m.content||'').trim().replace(/\s+/gu,' ');
  if(text)return text;
  const name=m.file_name||'';
  if(/^TW-Sticker-/i.test(name))return 'Sticker';
  if(/^TW-GIF-/i.test(name)||/\.gif$/i.test(name))return 'GIF';
  if(m.media_type==='image')return 'Photo';
  if(m.media_type==='video')return 'Video';
  if(m.media_type==='audio')return /voice|^TW-VN/i.test(name)?'Voice message':name||'Audio';
  return name||'Attachment';
}
async function displayPush(data,local=false){
  if(!data||!TW_PUSH_KINDS.has(data.kind)||!data.id||Number(data.expiresAt)<=Date.now())return;
  const s=await readPushState();
  if(s.owner===null||(data.recipient&&s.owner&&data.recipient!==s.owner)||
     (data.sender&&(data.sender===data.recipient||data.sender===s.owner)))return;
  if(local&&(!data.recipient||s.owner!==data.recipient||!data.sender))return;
  const tag=tagFor(data.kind,data.id);
  if(s.seen[tag]>Date.now()||s.shown[tag]>Date.now())return;
  const cached=await readProfile();
  const profile=cached?.uid&&cached.uid===s.owner&&cached.uid===data.recipient?cached:null;
  // A shared reply carries the requesting member's ID. Its author is Wr Wabby.
  const wr=data.kind==='ai',sample=data.kind==='test';
  const contact=!wr&&profile&&(sample||data.sender===profile.sender)?profile:null;
  const supplied=String(data.title||'').trim();
  const currentName=!local&&data.kind==='message'&&supplied!=='Tiny Wabbies'?supplied:'';
  const name=wr?'Wr Wabby':currentName||contact?.name||supplied||'Tiny Wabbies';
  const title=(sample?'Test · ':'')+name.slice(0,100);
  let body=local?previewText(data):String(data.body||'You have a new update.');
  if(contact&&data.kind==='call')body='Incoming voice call';
  if(contact&&data.kind==='status')body='Posted a new status';
  const chars=Array.from(body);
  const options={
    body:chars.length>360?chars.slice(0,359).join('')+'…':chars.join(''),
    icon:wr?(profile?.wr||new URL('wr-portrait.svg',pushScope).href):
      contact?.photo||contact?.initials||new URL('icon-192.png',pushScope).href,
    tag,renotify:false,
    data:{kind:data.kind,id:String(data.id),recipient:data.recipient},
  };
  if(profile?.badge)options.badge=profile.badge;
  // Keep desktop banners actionable until the message is read or dismissed.
  if((messageKind(data.kind)||data.kind==='test')&&!/Android|iPhone|iPad|Mobile/i.test(self.navigator?.userAgent||'')){
    options.requireInteraction=true;
  }
  try{await self.registration.showNotification(title,options);}
  catch{
    // Older desktop implementations can reject optional presentation settings.
    const basic={body:options.body,tag,data:options.data};
    try{await self.registration.showNotification(title,{...basic,icon:options.icon});}
    catch{await self.registration.showNotification(title,basic);}
  }
  s.shown[tag]=Date.now()+pushDay;
  await savePushState(s);
}
self.addEventListener('push',event=>{
  let data;try{data=event.data?.json();}catch{return;}
  event.waitUntil(queue(async()=>{
    if(data?.kind==='dismiss-read'){
      const state=await readPushState();
      if(state.owner!==data.recipient||!Array.isArray(data.ids))return;
      await dismiss({uid:data.recipient,message:data.ids.filter(id=>typeof id==='string'&&/^[0-9a-f-]{36}$/i.test(id))});
    }else await displayPush(data);
  }));
});
self.addEventListener('message',event=>{
  const msg=event.data;
  if(!event.source?.url?.startsWith(pushScope.href)||!msg)return;
  if(msg.type==='tw-push-owner')event.waitUntil(queue(()=>changeOwner(msg.uid||null)));
  if(msg.type==='tw-push-profile')event.waitUntil(queue(()=>saveProfile(msg)));
  if(msg.type==='tw-push-forget-profile')event.waitUntil(queue(async()=>{
    if((await readPushState()).owner===msg.uid)await clearProfile();
  }));
  if(msg.type==='tw-push-seen')event.waitUntil(queue(()=>dismiss(msg)));
  if(msg.type==='tw-push-local'&&messageKind(msg.kind))event.waitUntil(queue(()=>displayPush(msg,true)));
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
