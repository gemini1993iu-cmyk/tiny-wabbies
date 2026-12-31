// Local headphone rendering. The shared film and voice tracks remain independent.
import {createTheatreRenderer,spatialMix,speakerPosition} from './theatre-audio-graph.js?v=338';
export {spatialMix,speakerPosition};
export function createSpatialAudio({getInfo,toast,makeRenderer=createTheatreRenderer}){
 const $=id=>document.getElementById(id),dialog=$('audioPanel'),status=$('audioStatus');
 let mode='stereo',graph=null,building=false,generation=0,volume=1,layout=0;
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
  if(i.source.type==='youtube')return 'YouTube embeds keep audio inside their own player. Original playback remains available.';
  if(!i.prepared)return 'Wait for this video to finish loading.';
  if(i.source.type==='url'&&!i.cors)return 'This video server does not permit audio processing (CORS). Original audio remains available.';
  if(i.guest&&!i.track)return 'Waiting for shared film audio. Start playback, then try again.';
  if(!(window.AudioContext||window.webkitAudioContext))return 'Spatial audio is not supported by this browser.';
  return '';
 }
 function describe(){
  if(mode==='stereo'){message('Original audio.');return}
  const name=mode==='orbit'?'Orbit 8D':'Cinema 3D',kind=graph?.renderer.engine==='spectral'?'Adaptive binaural field':'Compatibility matrix';
  const channels=layout===6?'5.1 input':layout===2?'Stereo input':layout===1?'Mono input':layout>2?layout+'-channel input':'Detecting audio layout';
  message(name+' · '+kind+' · '+channels+'. Headphones recommended.');
 }
 function settings(){return {intensity:+$('spatialIntensity').value,speed:+$('orbitSpeed').value,detail:+($('ambientDetail')?.value??.7),bass:+($('bassImpact')?.value??.6),room:+($('roomDepth')?.value??.48),dialogueLock:$('dialogueLock')?.checked??true}}
 function mix(){graph?.renderer.setMode(mode,settings())}
 function applyVolume(n){
  volume=n;const el=info().video;
  if(graph){graph.renderer.master.gain.setTargetAtTime(n,graph.ctx.currentTime,.025);el.volume=graph.guest?n:1}
  else el.volume=n;
 }
 function clearDiagnostics(){for(const k of ['engine','layout','stereoEnergy','signal'])delete status.dataset[k];layout=0}
 function release(){
  generation++;const old=graph;graph=null;mode='stereo';clearDiagnostics();ui();
  if(!old)return false;
  old.source.disconnect();old.renderer.dispose();old.ctx.close().catch(()=>{});
  old.video.muted=old.wasMuted;old.video.volume=volume;
  return !old.guest; // MediaElementSource permanently owns its media element; caller replaces it.
 }
 function same(i){const n=info();return n.video===i.video&&n.screen===i.screen&&n.guest===i.guest&&(!i.guest||n.track===i.track)}
 async function activate(next){
  if(building)return;
  if(next==='stereo'){
   if(graph?.guest)release();else{mode='stereo';mix();ui()}
   describe();return;
  }
  const unavailable=availability();if(unavailable){message(unavailable);return}
  const i=info();
  if(graph&&!same(graph))release();
  if(graph){
   try{await graph.ctx.resume();mode=next;mix();ui();describe()}
   catch{message('Tap the audio mode again to enable sound.')}
   return;
  }
  building=true;const token=++generation;let ctx,renderer,source;
  try{
   ctx=new (window.AudioContext||window.webkitAudioContext)();
   await ctx.resume();
   if(token!==generation||!same(i)){await ctx.close();return}
   if(ctx.state!=='running')throw Error('Your browser has blocked audio. Tap again to enable it.');
   renderer=await makeRenderer(ctx,{onLayout(data){
    if(token!==generation)return;
    if(data.layout!==undefined){const changed=layout!==data.layout;layout=data.layout;status.dataset.layout=String(layout);if(changed&&mode!=='stereo')describe()}
    if(data.stereoEnergy!==undefined){status.dataset.stereoEnergy=String(data.stereoEnergy);status.dataset.signal=String(data.signal)}
   },onError(msg){
    if(token!==generation)return;
    if(graph?.guest)release();else{mode='stereo';ui()}message(msg);
   }});
   if(token!==generation||!same(i)){renderer.dispose();await ctx.close();return}
   renderer.master.gain.value=volume;renderer.master.connect(ctx.destination);
   // Capture stream stays independent; the host's decoded element may expose discrete 5.1.
   source=i.guest?ctx.createMediaStreamSource(new MediaStream([i.track])):ctx.createMediaElementSource(i.video);
   graph={ctx,renderer,source,guest:!!i.guest,track:i.track,video:i.video,screen:i.screen,wasMuted:i.video.muted};
   source.connect(renderer.input);
   if(i.guest)i.video.muted=true;else i.video.volume=1;
   status.dataset.engine=renderer.engine;mode=next;mix();ui();describe();
  }catch(e){
   if(graph&&graph.ctx===ctx&&!graph.guest){mode='stereo';mix();ui();message('Spatial effect unavailable; original bypass is active.')}
   else{if(graph?.ctx===ctx)release();else{renderer?.dispose();await ctx?.close().catch(()=>{})}message(e.message||'Unable to initialize spatial audio.')}
  }finally{building=false}
 }
 $('spatial').onclick=()=>{if(!dialog.open){const unavailable=availability();if(unavailable)message(unavailable);else if(mode!=='stereo')describe();else message('Choose an audio mode. Headphones recommended.');dialog.showModal()}};
 for(const b of dialog.querySelectorAll('[data-mode]'))b.onclick=()=>activate(b.dataset.mode);
 for(const id of ['spatialIntensity','orbitSpeed','ambientDetail','bassImpact','roomDepth','dialogueLock'])if($(id))$(id).oninput=mix;
 function refresh(){if(graph?.guest&&!same(graph)){release();message('Film audio changed. Select an immersive mode again.')}}
 return {dispose:release,refresh,volume:applyVolume,resume(){graph?.ctx.resume().catch(()=>toast('Open Audio and tap a mode to enable sound.'))}};
}
