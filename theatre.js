import {streamMP4} from './theatre-fragments.js?v=343';
import {createAudioTest} from './theatre-demo.js?v=341';
import {createPeer} from './theatre-peer.js?v=338';
import {createIntelligence,movieHash} from './theatre-intelligence.js?v=337';
import {createSpatialAudio} from './theatre-audio.js?v=342';
import {createPreviews} from './theatre-preview.js?v=342';
const $=id=>document.getElementById(id), root=$('cinema'),aside=document.querySelector('aside');
let video=$('video'),corsReady=false;
const paths={
 headphones:'M3 15v-3a9 9 0 0 1 18 0v3M3 15a2 2 0 0 1 2-2h2v8H5a2 2 0 0 1-2-2zM21 15a2 2 0 0 0-2-2h-2v8h2a2 2 0 0 0 2-2z',
 info:'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20M12 11v6M12 7h.1',
 film:'M3 10h18v10H3zM3 10 2 6l18-4 1 4zM8 5l3 3M14 4l3 3',
 invite:'M15 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2M12.5 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M18 7v6m-3-3h6',
 calendar:'M3 5h18v16H3zM7 3v4m10-4v4M3 10h18M8 15h2m4 0h2',
 mic:'M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0zM5 10a7 7 0 0 0 14 0M12 17v5',
 mute:'M3 3l18 18M9 5a3 3 0 0 1 6 0v5M9 9v2a3 3 0 0 0 4 3M5 10a7 7 0 0 0 11 6m3-6v2M12 17v5',
 chat:'M4 4h16v13H9l-5 4z',folder:'M3 5h7l2 3h9v11H3z',
 link:'M10 13a4 4 0 0 0 6 0l4-4a4 4 0 0 0-6-6l-2 2M14 11a4 4 0 0 0-6 0l-4 4a4 4 0 0 0 6 6l2-2',
 play:'M6 3v18l14-9z', pause:'M8 4v16M16 4v16',
 volume:'M3 9h4l5-4v14l-5-4H3zM16 8q4 4 0 8m3-11q6 7 0 14',
 silent:'M3 9h4l5-4v14l-5-4H3zM16 10l5 5m0-5-5 5',
 smile:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M8 14q4 5 8 0M9 9h.1M15 9h.1',
 ratio:'M2 5h20v14H2zM6 11V9h2m8 6h2v-2',pip:'M2 4h20v16H2zM11 11h8v6h-8z',
 moon:'M21 13A9 9 0 0 1 11 3a9.2 9.2 0 1 0 10 10',
 full:'M8 3H3v5m13-5h5v5M3 16v5h5m8 0h5v-5',x:'M5 5l14 14M19 5 5 19',
 send:'M2 3l20 9-20 9 4-9zM6 12h16',star:'m12 2 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z',
 hand:'M7 13V6a1.5 1.5 0 0 1 3 0v5-7a1.5 1.5 0 0 1 3 0v7-6a1.5 1.5 0 0 1 3 0v7-4a1.5 1.5 0 0 1 3 0v7a7 7 0 0 1-12 5l-5-7q0-3 3-1l2 2'
};
function icon(el,key,label){
 if(label)el.title=label;
 if(el.title)el.setAttribute('aria-label',el.title);
 if(el.firstElementChild?.dataset.key===key)return;
 el.querySelector('svg')?.remove();
 el.insertAdjacentHTML('afterbegin','<svg aria-hidden="true" data-key="'+key+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[key]+'"/></svg>');
}
document.querySelectorAll('[data-icon]').forEach(el=>icon(el,el.dataset.icon));
const device=crypto.randomUUID(),endpoint='https://daepmmggoltendjwujti.supabase.co', key='sb_publishable_6VyfY0mj5BdLPsjbk15jxg_RmvrVmro';
const db=window.supabase?.createClient(endpoint,key);
let accessToken,me,other,room,offset=0,best=Infinity,live=false,signal,peer,remote,lastBeat=0,linkState='',stats='',mic;
let player,prepared=false,objectURL,capture,selected,film=new MediaStream(),loading=false;
let failure='',toastTimer,bufferTimer,waiting=false,remoteInfo={},lastPeer,pausedForLoss=false;
const now=()=>Date.now()+offset, mine=()=>room?.owner_id===me?.id;
const guest=()=>room?.source?.type==='file'&&!mine();
const running=()=>room?.playing&&!room.stalled.length;
const target=()=>Math.max(0,room.seconds+(running()?(now()-Date.parse(room.anchor))/1000:0));
const present=()=>lastBeat>0&&Date.now()-lastBeat<12000;
const soloPlaying=()=>room?.playing&&room.ready.length===1&&room.ready[0]===me.id;
const clock=s=>[Math.floor(s/3600)||null,Math.floor(s/60)%60,Math.floor(s)%60].filter(v=>v!==null).map((v,i)=>String(v).padStart(i?2:1,'0')).join(':');
function toast(msg){
 clearTimeout(toastTimer);
 $('toast').textContent=msg;$('toast').hidden=false;
 toastTimer=setTimeout(()=>$('toast').hidden=true,4100);
}
function error(e){toast(e?.message||'Connection interrupted. Try again.')}
function click(id,action){$(id).onclick=e=>Promise.resolve().then(()=>action(e)).catch(error)}
function button(label,action){
 const b=document.createElement('button');b.textContent=label;b.type='button';
 b.onclick=()=>Promise.resolve().then(action).catch(error);return b;
}
function avatar(id,user){
 const el=$(id);el.title=user.display_name;el.textContent=user.display_name.charAt(0);
 if(user.avatar_path)db.storage.from('wabbie-avatars').createSignedUrl(user.avatar_path,3600).then(({data})=>{
  if(!data)return;
  const img=new Image();img.alt=user.display_name;img.onload=()=>el.replaceChildren(img);img.src=data.signedUrl;
 });
}
async function command(op,arg=null){
 if(!live&&op!=='join')return;
 const start=Date.now();
 const rpc=db.rpc('theatre_command',{op,arg,device,screen_id:room?.screening||null});
 // Never let a dead connection block subsequent heartbeats or playback.
 if(rpc.abortSignal&&globalThis.AbortSignal?.timeout)rpc.abortSignal(AbortSignal.timeout(op==='buffer'?4500:15000));
 const {data,error:err}=await rpc;
 if(err){if(err.message.includes('Moved'))retire();throw err}
 const delay=Date.now()-start;
 if(delay<best+25){best=delay;offset=Date.parse(data.clock)-start-delay/2}
 if(op==='join')live=true;
 apply(data.room);
 return data.room;
}
function apply(next){
 if(!live||room&&room.rev>=next.rev)return;
 if(next.seats[me.id]!==device)return retire();
 const old=room,previous=old&&target();room=next;
 if(session&&old&&(old.playing!==room.playing||Math.abs(target()-previous)>.8)){
  session.health=null;
  session.rewind=null;
 }
 if(!room.playing){
  waiting=false;bufferRequest=null;clearTimeout(bufferTimer);bufferTimer=null;
  if(session&&prepared)clearTimeout(session.watch);
 }
 if(room.playing){audioTest.stop();if(session)session.saved=0}
 if(old?.seats[other.id]!==room.seats[other.id]){
  lastBeat=0;remoteInfo={};resetPeer();
 }
 if(old?.screening!==room.screening){
  remoteInfo={};messages.clear();$('log').replaceChildren();replyTo(null);$('peek').hidden=true;
  stopFilm();
  restoreChat().catch(error);
  if(old)forgetBookmark();
  if(room.source){intelligence.sourceChanged(room.screening,room.source);loadFilm(room.screening).catch(error);}
 }else if(old.playing!==room.playing||old.stalled.length!==room.stalled.length||Math.abs(old.seconds-room.seconds)>1) sync();
 spatial.sync(room.audio_settings,room.audio_controller===me.id);
 if(room.source?.type==='file'&&present())connect();
 render();
}
function retire(){
 live=false;stopFilm();stopMic();resetPeer();db.removeAllChannels();
 room=null;$('hello').textContent='Screening moved';$('sub').textContent='Your other device has the controls.';
 $('entry').hidden=true;$('take').hidden=false;$('take').onclick=()=>location.reload();
 aside.hidden=true;$('log').replaceChildren();$('ready').disabled=true;
 root.classList.remove('immersive');$('signal').textContent='Inactive';
}
function send(payload){
 if(live&&signal&&room)signal.send({type:'broadcast',event:'signal',payload:{...payload,from:device,to:room.seats[other.id]}}).catch(()=>{});
}
let sentMix=false;
function beat(){
 if(!live||!room)return;
 send({hello:true,screen:room.screening,mic:!!mic,stream:!!capture,canReceiveMix:true,rendered:sentMix,duration:duration(),time:position(),peer:linkState});
}
function packet({payload:p}){
 if(!live||!room||!p||!p.from||p.from!==room.seats[other.id]||p.to&&p.to!==device)return;
 if(p.bye){lastBeat=0;lost();return}
 const fresh=!present();lastBeat=Date.now();pausedForLoss=false;
 if(p.hello){
  const previous=remoteInfo;
  if(p.screen===room.screening){
   remoteInfo=p;
   if(guest()&&p.rendered!==previous.rendered)spatial.refresh();
   if(capture&&p.canReceiveMix!==previous.canReceiveMix)publish().catch(error);
  }
  if(!capture)shareFile();
  if(fresh){
   beat();
   if(soloPlaying())command('away').catch(error);
  }
  if(p.mic||mic||room.source?.type==='file')connect();
  if(fresh||p.mic!==lastPeer){lastPeer=p.mic;render()}
 }
 previews.packet(p);
 if(p.rtc)connect().then(()=>peer?.accept(p.rtc)).catch(error);
}
let pending, generation=0,iceCache;
function resetPeer(){
 generation++;sentMix=false;pending=null;peer?.close();peer=null;linkState='';stats='';
 film=new MediaStream();$('voice').srcObject=null;
 if(video.srcObject)video.srcObject=null;
 spatial.refresh();
 if(guest())prepared=false;
}
async function servers(){
 if(iceCache&&iceCache.until>Date.now())return iceCache.list;
 try{
  const {data}=await db.auth.getSession();
  const res=await fetch(endpoint+'/functions/v1/wabbie-turn',{method:'POST',headers:{apikey:key,Authorization:'Bearer '+data.session.access_token,'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(6500)});
  const result=await res.json();
  if(!res.ok||!result.iceServers?.length)throw Error();
  iceCache={list:result.iceServers,until:Date.now()+600000};return iceCache.list;
 }catch{toast('Relay unavailable. Trying a direct connection.');return [{urls:'stun:stun.l.google.com:19302'}]}
}
async function connect(){
 if(peer||!present()||!live)return;
 if(pending)return pending;
 const token=generation;
 pending=(async()=>{
  const ice=await servers();
  if(token!==generation||!live)return;
  const leader=me.id<other.id;
  peer=createPeer({servers:ice,leader,send:rtc=>send({rtc}),receive(i,track){
   if(i===0){$('voice').srcObject=new MediaStream([track]);track.onunmute=()=>enable($('voice'))}
   else{
    film.getTracks().filter(t=>t.kind===track.kind).forEach(t=>film.removeTrack(t));
    film.addTrack(track);
    track.onunmute=()=>{if(guest())attachRemote()};
    if(guest())attachRemote();
   }
  },state(s){
   linkState=s;
   if(s==='connected'){if(guest())attachRemote();publish().catch(error);beat()}
   else if(guest()&&live&&room?.playing)command('pause').catch(error);
   render();
  }});
  await publish();
  if(leader)peer.start();
 })().catch(e=>{pending=null;error(e)});
 return pending;
}
let publishing=Promise.resolve();
function publish(){
 // Serialize source changes so a late replaceTrack cannot label raw audio
 // as processed after a film change, peer restart or suspended context.
 publishing=publishing.catch(()=>{}).then(async()=>{
  if(!peer)return;
  const current=peer,id=room?.screening,raw=capture?.getAudioTracks()[0]||null;
  let mix=capture&&remoteInfo.canReceiveMix?spatial.program():null;
  await Promise.all([current.replace(0,mic?.getAudioTracks()[0]||null),current.replace(1,capture?.getVideoTracks()[0]||null)]);
  if(current!==peer||id!==room?.screening)return;
  try{await current.replace(2,mix||raw)}
  catch(e){if(!mix)throw e;mix=null;await current.replace(2,raw)}
  if(current===peer&&id===room?.screening&&sentMix!==!!mix){sentMix=!!mix;beat()}
 });
 return publishing;
}
function attachRemote(){
 if(!guest()||!film.getVideoTracks().length)return;
 if(video.srcObject!==film)video.srcObject=film;
 prepared=linkState==='connected';spatial.refresh();sync();render();
}
function lost(){
 if(!room||!live||pausedForLoss)return;
 pausedForLoss=true;remoteInfo={};resetPeer();clearCapture();
 if(localFile&&prepared)failure='';
 if((room.playing&&!soloPlaying())||room.ready.length===2){video.pause();player?.pauseVideo?.();command('away').catch(error)}
 render();
}
function stopMic(){
 mic?.getTracks().forEach(t=>t.stop());mic=null;
 icon($('mic'),'mute','Join voice chat');$('mic').classList.remove('active');
 publish().catch(error);beat();
}
click('mic',async()=>{
 if(!live)return;
 if(mic)return stopMic();
 const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true}});
 if(!live){stream.getTracks().forEach(t=>t.stop());return}
 mic=stream;mic.getAudioTracks()[0].onended=stopMic;
 icon($('mic'),'mic','Leave voice chat');$('mic').classList.add('active');
 beat();await connect();await publish();
});

