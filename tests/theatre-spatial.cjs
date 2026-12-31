// Real Chromium native AudioWorklet, HRTF, room, limiter and oscillator rendering.
// Synthetic signals only; this is numerical validation, not subjective listening.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs');
(async()=>{
 const server=http.createServer((req,res)=>{
  const file=new URL(req.url,'http://localhost').pathname.slice(1);
  if(!file){res.setHeader('Content-Type','text/html');return res.end('<!doctype html><title>Spatial DSP test</title>')}
  if(/^theatre-(audio-graph|binaural|spatial-worklet|spatial-dsp)\.js$/.test(file)){res.setHeader('Content-Type','text/javascript');return fs.createReadStream(file).pipe(res)}
  res.statusCode=404;res.end();
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 let browser;
 try{
  browser=await chromium.launch({executablePath:process.env.CHROMIUM||undefined,args:['--no-sandbox']});
  const page=await browser.newPage();await page.goto('http://127.0.0.1:'+server.address().port);
  const results=await page.evaluate(async()=>{
   const {createTheatreRenderer}=await import('/theatre-audio-graph.js');
   const rate=48000,length=rate*5;
   async function render(mode,{fallback=false,kind='mixed',settings={}}={}){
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
    function amp(a,f,start=1,end=4){let s=0,c=0,n=(end-start)*rate;for(let i=start*rate;i<end*rate;i++){const a0=2*Math.PI*f*i/rate;s+=a[i]*Math.sin(a0);c+=a[i]*Math.cos(a0)}return 2*Math.hypot(s,c)/n}
    const band=f=>Math.hypot(amp(l,f),amp(r,f))/Math.SQRT2;
    const pan=(start,end)=>{const a=amp(l,937,start,end),b=amp(r,937,start,end);return (a-b)/(a+b+1e-12)};
    let energy=0;for(let i=rate;i<rate*4;i++)energy+=l[i]*l[i]+r[i]*r[i];
    return {engine:graph.engine,layout,peak,finite,rms:Math.sqrt(energy/(6*rate)),presence:band(6500),air:band(12000),bass:band(55),center:band(700),detail:band(2250),front:band(1500),pan:[pan(1,2),pan(3,4)]};
   }
   return {bright:await render('orbit',{kind:'bright'}),auto:await render('orbit',{settings:{speed:.8,detail:.8}}),original:await render('stereo'),cinema:await render('cinema'),orbit:await render('orbit',{kind:'panned'}),fixed:await render('cinema',{kind:'panned'}),lfe:await render('cinema',{kind:'lfe'}),fallback:await render('cinema',{fallback:true})};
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
  assert.ok(Math.abs(orbit.pan[0]-orbit.pan[1])>.08,'orbit did not move the binaural field');
  console.log('PASS real AudioWorklet, native HRTF motion, bass, center, tiny ambience, native LFE, matrix fallback and bounded output');
 }finally{await browser?.close();await new Promise(r=>server.close(r))}
})().catch(e=>{console.error(e);process.exitCode=1});
