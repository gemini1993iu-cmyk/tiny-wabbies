// A dedicated, muted decoder never seeks the shared playback element.
export const previewTime=(t,d)=>Math.min(Math.max(0,Math.round(t/2)*2),Math.max(0,d-.1));
const validImage=s=>typeof s==='string'&&s.length<35000&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(s);
export function createPreviews({getInfo,send,clock}){
 const $=id=>document.getElementById(id),seek=$('seek'),popup=$('seekPreview'),img=$('previewImage'),label=$('previewTime'),dock=$('dock');
 let idle,decoder,decoderSrc='',ready=null,epoch=0,busy=false,queued=null,timer,desired=null,remoteAt=0,requestAt=0,serial=0,pendingRemote;
 const cache=new Map();
 function releaseDecoder(){
  clearTimeout(idle);ready=null;decoderSrc='';
  if(decoder){decoder.pause();decoder.removeAttribute('src');decoder.load();decoder=null}
 }
 function clearDecoder(){
  epoch++;clearTimeout(timer);queued=null;ready=null;busy=false;cache.clear();decoderSrc='';desired=null;pendingRemote=null;remoteAt=0;requestAt=0;popup.hidden=true;
  releaseDecoder();
 }
 function remember(key,image){if(!validImage(image))return;cache.set(key,image);if(cache.size>80)cache.delete(cache.keys().next().value)}
 function display(key,image){if(desired?.key!==key||popup.hidden)return;img.hidden=!image;if(image)img.src=image;else img.removeAttribute('src')}
 function getDecoder(i){
  if(!i.url||!i.cors&&i.source?.type==='url')return null;
  clearTimeout(idle);
  if(decoder&&decoderSrc===i.url)return ready;
  releaseDecoder();
  const el=decoder=document.createElement('video');decoderSrc=i.url;el.muted=true;el.playsInline=true;el.preload='metadata';
  if(i.source.type==='url')el.crossOrigin='anonymous';
  ready=new Promise((resolve,reject)=>{
   const cleanup=()=>{clearTimeout(timeout);el.removeEventListener('loadedmetadata',ok);el.removeEventListener('error',fail)};
   const ok=()=>{cleanup();resolve(el)},fail=()=>{cleanup();reject(Error('Preview not available'))};
   const timeout=setTimeout(fail,7000);el.addEventListener('loadedmetadata',ok);el.addEventListener('error',fail);el.src=i.url;
  });
  return ready;
 }
 async function capture(job){
  if(busy){queued=job;return}
  const i=getInfo(),generation=epoch;
  const load=getDecoder(i);if(!load)return;
  busy=true;
  try{
   const el=await load;if(generation!==epoch||i.screen!==getInfo().screen)return;
   const t=Math.max(0,Math.min(job.t,el.duration-.06));
   if(Math.abs(el.currentTime-t)>.04||el.readyState<2){
    await new Promise((resolve,reject)=>{
     const cleanup=()=>{clearTimeout(timeout);el.removeEventListener('seeked',ok);el.removeEventListener('loadeddata',onData);el.removeEventListener('error',fail)};
     const ok=()=>{cleanup();resolve()},fail=()=>{cleanup();reject(Error('Preview seek failed'))};
     const onData=()=>{if(!el.seeking&&Math.abs(el.currentTime-t)<.1)ok()};
     const timeout=setTimeout(fail,5000);el.addEventListener('seeked',ok);el.addEventListener('loadeddata',onData);el.addEventListener('error',fail);el.currentTime=t;
    });
   }
   if(generation!==epoch||i.screen!==getInfo().screen||!el.videoWidth)return;
   const canvas=document.createElement('canvas');canvas.width=176;canvas.height=100;
   const ctx=canvas.getContext('2d');ctx.fillStyle='#000';ctx.fillRect(0,0,176,100);
   const scale=Math.min(176/el.videoWidth,100/el.videoHeight),w=el.videoWidth*scale,h=el.videoHeight*scale;
   ctx.drawImage(el,(176-w)/2,(100-h)/2,w,h);
   const image=canvas.toDataURL('image/jpeg',.55);if(!validImage(image))return;
   remember(job.key,image);display(job.key,image);
   if(job.remote)send({previewResponse:{screen:i.screen,token:job.remote,t:job.t,image}});
  }catch{if(generation===epoch)releaseDecoder()}
  finally{
   if(generation===epoch){
    busy=false;const next=queued;queued=null;
    if(next)capture(next);
    // Retain thumbnails but release the second full-resolution decoder.
    else if(decoder)idle=setTimeout(releaseDecoder,4000);
   }
  }
 }
 function loadAt(t){
  const i=getInfo();if(!i.source||!i.duration||!i.prepared)return;
  const snapped=previewTime(t,i.duration),key=String(snapped);
  desired={key,t:snapped};display(key,cache.get(key));
  clearTimeout(timer);
  if(cache.has(key)||i.source.type==='youtube')return;
  timer=setTimeout(()=>{
   if(desired?.key!==key||i.screen!==getInfo().screen)return;
   if(i.guest){
    if(Date.now()-requestAt<700){timer=setTimeout(()=>{if(desired?.key===key&&!popup.hidden)loadAt(t)},710-(Date.now()-requestAt));return}
    requestAt=Date.now();const token=String(++serial);pendingRemote={token,key,screen:i.screen,t:snapped};
    send({previewRequest:{screen:i.screen,token,t:snapped}});
   }else capture({key,t:snapped});
  },140);
 }
 function show(t,clientX){
  const i=getInfo();if(!i.duration||!i.source||seek.disabled)return;
  const rect=seek.getBoundingClientRect(),box=dock.getBoundingClientRect();if(!rect.width)return;
  const x=clientX??(rect.left+(t/i.duration)*rect.width);
  popup.style.left=Math.min(Math.max(x-box.left,Math.min(94,box.width/2)),Math.max(box.width-94,box.width/2))+'px';
  popup.hidden=false;label.textContent=clock(t);loadAt(t);
 }
 function hide(){desired=null;clearTimeout(timer);popup.hidden=true}
 seek.addEventListener('pointermove',e=>{if(e.pointerType!=='mouse'&&!(e.buttons&1))return;const rect=seek.getBoundingClientRect(),d=getInfo().duration;if(!rect.width||!d)return;show(Math.max(0,Math.min(d,(e.clientX-rect.left)/rect.width*d)),e.clientX)});
 seek.addEventListener('pointerleave',hide);seek.addEventListener('pointercancel',hide);seek.addEventListener('blur',hide);
 seek.addEventListener('input',()=>show(+seek.value));seek.addEventListener('change',hide);
 seek.addEventListener('pointerup',e=>{if(e.pointerType!=='mouse')hide()});
 function packet(p){
  const i=getInfo();
  if(p.previewRequest&&i.source?.type==='file'&&!i.guest&&i.prepared){
   const {screen,token,t}=p.previewRequest;
   if(screen!==i.screen||typeof token!=='string'||token.length>24||!Number.isFinite(t)||t<0||t>i.duration||Date.now()-remoteAt<600)return;
   remoteAt=Date.now();const s=previewTime(t,i.duration),key=String(s);
   if(cache.has(key))send({previewResponse:{screen,token,t:s,image:cache.get(key)}});
   else capture({key,t:s,remote:token});
  }
  if(p.previewResponse&&i.guest&&pendingRemote){
   const {screen,token,t,image}=p.previewResponse,r=pendingRemote;
   if(screen!==i.screen||screen!==r.screen||token!==r.token||Math.abs(t-r.t)>.25||!validImage(image))return;
   pendingRemote=null;remember(r.key,image);display(r.key,image);
  }
 }
 return {reset:clearDecoder,packet};
}
