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
  const desc=E('p','Receive alerts from Tiny Wabbies when the chat is closed or your screen is locked.');
  const status=E('p','Checking this device…','tw304-state'); status.setAttribute('role','status');
  const enable=B('Enable notifications',()=>void turnOn());
  const disable=B('Disable on this device',()=>void turnOff());
  const test=B('Send test notification',()=>void sendTest());
  const actions=E('div',null,'tw304-push-actions'); actions.append(enable,disable,test);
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
      await navigator.serviceWorker.register('./sw.js');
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
  async function refresh({repair=false}={}){
    if(busy||!currentUser)return;
    const id=++stateRequest,uid=currentUser.id,reason=blocked();
    if(reason){if(dialog.open)paint(reason,false);return;}
    try{
      await prepare();
      const sub=await registration.pushManager.getSubscription();
      let enabled=false;
      if(sub&&Notification.permission==='granted'){
        const result=await invoke('status',{endpoint:sub.endpoint});
        enabled=!!result.enabled;
        if(!enabled&&repair&&opted(uid)){
          enabled=!!(await invoke('register',{subscription:sub.toJSON()})).enabled;
        }
      }
      if(id!==stateRequest||currentUser?.id!==uid)return;
      active=enabled;
      if(enabled)remember(uid,true);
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
  async function turnOn(){
    const uid=currentUser?.id;
    if(!uid||busy)return;
    const reason=blocked(); if(reason)return paint(reason,false);
    if(!registration||!publicKey)return paint('Check the notification service and try again.',false);
    busy=true; ++stateRequest; paint('Enabling notifications…',false);
    try{
      // Permission must originate from this click, not from a timer or background tab.
      const permission=Notification.permission==='granted'?'granted':await Notification.requestPermission();
      if(permission!=='granted')throw new Error('Notification permission was not granted.');
      if(currentUser?.id!==uid)throw new Error('Account changed.');
      let sub=await registration.pushManager.getSubscription();
      const appKey=toBytes(publicKey);
      const existing=sub?.options?.applicationServerKey;
      if(existing&&new Uint8Array(existing).some((v,i)=>v!==appKey[i])){
        await sub.unsubscribe(); sub=null;
      }
      if(!sub)sub=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:appKey});
      if(currentUser?.id!==uid){await sub.unsubscribe();throw new Error('Account changed.');}
      const result=await invoke('register',{subscription:sub.toJSON()});
      if(!result.enabled)throw new Error('The device was not registered.');
      remember(uid,true); active=true; paint('Enabled on this device.',true);
    }catch(e){paint(e.message,false);}
    finally{busy=false;paint(status.textContent,active);}
  }
  async function removeDevice({remote=true}={}){
    const uid=currentUser?.id; remember(uid,false); ++stateRequest;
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
      if(!sub)throw new Error('Subscription expired. Enable notifications again.');
      const r=await invoke('test',{endpoint:sub.endpoint});
      if(!r.accepted)throw new Error('Push service did not accept the test.');
      paint('Test accepted by the push service. Check your device notifications.',true);
    }catch(e){paint(e.message,active);}
    finally{busy=false;paint(status.textContent,active);}
  }
  window.twPushSignOut=async()=>{try{await removeDevice();}catch(e){console.warn('Push sign-out cleanup',e.message);} };
  window.twPushClose=()=>{if(!currentUser)return; if(opted(currentUser.id))void removeDevice({remote:false}).catch(()=>{}); remember(currentUser.id,false); if(dialog.open)dialog.close(); active=false; publicKey=null; preparedUid=''; ++stateRequest;};

  let owner='';
  function sync(){
    const uid=currentUser?.id||'';
    if(uid===owner)return;
    owner=uid; active=false; publicKey=null; preparedUid=''; ++stateRequest;
    if(uid&&opted(uid))void refresh({repair:true});
  }
  setInterval(sync,1500); sync();
  window.addEventListener('online',()=>void refresh({repair:true}));
  document.addEventListener('visibilitychange',()=>{if(!document.hidden&&currentUser&&opted(currentUser.id))void refresh({repair:true});});
  // Notification clicks reuse the app. No content or external URL is passed through the push service.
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
    if(item.kind==='message'&&/^[0-9a-f-]{36}$/i.test(item.id||'')){
      try{await w6Jump(item.id);}catch{}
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
