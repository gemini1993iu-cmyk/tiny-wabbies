import {createTheatreRenderer,spatialMix,speakerPosition} from './theatre-audio-graph.js?v=340';
import {defaults} from './theatre-binaural.js?v=340';
export {spatialMix,speakerPosition};
export function createSpatialAudio({getInfo,toast,save,onProgram=()=>{},makeRenderer=createTheatreRenderer}){
 const $=id=>document.getElementById(id),dialog=$('audioPanel'),status=$('audioStatus');
 const controls={intensity:'spatialIntensity',speed:'orbitSpeed',detail:'ambientDetail',bass:'bassImpact',room:'roomDepth'};
 const buttons=dialog.querySelectorAll('[data-mode]');
 let graph=null,pending=null,volume=1,layout=0,canEdit=false,mode='stereo',settings=defaults,failed=false;
 let confirmed=defaults,revision='',queued=null,sending=false;
 function ui(){
  $('spatial').classList.toggle('active',mode!=='stereo');
  $('spatial').setAttribute('aria-pressed',String(mode!=='stereo'));
  $('audioOwner').textContent=canEdit?'Your changes apply to both Wabbies.':'Brown Wabby controls 8D for both seats.';
  for(const b of buttons){b.disabled=!canEdit;b.setAttribute('aria-pressed',String(b.dataset.mode===settings.mode))}
  for(const [k,id] of Object.entries(controls)){$(id).disabled=!canEdit;$(id).value=settings[k]}
  $('dialogueLock').disabled=!canEdit;$('dialogueLock').checked=settings.dialogueLock;
  $('audioReset').disabled=!canEdit;$('audioReset').hidden=!canEdit;
 }
 function availability(){
  const i=getInfo();
  if(!i.source)return 'Choose a video first.';
  if(i.source.type==='youtube')return 'YouTube keeps sound inside its player. Original audio is active.';
  if(!i.prepared)return 'Waiting for the film to load.';
  if(i.source.type==='url'&&!i.cors)return 'This server does not allow audio processing. Original audio is active.';
  if(i.guest&&!i.track)return 'Waiting for shared film audio.';
  if(!(window.AudioContext||window.webkitAudioContext))return 'This browser supports original audio only.';
  return '';
 }
 function describe(){
  const name=mode==='orbit'?'Orbit 8D':'Cinema 8D';
  const channels=layout===6?'5.1 input':layout===2?'Stereo input':layout===1?'Mono input':layout>2?layout+'-channel input':'';
  status.textContent=availability()||(failed?'Processing unavailable. Original audio is active.':pending?'8D starts with playback.':mode==='stereo'?'Original audio.':
   [name,graph?.shared?'Shared film mix':graph?.renderer.engine==='spectral'?'Auto level matching':'Compatibility mode',channels].filter(Boolean).join(' · '));
 }
 function applyVolume(n){
  volume=n;const el=getInfo().video;
  if(graph){graph.renderer.master.gain.setTargetAtTime(graph.guest&&mode==='stereo'?0:n,graph.ctx.currentTime,.012);el.volume=graph.guest?n:1}
  else el.volume=n;
 }
 function cancel(){
  const job=pending;pending=null;
  if(job)job.ctx.close().catch(()=>{});
 }
 function release(){
  cancel();const old=graph;graph=null;mode='stereo';layout=0;failed=false;
  for(const k of ['engine','layout','stereoEnergy','signal','shared'])delete status.dataset[k];
  ui();
  if(!old)return false;
  old.program?.stop();old.source.disconnect();old.renderer.dispose();old.ctx.close().catch(()=>{});
  old.video.muted=old.wasMuted;old.video.volume=volume;
  return !old.guest;
 }
 function same(i){const n=getInfo();return n.video===i.video&&n.screen===i.screen&&!!n.guest===!!i.guest&&(!i.guest||n.track===i.track)}
 function mix(){
  if(!graph)return;
  mode=failed?'stereo':settings.mode;
  // A file shared from a capable host already contains the complete scene.
  // Keep the guest's gain and metering, but never spatialize it twice.
  graph.shared=graph.guest&&!!getInfo().rendered;
  status.dataset.shared=String(graph.shared);
  graph.renderer.setMode(graph.shared?'stereo':mode,{...settings,passThrough:graph.shared});
  if(graph.guest)graph.video.muted=mode==='stereo'?graph.wasMuted:true;
  const level=graph.renderer.master.gain;level.cancelScheduledValues(graph.ctx.currentTime);level.value=graph.guest&&mode==='stereo'?0:volume;
  ui();describe();
 }
 async function build(){
  const i=getInfo();let job,renderer;
  try{
   const ctx=new (window.AudioContext||window.webkitAudioContext)({latencyHint:'interactive'});
   job=pending={ctx,...i};describe();
   // A blocked resume can stay pending until Ready or Play. Keep native audio
   // connected meanwhile and resume this same context inside that gesture.
   await ctx.resume();
   if(pending!==job||!same(i))return;
   renderer=await makeRenderer(ctx,{onLayout(data){
    if(graph?.ctx!==ctx)return;
    if(data.layout!==undefined){const changed=layout!==data.layout;layout=data.layout;status.dataset.layout=String(layout);if(changed)describe()}
    if(data.stereoEnergy!==undefined){status.dataset.stereoEnergy=String(data.stereoEnergy);status.dataset.signal=String(data.signal)}
   },onError(){
    if(graph?.ctx!==ctx)return;
    failed=true;mix();
   }});
   if(pending!==job||!same(i)||ctx.state!=='running')return;
   renderer.master.gain.value=volume;renderer.master.connect(ctx.destination);
   const source=i.guest?ctx.createMediaStreamSource(new MediaStream([i.track])):ctx.createMediaElementSource(i.video);
   graph={ctx,renderer,source,guest:!!i.guest,track:i.track,video:i.video,screen:i.screen,wasMuted:i.video.muted};
   source.connect(renderer.input);if(!i.guest)i.video.volume=1;
   pending=null;status.dataset.engine=renderer.engine;mix();
   if(!i.guest&&i.source.type==='file'&&renderer.program&&ctx.createMediaStreamDestination){
    try{
     const stream=ctx.createMediaStreamDestination();renderer.program.connect(stream);
     graph.program=stream.stream.getAudioTracks()[0];graph.destination=stream;
     ctx.onstatechange=()=>{if(graph?.ctx===ctx)onProgram()};
     onProgram();
    }catch{} // Older browsers can still send captureStream audio.
   }
  }catch(e){
   if(job&&job!==pending)return;
   failed=true;if(graph)mix();
  }finally{
   if(!job||graph?.ctx!==job.ctx){renderer?.dispose();if(pending===job)cancel();describe()}
  }
 }
 function refresh(){
  if(graph?.guest&&!same(graph))release();
  if(pending&&!same(pending))cancel();
  if(settings.mode==='stereo'&&pending)cancel();
  if(graph){mix();return}
  ui();describe();
  if(!pending&&!failed&&!availability()&&settings.mode!=='stereo')return build();
 }
 function sync(value,allowed){
  canEdit=!!allowed;
  const next=value||defaults,screen=getInfo().screen,key=screen+JSON.stringify(next)+canEdit;
  if(revision===key)return;
  revision=key;confirmed=next;
  if(queued?.screen===screen&&canEdit)return;
  settings=next;return refresh();
 }
 async function publish(next){
  if(!canEdit||!save)return;
  const screen=getInfo().screen;
  queued={next,screen};settings=next;refresh();
  if(sending)return;
  sending=true;
  try{
   while(queued){
    const item=queued;
    if(item.screen!==getInfo().screen||!canEdit){queued=null;break}
    try{await save(item.next);if(item.screen===getInfo().screen)confirmed=item.next}
    catch(e){if(queued===item&&item.screen===getInfo().screen){settings=confirmed;refresh();toast(e.message||'Could not save audio settings.')}}
    if(queued===item)queued=null;
   }
  }finally{sending=false}
 }
 $('spatial').onclick=()=>{if(!dialog.open){ui();describe();dialog.showModal()}};
 for(const b of buttons)b.onclick=()=>publish({...settings,mode:b.dataset.mode});
 for(const [k,id] of Object.entries(controls))$(id).onchange=()=>publish({...settings,[k]:+$(id).value});
 $('dialogueLock').onchange=()=>publish({...settings,dialogueLock:$('dialogueLock').checked});
 $('audioReset').onclick=()=>publish(defaults);
 return {detach:release,program:()=>graph?.ctx.state==='running'&&graph.program?.readyState==='live'?graph.program:null,dispose(){revision='';queued=null;settings=confirmed=defaults;return release()},refresh,sync,volume:applyVolume,
  resume(){
   const ctx=graph?.ctx||pending?.ctx;
   if(ctx)ctx.resume().catch(()=>{if(graph?.ctx===ctx)toast('Tap Play to resume audio.')});
   else{failed=false;return refresh()}
  }};
}