// Source selection and playback
function direct(value){
 const u=new URL(value);
 if(u.protocol!=='https:'||u.username||u.password)throw Error('Use a public HTTPS video link.');
 const host=u.hostname.replace(/^(www\.|m\.|music\.)/,'');
 if(['youtu.be','youtube.com','youtube-nocookie.com'].includes(host)){
  const id=host==='youtu.be'?u.pathname.slice(1):u.searchParams.get('v')||u.pathname.match(/^\/(?:embed|shorts|live)\/([^/]+)/)?.[1];
  if(!/^[\w-]{11}$/.test(id||''))throw Error('Paste a YouTube video link.');
  return {type:'youtube',name:'YouTube',id};
 }
 return {type:'url',url:u.href,name:(u.pathname.split('/').pop()||host).slice(0,180)};
}
function inspect(url,cors=false,timeout=18000){
 const probe=document.createElement('video');probe.preload=cors?'metadata':'auto';probe.playsInline=true;if(cors)probe.crossOrigin='anonymous';
 return new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>done(false),timeout);
  function done(ok){
   clearTimeout(timer);probe.onloadeddata=probe.onloadedmetadata=probe.onerror=null;probe.removeAttribute('src');probe.load();
   if(ok)resolve();else reject(Error('Unable to play this source. Try an H.264 MP4 or a direct video URL.'));
  }
  probe[cors?'onloadedmetadata':'onloadeddata']=()=>done(probe.videoWidth>0&&Number.isFinite(probe.duration)&&probe.duration>0);
  probe.onerror=()=>done(false);probe.src=url;
 });
}
async function choose(input){
 if(!live||loading)return;
 const initial=room.screening;
 const resume=mine()&&room.source?.type==='file'&&(!objectURL||session?.failed)&&input instanceof File&&input.name.slice(0,200)===room.source.name&&input.size===room.source.size;
 if(!resume&&room.source&&!confirm('Replace this screening for both of you? Its chat and ratings will leave the player.'))return;
 loading=true;$('options').close();toast('Checking video…');
 let url;
 try{
  const local=input instanceof File;
  if(local&&present()&&!(video.captureStream||video.mozCaptureStream))throw Error('This browser cannot host files. Try desktop Chrome or Edge.');
  const src=local?{type:'file',name:input.name.slice(0,200),size:input.size}:direct(input);
  if(local){url=URL.createObjectURL(input);const hash=await movieHash(input).catch(()=>null);if(hash)src.hash=hash;if(resume&&room.source.hash&&hash!==room.source.hash)throw Error('This file is not the original screening file.');}
  if(src.type!=='youtube')await inspect(url||src.url);
  if(!live||room.screening!==initial)throw Error('Screening changed. Select your source again.');
  if(resume){
   if(session?.failed){
    localFile=input;await retryFilm();return;
   }
   selected=input;await loadFilm(room.screening);return;
  }
  selected=local?input:null;
  await command('load',src);
  toast('Screening loaded');
 }finally{if(url)URL.revokeObjectURL(url);loading=false}
}
function options(){if(live){$('options').showModal();$('url').focus()}}
click('source',options);click('paste',options);
for(const id of ['choose','fileButton'])click(id,()=>$('file').click());
$('file').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)choose(f).catch(error)};
$('links').onsubmit=e=>{e.preventDefault();choose($('url').value.trim()).catch(error)};
click('clear',()=>{if(confirm('End this screening for both of you?')){$('options').close();return command('clear')}});
window.ondragover=e=>{e.preventDefault();root.classList.add('drag')};
window.ondragleave=()=>root.classList.remove('drag');
window.ondrop=e=>{e.preventDefault();root.classList.remove('drag');if(e.dataTransfer.files.length)choose(e.dataTransfer.files[0]).catch(error)};
// A media error terminates the browser's decoder, not the screening. Tie
// callbacks and timers to this exact source, including same-screen retries.
let localFile=null,session=null,bufferRequest=null;
// A killed tab cannot send leave, so the server clock may run past the
// film. Keep one local bookmark per member, never a URL, name or file.
function bookmarkKey(){return 'wabby-theatre-last-'+me.id}
function readBookmark(id){
 try{
  const mark=JSON.parse(localStorage.getItem(bookmarkKey()));
  if(mark?.id===id&&Number.isFinite(mark.at)&&mark.at>0)return mark.at;
 }catch{} // Storage can be disabled.
 return 0;
}
function saveBookmark(s,force=false){
 if(!s||!current(s)||!s.started||!prepared||video.seeking||video.ended||seeking||s.saved)return;
 const stamp=Date.now(),at=s.health?.confirmed?s.health.visibleAt:video.currentTime;
 if(!force&&(video.paused||!running()||stamp-(s.written||0)<4000))return;
 if(!Number.isFinite(at)||at<=0||at>=s.length)return;
 try{localStorage.setItem(bookmarkKey(),JSON.stringify({id:s.id,at}));s.written=stamp}catch{}
}
function forgetBookmark(){
 try{localStorage.removeItem(bookmarkKey())}catch{}
}
click('resumeSaved',async()=>{
 const s=session;
 if(!s?.saved||!current(s)||room.playing||!prepared)return;
 await seek(s.saved);
 if(current(s)){s.saved=0;saveBookmark(s,true);render()}
});
function clearCapture(){
 if(!capture)return;
 capture.onaddtrack=null;
 capture.getTracks().forEach(track=>track.stop());capture=null;
}
function clearVideo(replace){
 clearCapture();
 video.onwaiting=video.oncanplay=video.onerror=video.onended=video.onloadeddata=null;
 video.onloadedmetadata=video.onseeked=video.onplaying=video.ontimeupdate=null;
 video.pause();video.srcObject=null;video.removeAttribute('src');video.removeAttribute('crossorigin');video.load();
 if(replace){
  const old=video;video=old.cloneNode(false);old.replaceWith(video);
  video.volume=+$('volume').value;
 }
 if(objectURL)URL.revokeObjectURL(objectURL);
 objectURL=null;
}
function cancelSession(){
 if(session){clearTimeout(session.retry);clearTimeout(session.watch);session.stream?.close();session=null}
 clearTimeout(bufferTimer);bufferTimer=null;bufferRequest=null;waiting=false;seeking=false;
}
function current(s,el){return live&&s===session&&s.id===room?.screening&&(!el||el===video)}
function shareFile(){
 if(!localFile||!present()||capture||!prepared||!session||failure)return;
 try{
  const stream=capture=(video.captureStream||video.mozCaptureStream).call(video);
  if(!stream.getVideoTracks().length)throw Error();
  stream.onaddtrack=()=>{if(stream===capture){spatial.refresh();publish().catch(error)}};
  publish().then(beat).catch(error);connect();
 }catch{
  clearCapture();
  failure='This device cannot share the file. Try desktop Chrome or Edge.';render();
 }
}
function mediaMessage(code,local){
 if(code===3)return 'The browser could not decode this section. Retry here or choose another point in the film.';
 if(code===2)return local?'The file could not be read. Check that it is still available.':'The video connection was interrupted. Check the network or link.';
 if(code===4)return local?'The browser cannot read this file or codec.':'The video link may have expired or the format is unsupported.';
 return 'Playback was interrupted. Try again from your saved position.';
}
// Hold the shared clock until the same viewer has decodable frames again.
// Serialize a quick canplay behind an in-flight buffer RPC.
function holdClock(){
 if(waiting)return bufferRequest;
 if(!room?.playing||guest())return;
 waiting=true;
 const request=command('buffer',true).catch(e=>{
  if(bufferRequest===request)error(e);
 });
 return bufferRequest=request;
}
function unstall(s){
 if(!room?.stalled.includes(me.id)||!room.playing||waiting)return;
 if(s){
  if(s.releaseAfter>Date.now())return;
  s.releaseAfter=Date.now()+5000;
 }
 command('buffer',false).then(()=>{if(s)s.releaseAfter=0}).catch(error);
}
function releaseClock(){
 clearTimeout(bufferTimer);bufferTimer=null;
 if(!waiting)return;
 waiting=false;
 const request=bufferRequest;
 request?.then(()=>{
  if(request!==bufferRequest||waiting||!live)return;
  bufferRequest=null;
  unstall(session);
 });
}
// Track the clock and presented frames separately. A decoder can stop
// presenting video while audio continues, without emitting waiting/error.
function monitor(s,stamp=Date.now()){
 if(!s||!prepared||s.failed||s.recovering)return;
 if(!waiting&&!bufferRequest&&video.readyState>=3)unstall(s);
 if(!running()||seeking||waiting||document.hidden||!$('unlock').hidden||video.ended){
  s.health=null;return;
 }
 const t=video.currentTime,q=video.getVideoPlaybackQuality?.();
 const frames=q&&q.totalVideoFrames-q.droppedVideoFrames;
 let h=s.health;
 if(!h||stamp-h.sample>3500||stamp<h.sample){
  s.health={sample:stamp,at:t,moved:stamp,frames,shown:stamp,visibleAt:t,confirmed:frames>0};
  return;
 }
 h.sample=stamp;
 if(video.seeking){
  h.seekStart??=stamp;
  if(stamp-h.seekStart>=15000)recover(s,2,t);
  return;
 }
 if(h.seekStart!=null||Math.abs(t-h.at)>4){s.health=null;return}
 if(Math.abs(t-h.at)>.04){h.at=t;h.moved=stamp}
 if(frames!==h.frames){
  if(frames>h.frames)h.confirmed=true;
  h.frames=frames;h.shown=stamp;h.visibleAt=t;
 }
 // A frozen clock must not be hidden by the drift correction in sync().
 h.stuck=stamp-h.moved>=500;
 if(stamp-h.moved>=6500)recover(s,2,t);
 else if(h.confirmed&&video.videoWidth&&stamp-h.shown>=12000&&t-h.visibleAt>=9&&duration()-t>2){
  recover(s,3,h.visibleAt);
 }
}
function recover(s,code,rewind){
 if(!current(s)||s.retry||s.failed)return;
 clearTimeout(s.watch);clearTimeout(bufferTimer);bufferTimer=null;
 const el=video;
 // Keep a good playhead even if the media element resets to zero on error.
 if(!s.recovering){
  s.at=rewind??(el.currentTime||s.last||target());
  s.rewind=rewind;s.health=null;
  s.length=s.length||duration();s.recovering=true;
 }
 s.code=code;prepared=false;seeking=false;el.pause();
 s.stream?.close();s.stream=null;
 $('unlock').hidden=true;
 previews.reset();
 if(s.attempts>=3||(!s.started&&code===4)){
  s.failed=true;s.recovering=false;
  $('repairTime').max=Math.max(0,Math.floor((s.length||0)-.1));
  $('repairTime').value=Math.floor(s.at);$('repairTime').oninput();
  failure=mediaMessage(code,!!localFile);
  if(room.playing)command('pause').catch(error);
  bufferRequest=null;waiting=false;render();return;
 }
 const delay=[250,900,2100][s.attempts++];
 const hold=holdClock();
 s.retry=setTimeout(async()=>{
  await hold;
  if(!current(s,el))return;
  // Replay the missed interval only while this viewer holds the room.
  // An intervening seek or pause always wins.
  if(s.rewind!=null&&room.playing&&room.stalled.includes(me.id)&&target()>s.rewind+.5){
   try{await command('seek',s.rewind)}catch(e){error(e)}
   if(!current(s,el))return;
  }
  s.rewind=null;
  s.retry=null;restart(s);
 },delay);
 render();
}
function restart(s){
 if(!current(s))return;
 clearTimeout(s.watch);
 // Release decoder, preview and audio resources. Keep the File itself,
 // captions, shared settings, volume and WebRTC peer across reloads.
 prepared=false;failure='';previews.reset();spatial.detach();
 clearVideo(true);
 // A direct link's later range requests may lack CORS headers. The
 // final retry uses ordinary media playback with no Web Audio attachment.
 if(!localFile&&s.attempts>=3)corsReady=false;
 openVideo(s);
}
function openVideo(s){
 const el=video;
 if(localFile)objectURL=URL.createObjectURL(localFile);
 s.health=null;
 if(corsReady)el.crossOrigin='anonymous';
 let attached=false;
 function ready(){
  if(!current(s,el)||attached||s.retry||s.failed||el.error||el.seeking||el.readyState<2)return;
  if(s.recovering&&el.readyState<3)return;
  attached=true;clearTimeout(s.watch);
  if(s.saved&&(room.playing||s.saved>=duration()||Math.abs(target()-s.saved)<5))s.saved=0;
  if(s.recovering){
   s.recovering=false;s.progress=0;
   releaseClock();
  }
  s.started=true;s.length=duration()||s.length;s.last=el.currentTime;prepared=true;failure='';
  shareFile();
  spatial.refresh();render();sync();
 }
 el.onerror=()=>{
  if(!current(s,el)||s.failed||s.retry)return;
  const code=el.error?.code||2;
  if(corsReady&&!s.started){
   corsReady=false;el.removeAttribute('crossorigin');el.src=direct(room.source.url).url;return;
  }
  recover(s,code);
 };
 el.onloadedmetadata=()=>{
  if(!current(s,el)||!s.recovering||s.retry||s.failed)return;
  // Seek before the first frame so a retry never starts playing at zero.
  const at=room.stalled.includes(me.id)||!room.playing?target():s.at;
  if(at>0&&duration())el.currentTime=Math.min(at,Math.max(0,duration()-.05));
 };
 el.onended=()=>{
  if(!current(s,el)||!prepared)return;
  if(s.length-el.currentTime>2.5)recover(s,2,el.currentTime||s.last);
  else if(room.playing){forgetBookmark();ended()}
 };
 el.onwaiting=()=>{if(current(s,el)&&prepared)buffer(true)};
 el.oncanplay=el.onplaying=()=>{
  if(!current(s,el)||s.retry||s.failed)return;
  ready();if(prepared)buffer(false);
 };
 el.onloadeddata=el.onseeked=ready;
 el.ontimeupdate=()=>{
  if(!current(s,el)||!prepared||el.seeking)return;
  const delta=el.currentTime-s.last;
  s.last=el.currentTime;
  // Count actual progress. Neither a seek nor audio over a frozen picture
  // should replenish the retry budget.
  if(s.attempts&&!el.paused&&running()){
   if(delta<0||delta>1.5)s.progress=0;
   else if(!s.health?.confirmed||Date.now()-s.health.shown<2000)s.progress=(s.progress||0)+delta;
   if(s.progress>=12)s.attempts=0;
  }
 };
 s.watch=setTimeout(()=>{if(current(s,el)&&!attached)recover(s,s.code||2)},s.recovering?15000:30000);
 if(s.attempts===2&&localFile&&s.length&&typeof Worker!=='undefined'&&typeof MediaSource!=='undefined'&&
   (localFile.type==='video/mp4'||/\.(mp4|m4v)$/i.test(localFile.name))){
  try{
   s.stream=streamMP4(el,localFile,s.length,s.at,()=>{if(current(s,el))recover(s,s.code||3)});
   return;
  }catch{} // Workers or MediaSource may be blocked. Native playback remains available.
 }
 el.src=objectURL||direct(room.source.url).url;
}
async function retryFilm(skip=0){
 const s=session;
 if(!s?.failed||!current(s))return;
 const at=Math.min(s.at+skip,Math.max(0,(s.length||Infinity)-.1));
 s.failed=false;s.recovering=true;s.attempts=0;failure='';render();
 try{
  await command('seek',at);
  if(!current(s))return;
  s.at=at;restart(s);
 }catch(e){
  if(current(s)){s.failed=true;s.recovering=false;failure=mediaMessage(s.code,!!localFile);render()}
  error(e);
 }
}
click('retryFilm',()=>retryFilm());click('skipDamage',()=>retryFilm(5));
click('reopenFile',()=>$('file').click());
$('repairTime').oninput=()=>{$('repairAt').textContent='Retry at '+clock(+$('repairTime').value)};
click('repairAt',()=>retryFilm(+$('repairTime').value-session.at));

