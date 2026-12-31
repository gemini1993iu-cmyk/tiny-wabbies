// Local headphone spatialization only. The remote film and voice tracks remain untouched.
export function spatialMix(mode,intensity){
 const wet=mode==='stereo'?0:Math.max(0,Math.min(1,intensity))*(mode==='orbit'?.70:.57);
 return {dry:1-wet*.65,wet:wet*.60};
}
export function speakerPosition(mode,side,seconds,speed=1){
 const angle=side*(mode==='orbit'?.52:.92)+(mode==='orbit'?seconds*(2*Math.PI/15)*speed:0);
 return {x:Math.sin(angle)*1.8,y:mode==='orbit'?.18*Math.sin(angle*2):.1,z:-Math.cos(angle)*1.8};
}
export function createSpatialAudio({getInfo,toast}){
 const $=id=>document.getElementById(id),dialog=$('audioPanel'),status=$('audioStatus');
 let mode='stereo',graph=null,building=false,generation=0,volume=1,orbitTimer;
 function info(){return getInfo()}
 function message(s){status.textContent=s}
 function ui(){
  $('spatial').classList.toggle('active',mode!=='stereo');
  $('spatial').setAttribute('aria-pressed',String(mode!=='stereo'));
  for(const b of dialog.querySelectorAll('[data-mode]'))b.setAttribute('aria-pressed',String(b.dataset.mode===mode));
 }
 function availability(){
  const i=info();
  if(!i.source)return 'Choose a video first.';
  if(i.source.type==='youtube')return 'YouTube embeds keep audio inside their own player. Stereo playback remains available.';
  if(!i.prepared)return 'Wait for this video to finish loading.';
  if(i.source.type==='url'&&!i.cors)return 'This video server does not permit audio processing (CORS). Stereo remains available.';
  if(i.source.type==='file'&&!i.track)return 'Waiting for a film audio track. Start playback, then try again.';
  if(!(window.AudioContext||window.webkitAudioContext))return 'Spatial audio is not supported by this browser.';
  return '';
 }
 function updatePosition(){
  if(!graph||mode==='stereo')return;
  const {ctx,panners}=graph,t=ctx.currentTime;
  for(let i=0;i<panners.length;i++){
   const p=panners[i],pos=speakerPosition(mode,i===0?-1:1,t,+$('orbitSpeed').value);
   for(const [param,value] of [[p.positionX,pos.x],[p.positionY,pos.y],[p.positionZ,pos.z]])param.setTargetAtTime(value,t,.055);
  }
 }
 function mix(){
  if(!graph)return;
  const {ctx,dry,wet}=graph,t=ctx.currentTime,m=spatialMix(mode,+$('spatialIntensity').value);
  dry.gain.setTargetAtTime(m.dry,t,.035);wet.gain.setTargetAtTime(m.wet,t,.035);
  clearInterval(orbitTimer);updatePosition();
  if(mode==='orbit')orbitTimer=setInterval(updatePosition,65);
 }
 function applyVolume(n){
  volume=n;const el=info().video;
  if(graph){
   graph.master.gain.setTargetAtTime(n,graph.ctx.currentTime,.025);
   if(graph.track)el.volume=n;else el.volume=1;
  }else el.volume=n;
 }
 function release(){
  generation++;clearInterval(orbitTimer);
  const old=graph;graph=null;mode='stereo';ui();
  if(!old)return false;
  old.source.disconnect();old.master.disconnect();old.ctx.close().catch(()=>{});
  old.video.muted=old.wasMuted;old.video.volume=volume;
  return !old.track; // A MediaElementSource permanently owns its media element; caller replaces it.
 }
 async function activate(next){
  if(building)return;
  if(next==='stereo'){
   if(graph?.track){release()} // fully restore native WebRTC/file playback
   else{mode='stereo';mix();ui()}
   message('Original stereo audio.');return;
  }
  const unavailable=availability();if(unavailable){message(unavailable);return}
  const i=info();
  if(graph&&(graph.video!==i.video||graph.track!==i.track)){release()}
  if(graph){
   try{await graph.ctx.resume();mode=next;mix();ui();message(next==='orbit'?'Orbit 8D · moving binaural sound.':'Cinema · wide binaural sound.')}
   catch{message('Tap the audio mode again to enable sound.')}
   return;
  }
  building=true;const token=++generation;let ctx,attached=false,newGraph;
  try{
   ctx=new (window.AudioContext||window.webkitAudioContext)();
   await ctx.resume(); // initiated inside the user's click
   if(token!==generation||info().video!==i.video||info().screen!==i.screen){await ctx.close();return}
   if(ctx.state!=='running')throw Error('Your browser has blocked audio. Tap again to enable it.');
   const dry=ctx.createGain(),wet=ctx.createGain(),master=ctx.createGain(),stereo=ctx.createGain(),split=ctx.createChannelSplitter(2);
   stereo.channelCount=2;stereo.channelCountMode='explicit';stereo.channelInterpretation='speakers';
   const limiter=ctx.createDynamicsCompressor();limiter.threshold.value=-3;limiter.knee.value=5;limiter.ratio.value=12;limiter.attack.value=.003;limiter.release.value=.18;
   dry.gain.value=1;wet.gain.value=0;master.gain.value=volume;
   dry.connect(master);wet.connect(limiter).connect(master);master.connect(ctx.destination);
   stereo.connect(split);const panners=[];
   for(let j=0;j<2;j++){
    const p=ctx.createPanner();p.panningModel='HRTF';p.distanceModel='inverse';p.refDistance=1;p.rolloffFactor=0;
    const level=ctx.createGain();level.gain.value=.5;split.connect(p,j);p.connect(level).connect(wet);panners.push(p);
    if(!p.positionX)throw Error('This browser does not support HRTF position control.');
   }
   // This is deliberately the last potentially irreversible operation.
   const source=i.track?ctx.createMediaStreamSource(new MediaStream([i.track])):ctx.createMediaElementSource(i.video);
   attached=!i.track;
   newGraph={ctx,source,dry,wet,master,panners,track:i.track,video:i.video,wasMuted:i.video.muted};
   source.connect(dry);source.connect(stereo);
   graph=newGraph;
   if(i.track)i.video.muted=true;else i.video.volume=1;
   mode=next;mix();ui();message(next==='orbit'?'Orbit 8D · moving binaural sound.':'Cinema · wide binaural sound.');
  }catch(e){
   if(attached&&newGraph){graph=newGraph;mode='stereo';mix();ui();message('Spatial effect unavailable; stereo bypass is active.')}
   else{await ctx?.close().catch(()=>{});message(e.message||'Unable to initialize spatial audio.');}
  }finally{building=false}
 }
 $('spatial').onclick=()=>{if(!dialog.open){message(availability()||(mode==='stereo'?'Choose an audio mode. Headphones recommended.':'Headphones recommended.'));dialog.showModal()}};
 for(const b of dialog.querySelectorAll('[data-mode]'))b.onclick=()=>activate(b.dataset.mode);
 $('spatialIntensity').oninput=mix;$('orbitSpeed').oninput=updatePosition;
 function refresh(){
  if(graph?.track&&(info().track!==graph.track||info().video!==graph.video)){release();message('Film audio changed. Select an immersive mode again.')}
 }
 return {dispose:release,refresh,volume:applyVolume,resume(){graph?.ctx.resume().catch(()=>toast('Open Audio and tap a mode to enable sound.'))}};
}
