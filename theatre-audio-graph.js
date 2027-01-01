import {defaults} from './theatre-binaural.js?v=340';
// Build 340: spectral primary/ambient upmix, native HRTF and short binaural room.
// The program bus contains the film only. Personal volume is applied downstream.
const clamp=(n,min=0,max=1)=>Math.max(min,Math.min(max,Number.isFinite(+n)?+n:min));
export function spatialMix(mode,intensity){
 const wet=mode==='stereo'?0:clamp(intensity);return {dry:1-wet,wet};
}
export function speakerPosition(mode,side,seconds,speed=1){
 const a=side*Math.PI/5+(mode==='orbit'?seconds*2*Math.PI/15*speed:0);
 return {x:1.8*Math.sin(a),y:.1,z:-1.8*Math.cos(a)};
}
function gain(c,n=1){const g=c.createGain();g.gain.value=n;return g}
function smooth(p,v,c){p.setTargetAtTime(v,c.currentTime,.035)}
function filter(c,type,f,q=.707){const b=c.createBiquadFilter();b.type=type;b.frequency.value=f;b.Q.value=q;return b}
function chain(...nodes){for(let i=0;i<nodes.length-1;i++)nodes[i].connect(nodes[i+1]);return nodes[nodes.length-1]}
function mono(c){const g=gain(c);g.channelCount=1;g.channelCountMode='explicit';g.channelInterpretation='speakers';return g}
function stereo(c){const g=gain(c);g.channelCount=2;g.channelCountMode='explicit';g.channelInterpretation='speakers';return g}
function roomImpulse(c){
 // Deterministic short, spectrally dark room response with asymmetric early reflections.
 const n=Math.ceil(c.sampleRate*.34),buf=c.createBuffer(2,n,c.sampleRate);
 for(let ch=0;ch<2;ch++){
  const a=buf.getChannelData(ch);let seed=101+ch*914,low=0;
  for(let i=Math.round(c.sampleRate*.026);i<n;i++){
   seed=(Math.imul(seed,1664525)+1013904223)>>>0;low=.65*low+.35*(seed/2147483648-1);
   a[i]=low*Math.exp(-7*i/n)*.021;
  }
  for(const [ms,amp] of (ch?[[12,.16],[23,-.12],[37,.10],[51,-.065],[72,.04]]:[[8,.17],[18,-.11],[32,.10],[47,.07],[65,-.05]])){
   a[Math.round(c.sampleRate*ms/1000)]+=amp;
  }
  let energy=0;for(const v of a)energy+=v*v;
  for(let i=0;i<n;i++)a[i]*=.38/Math.sqrt(energy||1);
 }
 return buf;
}
function makeMatrix(c,input){
 const split=c.createChannelSplitter(2),st=stereo(c);chain(input,st,split);
 const buses=Array.from({length:7},()=>mono(c));const aligned=st;
 const lo=[],hi=[];
 for(let ch=0;ch<2;ch++){
  const l=filter(c,'lowpass',120),l2=filter(c,'lowpass',120),h=filter(c,'highpass',120),h2=filter(c,'highpass',120);
  split.connect(l,ch);l.connect(l2);split.connect(h,ch);h.connect(h2);lo.push(l2);hi.push(h2);lo[ch].connect(buses[5+ch]);
 }
 function send(src,dst,v){chain(src,gain(c,v),dst)}
 // Center is correlated sum; fronts retain side-specific residual; ambience is side difference.
 send(hi[0],buses[0],.35);send(hi[1],buses[0],.35);
 send(hi[0],buses[1],.73);send(hi[1],buses[2],.73);
 send(hi[1],buses[1],-.12);send(hi[0],buses[2],-.12);
 send(hi[0],buses[3],.24);send(hi[1],buses[3],-.24);
 send(hi[1],buses[4],.24);send(hi[0],buses[4],-.24);
 return {buses,aligned};
}
export async function createTheatreRenderer(c,{onLayout=()=>{},onError=()=>{},forceFallback=false}={}){
 const input=gain(c),program=stereo(c),master=gain(c),native=stereo(c),nativeLevel=gain(c,1),processed=gain(c,0);
 input.channelCountMode='max';input.channelInterpretation='discrete';
 chain(input,native,nativeLevel,program,master);processed.connect(program);
 let field,match,engine='matrix',buses,aligned;
 if(!forceFallback&&c.audioWorklet&&typeof AudioWorkletNode==='function'){
  try{
   await c.audioWorklet.addModule(new URL('./theatre-spatial-worklet.js?v=340',import.meta.url));
   field=new AudioWorkletNode(c,'wabby-spatial-field',{numberOfInputs:1,numberOfOutputs:9,outputChannelCount:[1,1,1,1,1,1,1,2,2],channelCountMode:'max',channelInterpretation:'discrete'});
   field.port.onmessage=({data})=>onLayout(data);
   match=new AudioWorkletNode(c,'wabby-match-level',{numberOfInputs:2,numberOfOutputs:1,outputChannelCount:[2],channelCount:2,channelCountMode:'explicit'});
   match.onprocessorerror=field.onprocessorerror=()=>{setMode('stereo');onError('Spectral processor stopped; original audio restored.');};
   input.connect(field);buses=Array.from({length:7},(_,i)=>{const b=mono(c);field.connect(b,i);return b});
   aligned=stereo(c);field.connect(aligned,7);engine='spectral';
  }catch(e){if(field){field.port.close();field.disconnect()}field=match=null;buses=null}
 }
 if(!buses)({buses,aligned}=makeMatrix(c,input));
 const wet=gain(c,1),dry=gain(c,0),sum=gain(c),orbit=c.createOscillator(),quadrature=c.createOscillator(),motions=[];
 const now=c.currentTime;orbit.frequency.value=quadrature.frequency.value=1/15;
 quadrature.setPeriodicWave(c.createPeriodicWave(new Float32Array([0,1]),new Float32Array([0,0]),{disableNormalization:true}));
 orbit.start(now+.02);quadrature.start(now+.02);
 if(field){
  field.connect(sum,8);wet.connect(sum);sum.connect(match,0,0);aligned.connect(match,0,1);match.connect(processed);
 }else{
  // Native compatibility path always keeps an unfiltered first arrival.
  const safety=c.createDynamicsCompressor();safety.threshold.value=-1;safety.knee.value=2;safety.ratio.value=12;
  chain(aligned,dry,sum);chain(wet,sum,safety,processed);
 }
 function speaker(src,angle,elevation,level=1,center=false){
  const p=c.createPanner(),a=angle*Math.PI/180,r=1.8;
  if(!p.positionX)throw Error('Native 3D audio is unavailable.');
  p.panningModel='HRTF';p.distanceModel='inverse';p.rolloffFactor=0;
  p.positionX.value=r*Math.sin(a);p.positionZ.value=-r*Math.cos(a);p.positionY.value=elevation;
  const mods=[gain(c,0),gain(c,0),gain(c,0),gain(c,0)];
  orbit.connect(mods[0]);quadrature.connect(mods[1]);orbit.connect(mods[2]);quadrature.connect(mods[3]);
  mods[0].connect(p.positionX);mods[1].connect(p.positionX);mods[2].connect(p.positionZ);mods[3].connect(p.positionZ);
  motions.push({p,mods,a,r,center});
  const out=gain(c,level);chain(src,p,out,wet);return out;
 }
 // Only delayed reflections use generic HRTFs, keeping direct dialogue and
 // high-frequency transients free of parallel, phase-shifted copies.
 const ambient=[],front=[],dialogue=gain(c,0),earlyCenter=c.createDelay(.04);
 earlyCenter.delayTime.value=.009;
 chain(buses[0],earlyCenter,dialogue);speaker(dialogue,0,.18,1,true);
 for(let i=0;i<2;i++){
  const src=buses[3+i],ap=filter(c,'allpass',i?1750:1150),delay=c.createDelay(.04);
  delay.delayTime.value=i?.010:.007;
  const level=gain(c);chain(src,ap,delay,level);ambient.push(level);speaker(level,i?132:-132,.32);
  const early=c.createDelay(.04);early.delayTime.value=i?.006:.004;
  const f=gain(c);chain(buses[1+i],early,f);front.push(f);speaker(f,i?52:-52,.1);
 }
 const roomIn=mono(c),roomOut=gain(c,0),conv=c.createConvolver();conv.normalize=false;conv.buffer=roomImpulse(c);
 for(const [i,level] of [[0,.10],[1,.19],[2,.19],[3,.34],[4,.34]])chain(buses[i],gain(c,level),roomIn);
 chain(roomIn,filter(c,'highpass',170),filter(c,'lowpass',5200),conv,roomOut,wet);
 const heights=[];
 for(let i=0;i<2;i++){
  const feed=mono(c),d=c.createDelay(.06);d.delayTime.value=i?.019:.013;
  chain(buses[3+i],gain(c,.72),feed);chain(buses[1+i],gain(c,.18),feed);
  const h=gain(c,0);chain(feed,filter(c,'highpass',340),d,h);heights.push(h);speaker(h,i?105:-105,1.25,.52);
 }
 let settings={...defaults},mode='stereo',started=false;
 function setMode(next,options={}){
  settings={...settings,...options};mode=next;const active=mode!=='stereo',m=spatialMix(mode,settings.intensity);
  // Start on one path. Only crossfade on a deliberate mode change.
  if(started){smooth(nativeLevel.gain,active?0:1,c);smooth(processed.gain,active?1:0,c)}
  else{nativeLevel.gain.value=active?0:1;processed.gain.value=active?1:0;started=true}
  if(field)field.port.postMessage({...settings,mode});
  smooth(wet.gain,m.wet,c);smooth(dry.gain,1,c);
  const f=clamp(settings.speed,.4,1.7)/15;smooth(orbit.frequency,f,c);smooth(quadrature.frequency,f,c);
  for(const {p,mods,a,r,center} of motions){
   const moving=mode==='orbit'&&(!center||!settings.dialogueLock)?1:0;
   smooth(p.positionX,r*Math.sin(a)*(1-moving),c);smooth(p.positionZ,-r*Math.cos(a)*(1-moving),c);
   const vals=[r*Math.cos(a),r*Math.sin(a),r*Math.sin(a),-r*Math.cos(a)];
   mods.forEach((g,i)=>smooth(g.gain,vals[i]*moving,c));
  }
  const detail=.8+.5*clamp(settings.detail),room=clamp(settings.room);
  const orbiting=mode==='orbit';
  smooth(dialogue.gain,orbiting&&!settings.dialogueLock?.32:.055*room,c);
  ambient.forEach(g=>smooth(g.gain,detail*((orbiting?.19:.11)+.17*room),c));
  front.forEach(g=>smooth(g.gain,(orbiting?.32:field?.065:.15)+room*.10,c));
  smooth(roomOut.gain,room*.62,c);heights.forEach(g=>smooth(g.gain,room*.72,c));
 }
 return {input,program,master,engine,setMode,dispose(){try{orbit.stop();quadrature.stop();field?.port.close();match?.port.close();input.disconnect();master.disconnect()}catch{}}};
}