function stopFilm(){
 cancelSession();localFile=null;
 audioTest.stop();sentMix=false;
 youtubeName='';intelligence.reset();previews.reset();const replaceVideo=spatial.dispose();corsReady=false;
 failure='';$('waiting').hidden=true;waiting=false;clearTimeout(bufferTimer);prepared=false;
 $('stars').close();player?.destroy?.();player=null;$('embed').replaceChildren();
 clearVideo(replaceVideo);publish().catch(error);
 video.hidden=true;video.style.cssText='';
 $('welcome').hidden=false;$('embed').hidden=$('dock').hidden=$('unlock').hidden=$('reactions').hidden=true;
 root.classList.remove('youtube','immersive','sleep');
}
let ytApi;
async function youtube(src,id){
 if(!ytApi)ytApi=new Promise((resolve,reject)=>{
  window.onYouTubeIframeAPIReady=resolve;
  const script=document.createElement('script');script.src='https://www.youtube.com/iframe_api';
  script.onerror=()=>reject(Error('YouTube could not load. Check your connection.'));document.head.append(script);
 });
 await ytApi;
 if(id!==room?.screening)return;
 const box=document.createElement('div');$('embed').append(box);
 player=new YT.Player(box,{videoId:src.id,playerVars:{playsinline:1,origin:location.origin,controls:1,disablekb:1},events:{
  onReady:()=>{if(id===room?.screening){prepared=true;youtubeTitle();render();sync()}},
  onError:e=>{prepared=false;failed('YouTube cannot embed this video ('+e.data+'). Choose another link.')},
  onAutoplayBlocked:()=>{$('unlock').hidden=false},
  onStateChange:({data})=>{
   if(id!==room?.screening)return;
   youtubeTitle();if(data===0)ended();
   if(data===3)buffer(true);
   if(data===1||data===5||data===2)buffer(false);
   if(data===1&&!running())player.pauseVideo();
  }
 }});
}
function youtubeTitle(){
 if(youtubeName)return;
 // Best-effort title from the embed, never a prerequisite for playback.
 try{const title=player?.getVideoData?.()?.title;if(title){youtubeName=String(title).slice(0,180);updateFilmPreview(null,null);intelligence.youtubeTitle(youtubeName)}}catch{}
}
function failed(msg){
 failure=msg;prepared=false;toast(msg);$('status').textContent=msg;
 if(room?.ready.includes(me.id))command('away').catch(error);
}
async function loadFilm(id){
 failure='';
 const src=room.source;
 if(src.type==='youtube'){youtubeName='';updateFilmPreview(null,null);}
 $('welcome').hidden=true;$('dock').hidden=false;
 if(src.type==='youtube'){
  root.classList.add('youtube');$('embed').hidden=false;
  return youtube(src,id);
 }
 video.hidden=false;
 if(guest()){attachRemote();return}
 if(src.type==='file'){
  if(!selected||selected.name.slice(0,200)!==src.name||selected.size!==src.size){
   $('welcome').hidden=false;video.hidden=$('dock').hidden=true;render();return;
  }
  localFile=selected;selected=null;
 }
 const s=session={id,attempts:0,started:false,last:0,at:0,saved:readBookmark(id)};
 if(src.type==='url'){
  const supported=await inspect(direct(src.url).url,true,6500).then(()=>true,()=>false);
  if(!current(s))return;
  corsReady=supported;
 }
 openVideo(s);
}
function duration(){
 const n=guest()?remoteInfo.duration:player?player.getDuration?.():video.duration;
 return Number.isFinite(n)?n:0;
}
function position(){
 if(!room)return 0;
 return guest()?target():(player?player.getCurrentTime?.():video.currentTime)||0;
}
function buffer(on){
 if(!live||!room||guest())return;
 if(!on){
  if(session&&prepared)clearTimeout(session.watch);
  releaseClock();return;
 }
 if(waiting||!room.playing||bufferTimer)return;
 const s=session,el=video;
 bufferTimer=setTimeout(()=>{
  bufferTimer=null;
  if(!room?.playing||!prepared||el!==video||s!==session)return;
  holdClock();
  // Embedded players can buffer while paused without sending canplay.
  if(player){bufferTimer=setTimeout(()=>buffer(false),7000);return}
  if(s)s.watch=setTimeout(()=>{
   if(!current(s,el)||!waiting)return;
   if(el.readyState>=3&&!el.seeking)buffer(false);
   else recover(s,2);
  },12000);
 },750);
}
function ended(){
 if(room?.playing&&!guest())command('pause').then(()=>command('seek',0)).catch(error);
 if(!$('stars').open)$('stars').showModal();
}
function enable(el){
 el.play().then(()=>{if(el===video)$('unlock').hidden=true}).catch(e=>{if(e.name==='NotAllowedError')$('unlock').hidden=false});
}
let seeking=false,lastJump=0;
function sync(){
 if(!live||!room?.source||!prepared||seeking)return;
 const play=running()&&(soloPlaying()?!present():present()&&room.ready.length===2),at=target(),delta=at-position();
 if(guest()){
  if(video.srcObject&&video.paused&&$('unlock').hidden)enable(video);
  return;
 }
 if(player){
  if(!player.getPlayerState)return;
  const st=player.getPlayerState();
  if(Math.abs(delta)>1.15&&performance.now()-lastJump>2200&&st!==3){
   player.seekTo(at,true);lastJump=performance.now();
  }
  if(play&&![1,3].includes(st))player.playVideo();
  if(!play&&st===1)player.pauseVideo();
 }else{
  // Let a starved decoder fill its buffer without repeated drift seeks.
  if(waiting&&room.playing){if(!video.paused)video.pause();return}
  if(!(play&&session?.health?.stuck)&&Math.abs(delta)>(play ? .85 : .18)&&!video.seeking&&duration()&&video.readyState>=2){
   video.currentTime=Math.min(duration(),at);
  }
  const rate=play&&Math.abs(delta)>.12?1+Math.sign(delta)*.045:1;
  if(video.playbackRate!==rate)video.playbackRate=rate;
  if(play&&video.paused&&!video.ended)enable(video);
  if(!play&&!video.paused)video.pause();
 }
}
click('unlock',()=>{
 spatial.resume();$('unlock').hidden=true;
 if(player&&running())player.playVideo();
 if(video.srcObject||running()&&!player)enable(video);
 if($('voice').srcObject)enable($('voice'));
});
click('ready',()=>{
 spatial.resume();if(video.srcObject)enable(video);
 if($('voice').srcObject)enable($('voice'));
 return command('ready',!room.ready.includes(me.id));
});
click('play',()=>{
 if(!room?.source||$('play').disabled)return;
 spatial.resume();
 return command(room.playing?'pause':present()?'play':'play_solo');
});
function seek(sec){return command('seek',Math.min(Math.max(sec,0),Math.max(0,duration()-.1))).then(sync)}
$('seek').oninput=()=>{seeking=true;$('elapsed').textContent=clock(+$('seek').value)};
$('seek').onchange=()=>{seeking=false;seek(+$('seek').value).catch(error)};
$('seek').onblur=()=>{seeking=false};
click('back',()=>seek(position()-10));click('skip',()=>seek(position()+10));
function volume(n){
 $('volume').value=n;spatial.volume(n);
 player?.setVolume?.(n*100);
 icon($('speaker'),n?'volume':'silent',n?'Mute film':'Unmute film');
}
$('volume').oninput=e=>volume(+e.target.value);
click('speaker',()=>volume(+$('volume').value?0:1));
click('full',()=>document.fullscreenElement?document.exitFullscreen():root.requestFullscreen?root.requestFullscreen():video.webkitEnterFullscreen());
click('pip',()=>document.pictureInPictureElement?document.exitPictureInPicture():video.requestPictureInPicture());
click('ratio',()=>$('aspect').showModal());
for(const [label,fit] of [['Original','contain'],['Fill screen','cover'],['16 ∶ 9','16/9'],['4 ∶ 3','4/3']]){
 $('fits').append(button(label,()=>{
  video.style.cssText=fit.includes('/')?'object-fit:fill;aspect-ratio:'+fit+';height:auto;max-height:100%;max-width:100%':'object-fit:'+fit;
  $('aspect').close();
 }));
}
click('dim',()=>{root.classList.toggle('immersive');aside.hidden=true;wake()});
let hide;
function wake(){
 root.classList.remove('sleep');clearTimeout(hide);
 if(running()&&!player)hide=setTimeout(()=>{
  if(!running()||!$('reactions').hidden||seeking||!$('seekPreview').hidden)return;
  if($('dock').contains(document.activeElement))document.activeElement.blur();
  root.classList.add('sleep');
 },3100);
}
for(const event of ['pointermove','pointerdown','keydown'])root.addEventListener(event,wake);
window.addEventListener('keydown',e=>{if(e.key==='Escape')root.classList.remove('immersive')});

