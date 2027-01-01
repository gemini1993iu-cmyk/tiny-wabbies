// Real Chromium native AudioWorklet, HRTF, room, limiter and oscillator rendering.
// Synthetic signals only; this is numerical validation, not subjective listening.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs');
(async()=>{
 const server=http.createServer((req,res)=>{
  const file=new URL(req.url,'http://localhost').pathname.slice(1);
  if(!file){res.setHeader('Content-Type','text/html');return res.end('<!doctype html><title>Spatial DSP test</title>')}
  if(file==='theatre-demo.mp3'){res.setHeader('Content-Type','audio/mpeg');return fs.createReadStream(file).pipe(res)}
  if(/^theatre-(demo|audio-graph|kemar|binaural|spatial-worklet|spatial-dsp)\.js$/.test(file)){res.setHeader('Content-Type','text/javascript');return fs.createReadStream(file).pipe(res)}
  res.statusCode=404;res.end();
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 let browser;
 try{
  browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined,args:['--no-sandbox']});
  const page=await browser.newPage();await page.goto('http://127.0.0.1:'+server.address().port);
  const probe=await page.evaluate(async()=>{
   const {scheduleTest}=await import('/theatre-demo.js');
   const {createTheatreRenderer}=await import('/theatre-audio-graph.js');
   const {defaults}=await import('/theatre-binaural.js');
   const fs=48000,ctx=new OfflineAudioContext(2,23*fs,fs);
   const buf=await ctx.decodeAudioData(await (await fetch('/theatre-demo.mp3')).arrayBuffer());
   const g=await createTheatreRenderer(ctx);
   g.setMode(defaults.mode,defaults);g.master.gain.value=.65;g.master.connect(ctx.destination);
   scheduleTest(ctx,buf,g.input,.12);
   const audio=await ctx.startRendering(),l=audio.getChannelData(0),r=audio.getChannelData(1);
   function measure(t,end){
    let a=0,b=0,side=0;
    for(let i=Math.round((t+.15)*fs);i<(end+.15)*fs;i++){
     a+=l[i]**2;b+=r[i]**2;side+=(l[i]-r[i])**2;
    }
    return {rms:Math.sqrt((a+b)/(2*(end-t)*fs)),balance:10*Math.log10(a/b),side:side/(a+b)};
   }
   let peak=0;for(let i=0;i<l.length;i++)peak=Math.max(peak,Math.abs(l[i]),Math.abs(r[i]));
   return {peak,approach:measure(1,3),pass:measure(4,5),depart:measure(6,8),rain:measure(11,17),left:measure(18,19.4),right:measure(20,21.7)};
  });
  console.log('Headphone scene render',JSON.stringify(probe));
  assert.ok(probe.peak>0&&probe.peak<.99);
  for(const segment of ['approach','pass','depart','rain','left','right'])assert.ok(probe[segment].rms>.001,segment+' missing');
  assert.ok(probe.approach.balance>0&&probe.depart.balance<0,'flyover direction');
  assert.ok(probe.rain.side>.005,'rain lost width');
  assert.ok(probe.left.balance>3&&probe.right.balance< -3,'whisper direction');
  const results=await page.evaluate(async()=>{
   const {createTheatreRenderer}=await import('/theatre-audio-graph.js');
   const {defaults}=await import('/theatre-binaural.js');
   const rate=48000;
   async function render(mode,{fallback=false,kind='mixed',settings={},seconds=5}={}){
    const length=rate*seconds;
    const ctx=new OfflineAudioContext(2,length,rate),src=ctx.createBufferSource(),channels=kind==='lfe'?6:2;
    const buf=ctx.createBuffer(channels,length,rate);src.buffer=buf;
    for(let j=0;j<channels;j++){
     const a=buf.getChannelData(j);
     for(let i=0;i<a.length;i++){
      const t=i/rate,s=(f,amp)=>amp*Math.sin(2*Math.PI*f*t);
      if(kind==='lfe')a[i]=j===3?s(55,.2):0;
      else if(kind==='bright')a[i]=s(750,.11)+s(6500,.04)+s(12000,.021);
      else if(kind==='panned')a[i]=j===0?s(937,.2):0;
      else a[i]=s(55,.16)+s(700,.09)+(j===0?1:-1)*s(2250,.0002)+(j===0?s(1500,.04):s(2800,.04));
     }
    }
    let layout=0;const graph=await createTheatreRenderer(ctx,{forceFallback:fallback,onLayout:d=>{layout=d.layout}});
    src.connect(graph.input);graph.master.connect(ctx.destination);graph.setMode(mode,{intensity:1,room:.48,detail:.7,bass:.6,speed:1.7,...settings});
    src.start();const rendered=await ctx.startRendering();
    const [l,r]=[rendered.getChannelData(0),rendered.getChannelData(1)];
    let peak=0,finite=true;
    for(let i=0;i<l.length;i++){finite&&=Number.isFinite(l[i])&&Number.isFinite(r[i]);peak=Math.max(peak,Math.abs(l[i]),Math.abs(r[i]))}
    function amp(a,f,start=1,end=4){let s=0,c=0,n=(end-start)*rate;for(let i=Math.round(start*rate);i<Math.round(end*rate);i++){const a0=2*Math.PI*f*i/rate;s+=a[i]*Math.sin(a0);c+=a[i]*Math.cos(a0)}return 2*Math.hypot(s,c)/n}
    const band=f=>Math.hypot(amp(l,f),amp(r,f))/Math.SQRT2;
    const pan=(start,end)=>{const a=amp(l,937,start,end),b=amp(r,937,start,end);return (a-b)/(a+b+1e-12)};
    let energy=0;for(let i=rate;i<rate*4;i++)energy+=l[i]*l[i]+r[i]*r[i];
    const detailDb=[],levels=[],pans=[];
    for(let p=rate;p+9600<=length;p+=9600){
     let total=0,al=0,bl=0,ar=0,br=0;
     for(let j=0;j<9600;j++){
      const x=l[p+j],y=r[p+j],t=2*Math.PI*j/9600,window=1-Math.cos(t);
      const s=Math.sin(t*450)*window,c=Math.cos(t*450)*window;
      al+=x*s;bl+=x*c;ar+=y*s;br+=y*c;total+=x*x+y*y;
     }
     detailDb.push(20*Math.log10(Math.hypot(al,bl,ar,br)*Math.SQRT2/9600/.0002));
     levels.push(Math.sqrt(total/19200));
     if(kind==='panned')pans.push(pan(Math.round(p/rate*5)/5,Math.round((p+9600)/rate*5)/5));
    }
    return {minDetailDb:Math.min(...detailDb),maxDetailDb:Math.max(...detailDb),minLevel:Math.min(...levels),maxLevel:Math.max(...levels),
     panRange:pans.length?Math.max(...pans)-Math.min(...pans):0,engine:graph.engine,layout,peak,finite,rms:Math.sqrt(energy/(6*rate)),presence:band(6500),air:band(12000),bass:band(55),center:band(700),detail:band(2250),front:band(1500),pan:[pan(1,2),pan(3,4)]};
   }
   return {bright:await render(defaults.mode,{kind:'bright'}),auto:await render(defaults.mode,{settings:defaults,seconds:20}),original:await render('stereo'),cinema:await render('cinema'),orbit:await render('orbit',{kind:'panned',seconds:11}),fixed:await render('cinema',{kind:'panned'}),lfe:await render('cinema',{kind:'lfe'}),fallback:await render('cinema',{fallback:true})};
  });
  console.log(JSON.stringify(results,null,2));
  const {bright,auto,original,cinema,orbit,fixed,lfe,fallback}=results;
  for(const r of Object.values(results)){assert.ok(r.finite);assert.ok(r.peak>0&&r.peak<=1.001)}
  assert.equal(cinema.engine,'spectral');assert.equal(orbit.engine,'spectral');assert.equal(lfe.engine,'spectral');assert.equal(fallback.engine,'matrix');
  assert.ok(Math.abs(original.bass-.16)<.01);assert.ok(cinema.bass>original.bass*.40&&cinema.bass<original.bass*1.6);
  assert.ok(cinema.center>original.center*.85);assert.ok(cinema.detail>original.detail*.55,'quiet ambience lost');assert.ok(cinema.front>original.front*.81);
  assert.ok(bright.air>.021*.85&&bright.presence>.04*.85,'center treble lost');
  for(const m of [auto,cinema])assert.ok(Math.abs(20*Math.log10(m.rms/original.rms))<1.25,'level mismatch');
  assert.ok(Math.abs(20*Math.log10(orbit.rms/(.2/2)))<1.25,'directional sound level mismatch');
  assert.ok(lfe.bass>.045,'native LFE missing');assert.ok(fallback.bass>.05);assert.ok(Math.abs(fixed.pan[0]-fixed.pan[1])<.15);
  assert.ok(orbit.panRange>.08,'orbit did not move the reflections');
  assert.ok(auto.minDetailDb>-2&&auto.maxDetailDb<2.5,'quiet ambience changed too much');
  for(const level of [auto.minLevel,auto.maxLevel])assert.ok(Math.abs(20*Math.log10(level/original.rms))<.85);
  console.log('Cinema 8D dB vs original',JSON.stringify({overall:20*Math.log10(auto.rms/original.rms),quietMin:auto.minDetailDb,quietMax:auto.maxDetailDb,treble6500:20*Math.log10(bright.presence/.04),treble12000:20*Math.log10(bright.air/.021)}));
  console.log('PASS real AudioWorklet, native HRTF motion, bass, center, tiny ambience, native LFE, matrix fallback and bounded output');
 }finally{await browser?.close();await new Promise(r=>server.close(r))}
})().catch(e=>{console.error(e);process.exitCode=1});
