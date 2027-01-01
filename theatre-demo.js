// A separate headphone audition. Nothing in this graph is published to WebRTC.
import {createTheatreRenderer} from './theatre-audio-graph.js?v=340';
import {defaults} from './theatre-binaural.js?v=340';

export const scenes=[
 {name:'Plane',start:0,end:10,hint:'From your left, overhead and away to your right'},
 {name:'Rain',start:10,end:18,hint:'Listen for individual drops above and around you'},
 {name:'Whisper',start:18,end:22,hint:'Close to your left ear, then your right'}
];
const track=new URL('./theatre-demo.mp3?v=341',import.meta.url);
let reel;
async function load(ctx){
 if(!reel)reel=fetch(track).then(r=>{
  if(!r.ok)throw Error('Could not load the headphone test.');
  return r.arrayBuffer();
 }).catch(e=>{reel=null;throw e});
 return ctx.decodeAudioData((await reel).slice(0));
}
// Source positions use Web Audio coordinates, with -Z toward the screen.
// Feed the positioned objects through the same default Cinema 8D path as a film.
export function scheduleTest(ctx,buffer,input,start,index=-1){
 const first=index<0?0:scenes[index].start;
 const duration=index<0?22:scenes[index].end-first;
 function object(offset,length,level,positions,when=offset){
  const src=ctx.createBufferSource(),gain=ctx.createGain(),p=ctx.createPanner();
  src.buffer=buffer;p.panningModel='HRTF';p.rolloffFactor=0;
  const t=start+when-first;
  for(const [s,x,y,z] of positions){
   for(const [param,v] of [[p.positionX,x],[p.positionY,y],[p.positionZ,z]]){
    if(s===0)param.setValueAtTime(v,t);
    else param.linearRampToValueAtTime(v,t+s);
   }
  }
  gain.gain.setValueAtTime(0,t);
  gain.gain.linearRampToValueAtTime(level,t+.045);
  gain.gain.setValueAtTime(level,t+length-.09);
  gain.gain.linearRampToValueAtTime(0,t+length);
  src.connect(gain).connect(p).connect(input);
  src.start(t,offset,length);
 }
 if(index<0||index===0)object(0,10,1,[
  [0,-7,.7,-5],[2.4,-4,1.8,-2.4],[4.05,-.95,2.6,-.7],[4.65,.05,3,0],
  [5.3,1.2,2.6,1],[7,4,1.8,3.5],[10,8,.9,6]
 ]);
 if(index<0||index===1){
  // Offset the rain layers so the same drop never arrives simultaneously.
  object(10,8,.67,[[0,-.35,3,-.8],[8,.35,3,-.8]]);
  object(10.32,7.65,.48,[[0,-2,2.5,.9]],10);
  object(10,7.3,.49,[[0,2,2.1,.4]],10.7);
 }
 if(index<0||index===2){
  object(18,1.8,.9,[[0,-.35,.04,.12],[1.8,-.3,.03,-.08]]);
  object(20,2,.9,[[0,.32,.03,-.08],[2,.35,.04,.12]]);
 }
 return {first,duration};
}

export function createAudioTest(isPlaying){
 const el=id=>document.getElementById(id),dialog=el('demoPanel'),title=el('demoScene'),hint=el('demoHint');
 const play=el('demoPlay'),volume=el('demoVolume'),progress=el('demoProgress');
 const buttons=[...dialog.querySelectorAll('[data-scene]')];
 let active=null;
 function stop(){
  const job=active;active=null;
  if(!job)return;
  cancelAnimationFrame(job.frame);
  
  if(job.graph){
   const p=job.graph.master.gain,t=job.ctx.currentTime;
   p.cancelScheduledValues(t);p.setTargetAtTime(0,t,.008);
  }
  setTimeout(()=>{job.graph?.dispose();job.ctx.close().catch(()=>{})},50);
  dialog.dataset.state='idle';play.textContent='Play full test';
  title.textContent='Cinema 8D';hint.textContent='Plane overhead, rainfall and a close whisper';
  for(const b of buttons)b.removeAttribute('aria-current');
 }
 async function begin(index=-1){
  stop();
  if(isPlaying()){hint.textContent='Pause the film before starting the test.';return}
  if(!(window.AudioContext||window.webkitAudioContext)){hint.textContent='This browser cannot play the 8D test.';return}
  let job;
  try{
   const ctx=new (window.AudioContext||window.webkitAudioContext)();
   job=active={ctx};
   dialog.dataset.state='loading';play.textContent='Stop test';title.textContent='Loading sounds…';
   hint.textContent='Use headphones at a comfortable volume.';progress.value=0;
   const [,buffer]=await Promise.all([ctx.resume(),load(ctx)]);
   if(job!==active)return;
   const graph=await createTheatreRenderer(ctx,{onError:()=>{if(active===job){stop();hint.textContent='Audio processing stopped. Try again.'}}});
   if(job!==active){graph.dispose();return}
   job.graph=graph;graph.setMode(defaults.mode,defaults);
   graph.master.gain.value=+volume.value;graph.master.connect(ctx.destination);
   const start=ctx.currentTime+.12;
   const {first,duration}=scheduleTest(ctx,buffer,graph.input,start,index);
   dialog.dataset.state='playing';dialog.dataset.engine=graph.engine;
   progress.max=duration;
   let last=-1;
   function update(){
    if(job!==active)return;
    const t=Math.max(0,ctx.currentTime-start);
    if(t>=duration+.15){stop();progress.value=duration;title.textContent='Test complete';return}
    progress.value=Math.min(t,duration);
    const n=scenes.findIndex(s=>s.end>first+Math.min(t,duration-.001));
    if(n!==last){
     last=n;title.textContent=scenes[n].name;hint.textContent=scenes[n].hint;
     buttons.forEach((b,i)=>i===n?b.setAttribute('aria-current','step'):b.removeAttribute('aria-current'));
    }
    job.frame=requestAnimationFrame(update);
   }
   update();
  }catch(e){
   if(active===job||!job){stop();title.textContent='Test unavailable';hint.textContent='Check your connection and try again.'}
  }
 }
 function open(){if(!dialog.open)dialog.showModal();begin()}
 el('lobbyTest').onclick=el('panelTest').onclick=open;
 play.onclick=()=>active?stop():begin();
 buttons.forEach((b,i)=>b.onclick=()=>begin(i));
 volume.oninput=()=>{if(active?.graph)active.graph.master.gain.setTargetAtTime(+volume.value,active.ctx.currentTime,.012)};
 dialog.addEventListener('close',stop);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()});
 return {stop};
}