// Conversation is scoped to the screening. Use text nodes for every member-supplied value.
const messages=new Map(),emojis=['💜','😂','😮','😭','🔥','🍿'];
let reply=null;
function replyTo(item){
 reply=item;$('reply').hidden=!item;
 $('reply').textContent=item?'↪ '+item.body.slice(0,55)+'  ×':'';
 if(item)$('message').focus();
}
click('reply',()=>replyTo(null));
function showChat(show){
 aside.hidden=!show;$('peek').hidden=true;$('chat').classList.toggle('active',show);
 if(show)$('log').scrollTop=$('log').scrollHeight;
}
click('chat',()=>showChat(aside.hidden));click('peek',()=>showChat(true));
click('collapse',()=>showChat(false));click('float',()=>root.classList.toggle('floating'));
function display(item,history=false){
 if(item.screening!==room?.screening||messages.has(item.id))return;
 messages.set(item.id,item);
 const article=document.createElement('article'),label=document.createElement('small'),body=document.createElement('p');
 const self=item.sender===me.id,name=self?me.display_name:other.display_name;
 label.textContent=name+' · '+clock(item.at_sec);
 const parent=messages.get(item.reply);
 if(item.reply){
  const quote=document.createElement('div');quote.textContent='↪ '+(parent?.body.slice(0,70)||'Earlier message');
  label.append(quote);
 }
 body.textContent=item.body;
 article.append(label,body,button('Reply',()=>replyTo(item)),button('React',()=>{replyTo(item);$('reactions').hidden=false}));
 const log=$('log');const near=log.scrollHeight-log.scrollTop-log.clientHeight<60;
 log.append(article);if(near||self||history)log.scrollTop=log.scrollHeight;
 if(history)return;
 if(item.kind==='reaction'&&emojis.includes(item.body)){
  const pop=document.createElement('span');pop.textContent=item.body;$('pops').append(pop);setTimeout(()=>pop.remove(),2400);
  if(player)toast(name+' '+item.body);
 }
 if(!self&&item.kind==='request')toast(name+' asked for a pause.');
 if(!self&&aside.hidden){
  $('peek').lastChild.nodeType===3&&$('peek').lastChild.remove();
  $('peek').append(name+' · '+item.body.slice(0,40));$('peek').hidden=false;
  if(player)toast(name+' · '+item.body.slice(0,40));
 }
}
async function restoreChat(){
 if(!room)return;
 const {data,error:err}=await db.from('theatre_chat').select('*').eq('screening',room.screening).order('sent',{ascending:false}).limit(150);
 if(err)throw err;data.reverse().forEach(i=>display(i,true));
}
async function post(kind,body){
 if(!live||!room||!body.trim())return;
 const {data,error:err}=await db.from('theatre_chat').insert({kind,body:body.trim(),reply:reply?.id||null,screening:room.screening,at_sec:Math.floor(position())}).select().single();
 if(err)throw err;
 display(data);replyTo(null);$('reactions').hidden=true;
}
$('send').onsubmit=e=>{
 e.preventDefault();const value=$('message').value;
 post('message',value).then(()=>{if($('message').value===value)$('message').value=''}).catch(error);
};
click('emote',()=>$('reactions').hidden=!$('reactions').hidden);
for(const emoji of emojis)$('reactions').append(button(emoji,()=>post('reaction',emoji)));
click('request',async()=>{await post('request','Can we pause?');toast('Pause requested')});
click('rate',()=>$('stars').showModal());
for(let i=1;i<=5;i++){
 const b=button('★',()=>command('rate',i));b.setAttribute('aria-label',i+' stars');$('rating').append(b);
}
function showtime(){
 const ms=Date.parse(room.starts)-now();
 $('count').hidden=!room.starts;
 if(room.starts)$('count').textContent=ms>0?'Starts in '+clock(Math.ceil(ms/1000)):'Showtime';
 $('count').title=room.starts?new Date(room.starts).toLocaleString():'';
 return ms>0;
}
click('calendar',()=>{
 if(!room)return;
 const d=new Date(room.starts||now()+3600000);
 $('date').value=new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,16);
 $('cancelPlan').hidden=!room.starts;$('schedule').showModal();
});
click('count',()=>$('calendar').click());
$('plan').onsubmit=e=>{
 e.preventDefault();
 const d=new Date($('date').value);
 if(+d<=now()){$('date').setCustomValidity('Choose a future time');$('date').reportValidity();return}
 $('schedule').close();
 command('schedule',{starts:d.toISOString()}).then(()=>toast('Showtime saved. Use Invite to send it.')).catch(error);
};
$('date').oninput=()=>$('date').setCustomValidity('');
click('cancelPlan',()=>{$('schedule').close();return command('schedule',{})});
click('invite',async()=>{
 if(!live||!room)return;
 const time=room.starts?' · '+new Date(room.starts).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'})+' ('+Intl.DateTimeFormat().resolvedOptions().timeZone+')':'';
 const url=new URL('theatre.html',location.href);
 const {error:err}=await db.from('messages').insert({id:crypto.randomUUID(),sender_id:me.id,content:'Join me in Wabby Theatre'+time+'\n'+url.href});
 if(err)throw err;toast('Invitation sent to '+other.display_name);
});
function updateControls(){
 if(!room)return;
 const future=showtime(),both=room.ready.length===2&&present();
 const available=prepared&&!failure&&(!guest()||remoteInfo.stream&&linkState==='connected');
 const solo=!present()&&!guest();
 const canPlay=available&&!future&&(solo||both&&(room.source?.type!=='file'||linkState==='connected'));
 const recovering=session?.recovering,broken=session?.failed;
 const waitingOnHost=guest()&&(!available||(!room.playing&&!room.seconds));
 $('waiting').hidden=!(waitingOnHost||failure||recovering);
 $('waitingTitle').textContent=recovering?'Resuming at '+clock(session.at):broken?'Playback stopped at '+clock(session.at):failure?'Video unavailable':room.source?.name||'';
 const saved=session?.saved;
 $('resumeSaved').hidden=!(saved&&prepared&&!room.playing&&!failure&&!recovering&&Math.abs(target()-saved)>=5);
 if(saved)$('resumeSaved').textContent='Return to '+clock(saved);
 $('repairActions').hidden=!broken;
 $('reopenFile').hidden=!localFile;
 $('repairPosition').hidden=!broken||!session.length;
 $('skipDamage').hidden=!broken||session.code!==3||session.at+5>=session.length;
 $('waitingHint').textContent=recovering?'Reopening video · Attempt '+Math.max(1,session.attempts)+' of 3':failure||(available?(both?'Press play to begin together':'Select Ready when you want to start'):'Connecting to '+other.display_name+'…');
 $('ready').hidden=!!room.source&&solo;
 $('ready').disabled=!available||solo;
 icon($('play'),room.playing?'pause':'play',room.playing?(solo?'Pause':'Pause together'):(solo?'Play solo':'Play together'));
 $('play').disabled=!room.playing&&!canPlay;
 $('seek').disabled=$('back').disabled=$('skip').disabled=!!(recovering||broken)||!duration();
 $('status').textContent=recovering?'Restoring playback…':failure||(!room.source?'Choose a video to begin':!available?
  (guest()?'Waiting for stream':mine()&&room.source.type==='file'&&!objectURL?'Reselect your video':'Preparing video'):
  future?'Scheduled':room.stalled.length?(solo?'Buffering…':'Buffering together…'):
  solo?(room.playing?'Watching solo':'Press play to watch solo'):
  room.source.type==='file'&&mine()&&!capture?'Sharing unavailable on this browser':
  !both?room.ready.includes(me.id)?'Waiting for '+other.display_name:'Ready when you are':
  room.playing?'Watching together':'Both ready · Press play');
 if(remoteInfo.mic)$('status').textContent+=' · Voice on';
}
function render(){
 if(!live||!room)return;
 const src=room.source,yt=src?.type==='youtube',ready=room.ready.includes(me.id);
 $('hello').textContent='Welcome, '+me.display_name;
 $('sub').textContent=src?.type==='file'&&mine()&&!objectURL?'Reselect '+src.name+' to resume.':'Movie night with '+other.display_name;
 $('title').textContent=filmMeta?.name||youtubeName||src?.name||'Private cinema';
 $('filmInfo').disabled=!src;refreshPreviewCard();
 $('entry').hidden=false;$('clear').hidden=!src;$('rate').disabled=!src;
 $('me').classList.toggle('set',ready);$('other').classList.toggle('set',room.ready.includes(other.id)&&present());
 $('ready').setAttribute('aria-pressed',String(ready));
 $('ready').textContent=ready?'✓ Ready':'Ready';
 $('ready').classList.toggle('active',ready);
 $('scores').textContent=[me,other].map(u=>u.display_name+'  '+(room.ratings[u.id]?room.ratings[u.id]+'/5':'Unrated')).join('  ·  ');
 [...$('rating').children].forEach((b,i)=>b.classList.toggle('lit',room.ratings[me.id]>i));
 $('ratio').hidden=yt;$('pip').hidden=yt||!document.pictureInPictureEnabled;
 updateControls();wake();
}
function tick(){
 if(!live||!room)return;
 if(!present()&&lastBeat)lost();
 updateControls();refreshPreviewCard();
 const connected=present()&&remote;
 root.classList.toggle('online',!!connected);
 $('signal').textContent=!remote?'Reconnecting':!connected?'Solo':linkState&&linkState!=='connected'?'Connecting':stats||'Together';
 $('quality').title=$('signal').textContent+' · Reconnect';
 if(!room.source)return;
 monitor(session);
 saveBookmark(session);
 if(!seeking){
  const restore=session?.failed||session?.recovering;
  const at=restore?session.at:position(),length=restore?session.length:duration();
  $('elapsed').textContent=clock(at);$('duration').textContent=clock(length);
  $('seek').max=length||1;$('seek').value=at;
 }
 sync();
}
function reconnect(){
 if(!live)return;
 resetPeer();beat();command('read').then(async()=>{
  if(present()&&(mic||remoteInfo.mic||room.source?.type==='file')){await connect();if(me.id>other.id)peer?.start()}
  await restoreChat();
 }).catch(error);
}
click('quality',reconnect);
async function init(){
 if(!db)throw Error('Could not load the connection library. Reload to retry.');
 const {data}=await db.auth.getSession();
 if(!data.session){$('login').hidden=false;throw Error('Sign in to enter your private theatre.')}
 accessToken=data.session.access_token;
 const uid=data.session.user.id;
 const {data:members,error:err}=await db.from('members').select('id,display_name,avatar_path');
 if(err)throw err;
 me=members.find(u=>u.id===uid);other=members.find(u=>u.id!==uid);
 if(!me||!other)throw Error('This room is for Tiny Wabbies members.');
 avatar('me',me);avatar('other',other);
 db.auth.onAuthStateChange((event,session)=>{
  accessToken=session?.access_token;
  if(event==='TOKEN_REFRESHED'&&session)setTimeout(()=>db.realtime?.setAuth?.(session.access_token),0);
  if(event==='SIGNED_OUT'||session&&session.user.id!==uid)location.replace('./');
 });
 await command('join');
 db.channel('screening-'+device)
  .on('postgres_changes',{event:'UPDATE',schema:'public',table:'theatre_room'},e=>apply(e.new))
  .on('postgres_changes',{event:'INSERT',schema:'public',table:'theatre_chat'},e=>display(e.new))
  .subscribe(status=>{if(status==='SUBSCRIBED')command('read').then(restoreChat).catch(error)});
 await db.realtime?.setAuth?.(data.session.access_token);
 signal=db.channel('theatre-v1',{config:{private:true,broadcast:{self:false}}})
  .on('broadcast',{event:'signal'},packet)
  .subscribe(status=>{remote=status==='SUBSCRIBED';if(remote)beat()});
 // Presence expires if a tab disappears before its keepalive can arrive.
 let pulsing=false;
 setInterval(async()=>{
  if(!live||pulsing)return;
  pulsing=true;
  try{await command('pulse')}catch(e){if(live&&navigator.onLine)console.warn('Theatre presence refresh failed')}
  finally{pulsing=false}
 },5000);
 setInterval(tick,650);setInterval(beat,2500);
 setInterval(async()=>{if(peer)stats=await peer.quality().catch(()=>'')},4000);
 setInterval(()=>{if(live)command('read').catch(()=>{if(!navigator.onLine)remote=false})},30000);
 window.addEventListener('online',reconnect);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&live)command('read').then(sync).catch(error)});
 window.addEventListener('pagehide',()=>{
  saveBookmark(session,true);
  if(live&&room&&accessToken){
   fetch(endpoint+'/rest/v1/rpc/theatre_command',{method:'POST',keepalive:true,
    headers:{apikey:key,Authorization:'Bearer '+accessToken,'Content-Type':'application/json'},
    body:JSON.stringify({op:'leave',device,screen_id:room.screening})
   }).catch(()=>{});
  }
  send({bye:true});live=false;stopMic();resetPeer();stopFilm();
 });
 window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()});
}
// Audio settings follow the room. The local file hash and
// on-demand guest preview frames use the existing private screening channel.
let filmMeta=null,filmHint=null,youtubeName='';
function mediaInfo(){
 return {video,source:room?.source,screen:room?.screening,prepared,cors:corsReady,
  guest:guest(),rendered:guest()&&remoteInfo.rendered,track:(guest()?film:capture)?.getAudioTracks()[0]||null,
  url:guest()?null:objectURL||video.currentSrc,duration:duration()};
}
function updateFilmPreview(meta,hint){
 filmMeta=meta;filmHint=hint;
 const src=room?.source;
 const poster=meta?.poster||(src?.type==='youtube'?'https://i.ytimg.com/vi/'+src.id+'/mqdefault.jpg':'');
 const name=meta?.name||youtubeName||src?.name||'Film preview';
 const episode=hint?.episode!=null?'S'+hint.season+' · E'+hint.episode:'';
 const year=[meta?.year,episode,meta?.rating?'IMDb '+meta.rating:null].filter(Boolean).join(' · ');
 for(const id of ['filmPoster','previewPoster']){
  const el=$(id);el.hidden=!poster;if(poster){if(el.getAttribute('src')!==poster)el.src=poster;el.referrerPolicy='no-referrer';}else el.removeAttribute('src');
 }
 $('filmName').textContent=$('previewTitle').textContent=name;$('filmYear').textContent=$('previewYear').textContent=year;
 $('filmDescription').textContent=meta?.description||(src?.type==='youtube'?'YouTube screening. Use Find or correct title to look up a film or episode.':'No confirmed movie information yet. Search or correct the title.');
 $('title').textContent=src?name:'Private cinema';refreshPreviewCard();
}
function refreshPreviewCard(){
 $('previewCard').hidden=!(!failure&&!session?.recovering&&room?.source&&(filmMeta||room.source.type==='youtube')&&!room.playing&&position()<1&&!$('dock').hidden);
}
click('filmInfo',()=>{if(room?.source){updateFilmPreview(filmMeta,filmHint);$('filmPanel').showModal()}});
click('previewCard',()=>{$('filmInfo').click()});
click('filmSearch',()=>{$('filmPanel').close();$('cc').click()});
const intelligence=createIntelligence({position,video:()=>video,toast,canShow:()=>!!room?.source&&prepared&&!$('dock').hidden,onMeta:updateFilmPreview});
const audioTest=createAudioTest(()=>!!room?.playing);
const spatial=createSpatialAudio({getInfo:mediaInfo,toast,onProgram:()=>publish().catch(error),save:settings=>command('audio',settings)});
const previews=createPreviews({getInfo:mediaInfo,send,clock});
init().catch(e=>{$('sub').textContent=e.message;$('hello').textContent='Wabby Theatre'});
