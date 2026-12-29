(() => {
  'use strict';
  const supported = () => isSecureContext && 'serviceWorker' in navigator &&
    'PushManager' in window && 'Notification' in window;
  const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const ios = () => /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const key = uid => 'tw304:push:' + uid;
  const opted = uid => { try { return localStorage.getItem(key(uid)) === 'on'; } catch { return false; } };
  const remember = (uid,on) => { try { if(uid) localStorage.setItem(key(uid),on?'on':'off'); } catch {} };
  const E = (tag,text,cls) => { const n=document.createElement(tag); if(text)n.textContent=text; if(cls)n.className=cls; return n; };
  const B = (text,fn) => { const n=E('button',text); n.type='button'; n.onclick=fn; return n; };
  const dialog = E('dialog',null,'tw118-dialog settings120 tw304-push');
  dialog.setAttribute('aria-label','Device notifications');
  const header=E('header'); header.append(E('h2','Device notifications'),B('Close',()=>dialog.close()));
  const desc=E('p','Notifications can show the sender’s name, photo and message on your lock screen.');
  const status=E('p','Checking this device…','tw304-state'); status.setAttribute('role','status');
  const enable=B('Enable notifications',()=>void turnOn());
  const disable=B('Disable on this device',()=>void turnOff());
  const test=B('Send test notification',()=>void sendTest());
  const reconnect=B('Reconnect this device',()=>void turnOn(true));
  const actions=E('div',null,'tw304-push-actions'); actions.append(enable,test,reconnect,disable);
  dialog.append(header,desc,status,actions,E('p','Each device needs permission once. On iPhone or iPad, install Tiny Wabbies to the Home Screen first. Your browser and operating system must allow notifications.','tw304-note'));
  document.body.append(dialog);
  const prefs=$('iris-dialog');
  const entry=B('Device notifications',()=>void open());
  entry.className='tw118-entry tw304-entry'; prefs?.append(entry);

  let registration, publicKey, preparedUid='', preparing, busy=false, active=false, stateRequest=0;
  function paint(message,enabled=active){
    active=enabled; status.textContent=message;
    enable.hidden=enabled; disable.hidden=!enabled && !opted(currentUser?.id);
    enable.disabled=busy||!supported()||Notification.permission==='denied'||!publicKey;
    disable.disabled=busy; test.hidden=!enabled; test.disabled=busy;
    reconnect.hidden=!enabled; reconnect.disabled=busy||!publicKey;
  }
  async function invoke(action,body={}){
    const uid=currentUser?.id;
    if(!uid) throw new Error('Sign in to manage device notifications.');
    const {data,error}=await db.functions.invoke('wabbie-push',{body:{action,...body}});
    if(currentUser?.id!==uid) throw new Error('Account changed.');
    if(error) {
      let detail;
      try { detail=(await error.context?.json?.())?.error; } catch {}
      throw new Error(detail || 'Push service unavailable. Please retry after the server is configured.');
    }
    if(data?.error) throw new Error(data.error);
    return data;
  }
  async function worker(){
    if(!supported()) throw new Error('Web Push is not supported on this device.');
    if(!registration){
      await navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'});
      registration=await Promise.race([navigator.serviceWorker.ready,new Promise((_,reject)=>setTimeout(()=>reject(new Error('Notification service worker is not ready. Reload Tiny Wabbies.')),10000))]);
    }
    return registration;
  }
  function toBytes(input){
    const s=atob(input.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-input.length%4)%4));
    return Uint8Array.from(s,x=>x.charCodeAt(0));
  }
  async function prepare(){
    const uid=currentUser?.id;
    if(!uid) throw new Error('Sign in first.');
    if(preparedUid===uid&&publicKey&&registration)return;
    if(preparing?.uid===uid)return preparing.promise;
    preparedUid=''; publicKey=null;
    const promise=Promise.all([worker(),invoke('config')]).then(([reg,config])=>{
      if(currentUser?.id!==uid)throw new Error('Account changed.');
      if(!config?.publicKey)throw new Error('Push service did not return a public key.');
      registration=reg; publicKey=config.publicKey; preparedUid=uid;
    }).finally(()=>{if(preparing?.promise===promise)preparing=null;});
    preparing={uid,promise}; return promise;
  }
  function blocked(){
    if(ios()&&!standalone())return 'Install Tiny Wabbies from Safari using Share → Add to Home Screen, then open it there.';
    if(!supported())return 'This browser does not support background Web Push.';
    if(Notification.permission==='denied')return 'Notifications are blocked. Allow them in your browser or device settings and reopen Tiny Wabbies.';
    return '';
  }
  // Keep notification state in the same service worker used for closed-tab delivery.
  const cleared=new Set(), wrReported=new Set(), fallbacks=new Map();
  let lastUid='',reconciling=false,lastReconcile=0;
  const optedHere=()=>currentUser && opted(currentUser.id) && window.Notification?.permission==='granted';
  async function postWorker(message){
    if(!navigator.serviceWorker)return;
    try{
      const sw=navigator.serviceWorker.controller || (registration||await navigator.serviceWorker.ready).active;
      if(message.uid && message.uid!==currentUser?.id)return;
      if(message.type==='tw-push-profile'&&!optedHere())return;
      if(message.type==='tw-push-local'&&(!optedHere()||message.recipient!==currentUser.id))return;
      sw?.postMessage(message);
    }catch{}
  }
  function syncProfile(force=false){
    if(!optedHere()||!friendId||lastUid!==currentUser.id)return;
    return window.twNotificationPortraits?.publish(postWorker,force);
  }
  window.twPushSyncProfile=syncProfile;
  function clearAlerts(message=[],ai=[]){
    const uid=currentUser?.id;
    if(!uid)return;
    const unseen=(kind,ids)=>ids.filter(id=>{
      if(!id)return false;
      const key=kind+':'+id;
      clearTimeout(fallbacks.get(key));fallbacks.delete(key);
      if(cleared.has(key))return false;
      cleared.add(key);
      if(cleared.size>3000)cleared.delete(cleared.values().next().value);
      return true;
    });
    const m=unseen('message',message),w=unseen('ai',ai);
    if(m.length||w.length)void postWorker({type:'tw-push-seen',uid,message:m,ai:w});
  }
  window.twPushSeen=clearAlerts;
  window.twPushDismissRemote=async ids=>{
    const uid=currentUser?.id;
    if(!uid)return;
    for(let i=0;i<ids.length;i+=80){
      if(currentUser?.id!==uid)return;
      const batch=ids.slice(i,i+80);
      for(let attempt=0;attempt<3;attempt++){
        if(currentUser?.id!==uid)return;
        try{await invoke('dismiss-read',{ids:batch});break;}
        catch(e){if(attempt===2)console.warn('Remote notification dismissal',e.message);else await new Promise(r=>setTimeout(r,1000*(attempt+1)));}
      }
    }
  };
  window.twPushVisible=(ids,answers)=>{
    const uid=currentUser?.id;
    if(!uid)return;
    const turns=answers.filter(t=>t.id&&Date.parse(t.date)>Date.now()-86400000).map(t=>t.id);
    clearAlerts(ids,turns);
    const fresh=turns.filter(id=>!wrReported.has(id));
    if(!fresh.length)return;
    fresh.forEach(id=>wrReported.add(id));
    void (async()=>{
      try{const {error}=await db.rpc('tw_push_seen_wr',{ids:fresh});if(error)throw error;}
      catch{if(uid===currentUser?.id)fresh.forEach(id=>wrReported.delete(id));}
    })();
  };
  // Reconcile existing OS alerts after sleep/reconnect, including messages older than the loaded page.
  async function reconcile(){
    const uid=currentUser?.id;
    if(!uid||!navigator.serviceWorker||reconciling||Date.now()-lastReconcile<2500)return;
    reconciling=true;lastReconcile=Date.now();
    try{
      const reg=registration||await navigator.serviceWorker.getRegistration();
      if(!reg?.getNotifications)return;
      const displayed=await reg.getNotifications();
      const ids=kind=>displayed.filter(n=>n.data?.kind===kind&&(!n.data.recipient||n.data.recipient===uid))
        .map(n=>n.data.id).filter(id=>/^[0-9a-f-]{36}$/i.test(id));
      for(const kind of ['message','ai']){
        const all=ids(kind);
        for(let i=0;i<all.length;i+=80){
          const chunk=all.slice(i,i+80);
          if(currentUser?.id!==uid)return;
          const result=kind==='ai'?
            await db.from('tw_push_wr_seen').select('turn_id').eq('user_id',uid).in('turn_id',chunk):
            await db.from('messages').select('id,sender_id,seen_at,deleted_at').in('id',chunk);
          if(result.error||currentUser?.id!==uid)continue;
          const pending=new Set(result.data.filter(m=>!m.seen_at&&!m.deleted_at&&m.sender_id!==uid).map(m=>m.id));
          const closed=kind==='ai'?result.data.map(m=>m.turn_id):chunk.filter(id=>!pending.has(id));
          if(closed.length){
            for(const n of displayed)if(n.data?.kind===kind&&closed.includes(n.data.id))n.close();
            if(kind==='ai')clearAlerts([],closed);else clearAlerts(closed);
          }
        }
      }
    }catch{}finally{reconciling=false;}
  }
  window.twPushRows=rows=>{
    clearAlerts(rows.filter(m=>m.seen_at||m.deleted_at).map(m=>m.id));
  };
  window.twPushChange=payload=>{
    const m=payload.new,uid=currentUser?.id;
    if(payload.eventType==='DELETE'){clearAlerts([payload.old?.id]);return;}
    if(!m?.id||!uid)return;
    if(m.seen_at||m.deleted_at||m.sender_id===uid){clearAlerts([m.id]);return;}
    if(payload.eventType!=='INSERT'||!optedHere()||!m.sender_id||m.sender_id!==friendId)return;
    const key='message:'+m.id;
    if(cleared.has(key)||fallbacks.has(key))return;
    // If the push never reaches a desktop browser, use the authenticated live insert.
    // All tabs use one worker and one message tag. No alerts are replayed from history.
    fallbacks.set(key,setTimeout(()=>{
      fallbacks.delete(key);
      const updated=messageMap.get(m.id)||m;
      if(currentUser?.id!==uid||!optedHere()||updated.sender_id!==friendId||
        updated.deleted_at||updated.seen_at||cleared.has(key))return;
      void postWorker({type:'tw-push-local',kind:'message',recipient:uid,sender:m.sender_id,
        title:$('friend-name').textContent||'Tiny Wabbies',id:m.id,content:updated.view_once_path?'View-once media':updated.content,
        file_name:updated.file_name,media_type:updated.media_type,expiresAt:Date.now()+86400000});
    },1400));
  };
  function ownerChanged(uid){
    if(lastUid===uid)return;
    lastUid=uid;
    for(const timer of fallbacks.values())clearTimeout(timer);
    fallbacks.clear();cleared.clear();wrReported.clear();lastReconcile=0;
    void postWorker({type:'tw-push-owner',uid:uid||null});
    if(uid){void reconcile();void syncProfile(true);}
    else window.twNotificationPortraits?.reset();
  }
  navigator.serviceWorker?.addEventListener('controllerchange',()=>{
    if(!currentUser)return;
    const uid=currentUser.id;
    void postWorker({type:'tw-push-owner',uid});
    void syncProfile(true);
    const state={type:'tw-push-seen',uid,message:[],ai:[]};
    for(const key of cleared){const [kind,id]=key.split(':');state[kind].push(id);}
    if(cleared.size)void postWorker(state);
    lastReconcile=0;void reconcile();
  });
  window.addEventListener('focus',()=>void reconcile());
  window.addEventListener('online',()=>void reconcile());
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)void reconcile();});

  async function refresh({repair=false}={}){
    if(busy||!currentUser)return;
    const id=++stateRequest,uid=currentUser.id,reason=blocked();
    if(reason){if(dialog.open)paint(reason,false);return;}
    try{
      await prepare();
      let sub=await registration.pushManager.getSubscription();
      let enabled=false;
      if(Notification.permission==='granted'){
        if(id!==stateRequest||currentUser?.id!==uid)return;
        if(!sub&&repair&&opted(uid)){
          sub=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:toBytes(publicKey)});
        }
        if(sub){
          const result=await invoke('status',{endpoint:sub.endpoint,subscription:sub.toJSON()});
          enabled=!!result.enabled;
          if(id!==stateRequest||currentUser?.id!==uid)return;
          if(result.renew||(!enabled&&repair&&opted(uid))){
            enabled=!!(await invoke('register',{subscription:sub.toJSON()})).enabled;
          }
        }
      }
      if(id!==stateRequest||currentUser?.id!==uid)return;
      active=enabled;
      if(enabled){remember(uid,true);void syncProfile();}
      if(dialog.open)paint(enabled?'Enabled on this device.':opted(uid)?'Subscription needs renewal. Enable notifications again.':'Notifications are disabled on this device.',enabled);
    }catch(e){
      if(id===stateRequest&&currentUser?.id===uid&&dialog.open)paint(e.message,false);
    }
  }
  async function open(){
    if(!dialog.open)dialog.showModal(); publicKey=null; preparedUid='';
    paint('Checking this device…',false); await refresh();
  }
  window.twPushSettings=open;
  async function turnOn(renew=false){
    const uid=currentUser?.id;
    if(!uid||busy)return;
    const reason=blocked(); if(reason)return paint(reason,false);
    if(!registration||!publicKey)return paint('Check the notification service and try again.',false);
    busy=true; ++stateRequest; paint(renew?'Reconnecting notifications…':'Enabling notifications…',false);
    try{
      // Permission must originate from this click, not from a timer or background tab.
      const permission=Notification.permission==='granted'?'granted':await Notification.requestPermission();
      if(permission!=='granted')throw new Error('Notification permission was not granted.');
      if(currentUser?.id!==uid)throw new Error('Account changed.');
      let sub=await registration.pushManager.getSubscription();
      const appKey=toBytes(publicKey);
      const existing=sub?.options?.applicationServerKey;
      if(sub&&(renew||(existing&&new Uint8Array(existing).some((v,i)=>v!==appKey[i])))){
        const priorEndpoint=sub.endpoint;
        if(!await sub.unsubscribe())throw new Error('Could not renew notifications. Reload and try again.');
        sub=null;
        if(currentUser?.id!==uid)throw new Error('Account changed.');
        await invoke('disable',{endpoint:priorEndpoint}).catch(()=>{});
      }
      if(currentUser?.id!==uid)throw new Error('Account changed.');
      if(!sub)sub=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:appKey});
      if(currentUser?.id!==uid){await sub.unsubscribe();throw new Error('Account changed.');}
      const result=await invoke('register',{subscription:sub.toJSON()});
      if(!result.enabled)throw new Error('The device was not registered.');
      remember(uid,true); active=true;void syncProfile(true); paint('Enabled on this device.',true);
    }catch(e){paint(e.message,false);}
    finally{busy=false;paint(status.textContent,active);}
  }
  async function removeDevice({remote=true}={}){
    const uid=currentUser?.id; remember(uid,false); ++stateRequest;
    if(uid)void postWorker({type:'tw-push-forget-profile',uid});
    if(!supported())return;
    const reg=registration||await navigator.serviceWorker.getRegistration();
    const sub=await reg?.pushManager.getSubscription();
    if(!sub)return;
    let remoteError;
    if(remote&&uid){
      try{
        await Promise.race([invoke('disable',{endpoint:sub.endpoint}),new Promise((_,reject)=>setTimeout(()=>reject(new Error('Server timeout')),3000))]);
      }catch(e){remoteError=e;}
    }
    // Unsubscribing locally stops the push service even when Supabase is unavailable.
    const removed=await sub.unsubscribe().catch(()=>false);
    if(!removed&&remoteError)throw new Error('Unable to disable notifications. Reconnect and retry.');
    active=false;
  }
  async function turnOff(){
    if(busy)return; busy=true; paint('Disabling notifications…');
    try{await removeDevice(); paint('Notifications are disabled on this device.',false);}
    catch(e){paint(e.message,active);}
    finally{busy=false;paint(status.textContent,active);}
  }
  async function sendTest(){
    if(busy)return; busy=true; paint('Sending a test notification…',true);
    try{
      const sub=await registration?.pushManager.getSubscription();
      if(!sub)throw new Error('Subscription expired. Select Reconnect this device.');
      await Promise.race([syncProfile(true),new Promise(resolve=>setTimeout(resolve,750))]);
      const r=await invoke('test',{endpoint:sub.endpoint});
      if(!r.accepted)throw new Error('Push service did not accept the test.');
      paint('Test accepted by the push service. Check your device notifications.',true);
    }catch(e){paint(e.message,active);}
    finally{busy=false;paint(status.textContent,active);}
  }
  window.twPushSignOut=async()=>{try{await removeDevice();}catch(e){console.warn('Push sign-out cleanup',e.message);} };
  window.twPushClose=()=>{if(!currentUser)return;ownerChanged(''); if(opted(currentUser.id))void removeDevice({remote:false}).catch(()=>{}); remember(currentUser.id,false); if(dialog.open)dialog.close(); active=false; publicKey=null; preparedUid=''; ++stateRequest;};

  let owner='';
  function sync(){
    const uid=currentUser?.id||'';
    if(uid===owner)return;
    owner=uid; ownerChanged(uid); active=false; publicKey=null; preparedUid=''; ++stateRequest;
    if(uid&&(opted(uid)||window.Notification?.permission==='granted'))void refresh({repair:true});
  }
  setInterval(sync,1500); sync();
  window.addEventListener('online',()=>void refresh({repair:true}));
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&currentUser&&opted(currentUser.id))void refresh({repair:true});});
  // Notification clicks pass only the event kind and ID to the app.
  let pending=null;
  function capture(data){
    if(!data||!['message','status','call','ai','test'].includes(data.kind))return;
    pending=data;
    void openPending();
  }
  async function openPending(){
    if(!pending||!currentUser||$('chat-screen').hidden)return;
    const item=pending;pending=null;
    if(item.kind==='status')return window.tw116Status?.();
    if(item.kind==='call')return window.tw194Calls?.();
    if(item.kind==='ai'&&/^[0-9a-f-]{36}$/i.test(item.id||'')){
      await loadMessages();
      const bubble=$('messages').querySelector('article[data-wr-id="'+item.id+'"]');
      if(bubble){bubble.scrollIntoView({block:'center'});requestAnimationFrame(markVisible);}
    }
    if(item.kind==='message'&&/^[0-9a-f-]{36}$/i.test(item.id||'')){
      try{await w6Jump(item.id);requestAnimationFrame(markVisible);}catch{}
    }
  }
  navigator.serviceWorker?.addEventListener('message',e=>{if(e.data?.type==='tw-push-open')capture(e.data);});
  const params=new URLSearchParams(location.search);
  if(params.has('push')){
    capture({kind:params.get('push'),id:params.get('id')});
    const url=new URL(location.href);url.searchParams.delete('push');url.searchParams.delete('id');history.replaceState(null,'',url);
  }
  window.twPushReady=()=>{sync();void openPending();};
  setInterval(()=>void openPending(),1000);
})();

