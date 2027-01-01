// Run with node tests/theatre.cjs from repository root, with Playwright, Chromium and FFmpeg.
// All Supabase traffic is simulated. Media capture, transport and decoding use real Chromium.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
const {execFileSync}=require('node:child_process');
const tmp=fs.mkdtempSync(require('node:path').join(require('node:os').tmpdir(),'theatre-'));
execFileSync('ffmpeg',['-loglevel','error','-f','lavfi','-i','testsrc2=size=480x270:rate=24','-f','lavfi','-i','aevalsrc=0.12*sin(2*PI*55*t)+0.09*sin(2*PI*700*t)+0.035*sin(2*PI*2100*t)|0.12*sin(2*PI*55*t)+0.09*sin(2*PI*700*t)+0.035*sin(2*PI*2900*t):s=48000','-t','96','-c:v','libvpx','-deadline','realtime','-cpu-used','8','-c:a','libopus','-f','webm',tmp+'/film.webm']);
const film=fs.readFileSync(tmp+'/film.webm');
fs.rmSync(tmp,{recursive:true});
const members=[{id:'a',display_name:'Brown Wabby'},{id:'b',display_name:'White Wabby'}];
const pages=[],errors=[],posts=[],invitations=[];
const server=require('node:http').createServer((req,res)=>{const path=new URL(req.url,'http://localhost').pathname.slice(1);if(!/^theatre[-.\w]+$/.test(path)||!fs.existsSync(path)){res.statusCode=404;return res.end()}res.setHeader('Content-Type',path.endsWith('.html')?'text/html':path.endsWith('.css')?'text/css':path.endsWith('.mp3')?'audio/mpeg':'text/javascript');fs.createReadStream(path).pipe(res)});
const r={audio_controller:'a',audio_settings:null,seats:{},screening:'lobby',rev:0,ready:[],stalled:[],ratings:{},seconds:0,anchor:new Date().toISOString()};
function emit(table,row){for(const p of pages)if(!p.isClosed())p.evaluate(([table,row])=>window.changes?.[table]?.({new:row}),[table,row]).catch(()=>{})}
function rpc(id,{op,device,arg}){
 if(op==='read'||op==='pulse')return {data:{room:r,clock:new Date().toISOString()}};
 if(r.playing&&!r.stalled.length)r.seconds+=(Date.now()-Date.parse(r.anchor))/1000;
 r.anchor=new Date().toISOString();r.rev++;
 if(op==='join'){r.seats[id]=device;r.ready=r.playing&&r.ready.length===1?[]:r.ready.filter(u=>u!==id);r.playing=false}
 if(op==='play_solo'){assert.equal(Object.keys(r.seats).length,1);assert.equal(r.ready.length,0);r.ready=[id];r.playing=true}
 if(op==='play')assert.equal(r.ready.length,2);
 if(op==='audio'){assert.equal(id,r.audio_controller);r.audio_settings=arg}
 if(op==='clear')Object.assign(r,{screening:crypto.randomUUID(),source:null,owner_id:null,ready:[],seconds:0,playing:false});
 if(op==='load')Object.assign(r,{audio_settings:null,screening:crypto.randomUUID(),source:arg,owner_id:id,ready:[],seconds:0,playing:false});
 if(op==='ready')r.ready=arg?[...r.ready,id]:r.ready.filter(u=>u!==id);
 if(op==='buffer'){r.stalled=r.stalled.filter(u=>u!==id);if(r.playing&&arg)r.stalled.push(id)}
 if(op==='play'||op==='pause'){r.playing=op==='play';if(!r.playing){r.stalled=[];if(r.ready.length===1)r.ready=[]}}
 if(op==='seek')r.seconds=arg;
 if(op==='rate')r.ratings[id]=arg;
 if(op==='schedule')r.starts=arg.starts;
 emit('theatre_room',r);
 return {data:{room:r,clock:r.anchor}};
}
(async()=>{
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM||(fs.existsSync('/usr/bin/google-chrome')?'/usr/bin/google-chrome':undefined),args:['--no-sandbox','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
try{
 async function make(id,width){
  const p=await browser.newPage({viewport:{width,height:810}});
  pages.push(p);p.setDefaultTimeout(10000);
  p.on('pageerror',e=>{console.log('error',e.message);errors.push(e.message)});
  p.on('dialog',d=>d.accept());
  await p.route('**/*',route=>{
   const u=new URL(route.request().url()),path=u.pathname.slice(1);
   if(u.origin===origin)return route.continue();
   if(u.hostname==='v3-cinemeta.strem.io'){
    const m={id:'tt1234567',type:'movie',name:'Wabbie Test',releaseInfo:'2026',description:'Synthetic screening'};
    const result=path.startsWith('meta/')?{meta:m}:path.startsWith('catalog/movie/')?{metas:[m]}:{metas:[]};
    return route.fulfill({json:result,headers:{'access-control-allow-origin':'*'}});
   }
   if(u.hostname==='opensubtitles-v3.strem.io')return route.fulfill({json:{subtitles:[{id:'synthetic',lang:'eng',url:'https://subs.test/wabbie.srt',subtitleFileName:'Synthetic.srt'}]},headers:{'access-control-allow-origin':'*'}});
   if(u.hostname==='subs.test')return route.fulfill({body:'1\n00:00:00,000 --> 00:00:25,000\nSynthetic subtitle',headers:{'access-control-allow-origin':'*','content-type':'text/plain'}});
   if(path.includes('wabbie-turn'))return route.fulfill({json:{iceServers:[{urls:'stun:127.0.0.1:3333'}]},headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*'}});
   return route.abort();
  });
  await p.exposeFunction('rpc',a=>rpc(id,a));
  await p.exposeFunction('broadcast',msg=>{for(const other of pages)if(other!==p&&!other.isClosed())other.evaluate(m=>window.signal?.(m),msg).catch(()=>{})});
  await p.exposeFunction('store',(table,data)=>{
   if(!data)return {data:posts.slice().reverse()};
   if(table==='messages'){invitations.push(data);return {data}}
   const row={...data,id:crypto.randomUUID(),sender:id};posts.push(row);emit(table,row);return {data:row};
  });
  await p.addInitScript(({id,members})=>{
   window.changes={};
   window.supabase={createClient:()=>({
    auth:{getSession:async()=>({data:{session:{user:{id}}}}),onAuthStateChange(){}},
    rpc:(fn,args)=>window.rpc(args),removeAllChannels(){},
    from(table){return {select(){return table==='members'?{data:members}:this},eq(){return this},order(){return this},limit(){return store(table)},insert(data){return table==='messages'?store(table,data):{select:()=>({single:()=>store(table,data)})}}}},
    channel(){return {on(k,o,cb){if(o.table)window.changes[o.table]=cb;else window.signal=cb;return this},subscribe(cb){setTimeout(()=>cb('SUBSCRIBED'),20);return this},send:m=>broadcast(m)}}
   })};
  },{id,members});
  await p.goto(origin+'/theatre.html');
  // Entry is enabled on join, but its welcome-stage parent is intentionally hidden during an active screening.
  await p.waitForFunction(()=>!document.querySelector('#entry').hidden);
  assert.equal(await p.evaluate(()=>document.body.scrollWidth),width);
  if(process.env.SHOTS)await p.screenshot({path:'/tmp/lobby'+width+'.jpg'});
  return p;
 }
 const a=await make('a',1320);
 const lobbyRev=r.rev;
 await a.click('#lobbyTest');await a.waitForSelector('#demoPanel[data-state="playing"]');
 await a.waitForFunction(()=>document.querySelector('#demoProgress').value>.15);
 for(const cue of ['rain','whisper','plane']){
  await a.click('[data-scene="'+cue+'"]');
  await a.waitForSelector('[data-scene="'+cue+'"][aria-current="step"]');
 }
 await a.click('#demoPlay');await a.waitForSelector('#demoPanel[data-state="idle"]');
 await a.click('#demoPlay');await a.waitForSelector('#demoPanel[data-state="playing"]');
 await a.keyboard.press('Escape');await a.waitForFunction(()=>document.querySelector('#demoPanel').dataset.state==='idle');
 assert.equal(r.rev,lobbyRev);assert.equal(r.source,undefined);
 // Exercise the actual player near minute 22. The room is simulated and decoder faults
 // are injected. File reads, media pipelines and sound are real.
 async function longFilm(file){
  await a.setInputFiles('#file',file);
  await a.waitForSelector('#play:enabled');
  const seekTo=seconds=>a.locator('#seek').evaluate((el,t)=>{el.value=t;el.dispatchEvent(new Event('change'))},seconds);
  const after=(lo,hi,timeout=15000)=>a.waitForFunction(([lo,hi])=>{
   const v=document.querySelector('#video');
   return !v.paused&&v.currentTime>lo&&v.currentTime<hi&&v.readyState>=3&&!v.seeking;
  },[lo,hi],{timeout});
  await a.click('#play');await after(.1,10);
  const id=r.screening;
  await seekTo(1316);await after(1316,1322);
  for(let n=0;n<2;n++){
   const here=await a.locator('#video').evaluate(v=>{
    window.prev=v;
    Object.defineProperty(v,'error',{value:{code:3}});
    v.dispatchEvent(new Event('error'));return v.currentTime;
   });
   await a.waitForFunction(()=>window.prev!==document.querySelector('#video'));
   await after(here+.25,here+6);
  }
  await after(1321,1335);
  // A full native Blob reports the whole duration buffered. The worker
  // supplies a small interval and must support distant seeks both ways.
  const windowSize=()=>a.locator('#video').evaluate(v=>[v.buffered.start(0),v.buffered.end(v.buffered.length-1),v.duration]);
  const [lo,hi,total]=await windowSize();
  assert.ok(lo>1280&&hi<1360&&total>1435,JSON.stringify({lo,hi,total}));
  await a.waitForFunction(()=>+document.querySelector('#audioStatus').dataset.signal>0);
  await seekTo(45);await after(46,54);
  await seekTo(1350);await after(1351,1360);
  assert.equal(r.screening,id);assert.deepEqual(r.ready,['a']);assert.deepEqual(r.stalled,[]);
  console.log('PASS MP4 repeated decode failure, short buffered window, 8D, minute 22 and distant seeks',lo,hi,total);
  await a.click('#play');await a.waitForFunction(()=>document.querySelector('#video').paused);
  await a.click('#source');await a.click('#clear');
  await a.waitForSelector('#welcome:visible');
 }

 const folder=fs.mkdtempSync(require('node:path').join(require('node:os').tmpdir(),'wabby-mp4-'));
 try{
  const h264=await a.evaluate(()=>MediaSource.isTypeSupported('video/mp4; codecs="avc1.42E01E,mp4a.40.2"'));
  const codecs=h264?['-c:v','libx264','-preset','veryfast','-c:a','aac']:['-c:v','libvpx-vp9','-deadline','realtime','-cpu-used','8','-c:a','libopus'];
  const source=folder+'/source.mp4',movie=folder+'/long.mp4';
  execFileSync('ffmpeg',['-loglevel','error','-f','lavfi','-i','testsrc2=size=192x108:rate=12','-f','lavfi','-i','sine=frequency=330:sample_rate=48000','-t','8','-g','24','-pix_fmt','yuv420p',...codecs,source]);
  execFileSync('ffmpeg',['-loglevel','error','-stream_loop','181','-i',source,'-c','copy','-t','1440',movie]);
  await longFilm(movie);
 }finally{fs.rmSync(folder,{force:true,recursive:true})}
 await a.setInputFiles('#file',{name:'Solo.Test.2026.webm',mimeType:'video/webm',buffer:film});
 await a.waitForSelector('#play:enabled');assert.ok(await a.locator('#ready').isHidden());
 await a.click('#play');await a.waitForFunction(()=>document.querySelector('#video').currentTime>.5);
 assert.ok(r.playing);assert.deepEqual(r.ready,['a']);
 // Force a real HTMLMediaElement failure while the room is still playing.
 // A replacement decoder must read the original local file at the room clock.
 await a.locator('#seek').evaluate(el=>{el.value='65';el.dispatchEvent(new Event('change'))});
 await a.waitForFunction(()=>document.querySelector('#video').currentTime>66);
 const soloId=r.screening;
 await a.evaluate(()=>{
  const v=window.previousVideo=document.querySelector('#video');
  v.addEventListener('error',()=>window.mediaFailure=v.error?.code,{once:true});
  v.src='data:video/webm;base64,AAAA';
 });
 await a.waitForFunction(()=>{
  const v=document.querySelector('#video');
  return window.mediaFailure&&v!==window.previousVideo&&!v.paused&&v.currentTime>67&&v.readyState>=2;
 });
 assert.equal(r.screening,soloId);assert.deepEqual(r.ready,['a']);assert.deepEqual(r.stalled,[]);
 console.log('PASS real browser media error and automatic solo recovery after minute one',await a.evaluate(()=>window.mediaFailure));
 const b=await make('b',390);
 await a.waitForFunction(()=>document.querySelector('#video').paused&&!document.querySelector('#ready').hidden);
 assert.equal(r.playing,false);assert.ok(await a.locator('#play').isDisabled());
 await a.click('#source');await a.click('#clear');
 await b.waitForSelector('#lobbyTest');
 console.log('PASS private headphone test, solo play without ready and pause when the other seat joins');
 await a.click('#invite');assert.match(invitations[0].content,/theatre.html/);
 await a.click('#calendar');await a.click('#plan button');await b.waitForSelector('#count');
 await b.click('#count');await b.click('#cancelPlan');
 await a.setInputFiles('#file',{name:'Wabbie.Test.2026.720p.webm',mimeType:'video/webm',buffer:film});
 await a.waitForSelector('#cc.active');await b.waitForSelector('#cc.active');
 await a.click('#filmInfo');assert.equal(await a.locator('#filmName').textContent(),'Wabbie Test');await a.locator('#filmPanel button[title="Close"]').click();
 await a.waitForFunction(()=>document.querySelector('#video').readyState>=2);
 const slider=await a.locator('#seek').boundingBox();await a.mouse.move(slider.x+slider.width*.35,slider.y+slider.height/2);
 await a.waitForFunction(()=>!document.querySelector('#previewImage').hidden&&document.querySelector('#previewImage').src.startsWith('data:image/jpeg'));
 assert.ok(await a.locator('#video').evaluate(el=>el.currentTime)<1);
 await b.click('#spatial');await b.click('#panelTest');
 await b.waitForSelector('#demoPanel[data-state="playing"]');
 assert.equal(r.audio_settings,null);
 await b.locator('#demoPanel button[title="Close"]').click();
 await b.locator('#audioPanel button[title="Close"]').click();
 await a.click('#ready');await b.click('#ready');await b.click('#play');
 await b.waitForFunction(()=>document.querySelector('#video').videoWidth>0);
 await a.waitForFunction(()=>document.querySelector('#video').currentTime>1);
 await b.waitForFunction(()=>document.querySelector('#subtitles').textContent==='Synthetic subtitle');
 // No interaction with the 8D panel before both renderers are active.
 for(const p of [a,b]){
  await p.waitForSelector('#spatial.active');
  assert.equal(await p.locator('[data-mode="cinema"]').getAttribute('aria-pressed'),'true');
 }
 await a.waitForFunction(()=>{const d=document.querySelector('#audioStatus').dataset;return d.engine==='spectral'&&d.layout==='2'&&+d.stereoEnergy>.002&&+d.signal>.003});

 await b.waitForFunction(()=>{const d=document.querySelector('#audioStatus').dataset;return d.engine==='spectral'&&d.layout==='2'&&+d.stereoEnergy>.002&&+d.signal>.003});
 assert.equal(await b.locator('#video').evaluate(el=>el.muted),true);
 console.log('Guest film received non-identical stereo channels',await b.locator('#audioStatus').evaluate(el=>({...el.dataset})));
 await b.waitForFunction(()=>document.querySelector('#audioStatus').dataset.shared==='true');
 const sharedId=r.screening;
 const frameCount=()=>b.locator('#video').evaluate(v=>v.getVideoPlaybackQuality().totalVideoFrames);
 const before=await frameCount();
 const resumeAt=await a.evaluate(()=>{
  const v=window.previousVideo=document.querySelector('#video');
  const at=v.currentTime;
  Object.defineProperty(v,'error',{configurable:true,value:{code:3}});
  v.dispatchEvent(new Event('error'));return at;
 });
 await a.waitForFunction(at=>{
  const v=document.querySelector('#video');
  return v!==window.previousVideo&&v.currentTime>at+1&&!v.paused&&v.readyState>=2;
 },resumeAt);
 await b.waitForFunction(n=>document.querySelector('#video').getVideoPlaybackQuality().totalVideoFrames>n+8,before);
 await b.waitForFunction(()=>{const d=document.querySelector('#audioStatus').dataset;return d.shared==='true'&&+d.signal>.003});
 await a.waitForSelector('#spatial.active');await a.waitForSelector('#cc.active');
 assert.equal(r.screening,sharedId);assert.deepEqual(r.stalled,[]);assert.equal(r.ready.length,2);
 assert.ok(r.playing);assert.equal(await a.locator('#waiting').isVisible(),false);
 console.log('PASS shared decoder restart with fresh video frames, 8D, captions, room and Ready state');
 await a.click('#speaker');
 assert.equal(await a.locator('#volume').inputValue(),'0');
 await b.waitForTimeout(1200);
 assert.ok(await b.locator('#audioStatus').evaluate(el=>el.dataset.shared==='true'&&+el.dataset.signal>.003),'host mute silenced shared mix');
 await a.click('#speaker');
 console.log('PASS one shared film mix before host mute');
 await b.click('#spatial');
 assert.ok(await b.locator('[data-mode="stereo"]').isDisabled());
 assert.ok(await b.locator('#bassImpact').isDisabled());
 await a.click('#spatial');await a.click('[data-mode="orbit"]');
 await b.waitForFunction(()=>document.querySelector('#audioStatus').textContent.includes('Orbit 8D'));
 await a.locator('#bassImpact').evaluate(el=>{el.value='.85';el.dispatchEvent(new Event('change'))});
 await b.waitForFunction(()=>+document.querySelector('#bassImpact').value===.85);
 await a.click('[data-mode="stereo"]');
 await b.waitForFunction(()=>!document.querySelector('#video').muted);
 await a.click('#audioReset');
 await b.waitForFunction(()=>document.querySelector('#video').muted&&+document.querySelector('#bassImpact').value===.6&&document.querySelector('#audioStatus').textContent.includes('Cinema 8D'));
 for(const p of [a,b])await p.locator('#audioPanel button[title="Close"]').click();
 await b.locator('#volume').evaluate(el=>{el.value='.35';el.dispatchEvent(new Event('input'))});
 assert.equal(await a.locator('#volume').inputValue(),'1');
 assert.equal(await b.locator('#volume').inputValue(),'0.35');
 console.log('PASS automatic Cinema 8D, Brown-only settings, shared changes, personal volume and reset');
 await b.mouse.move(50,100);const guestSlider=await b.locator('#seek').boundingBox();await b.mouse.move(guestSlider.x+guestSlider.width*.65,guestSlider.y+guestSlider.height/2);
 await b.waitForFunction(()=>!document.querySelector('#previewImage').hidden&&document.querySelector('#previewImage').src.startsWith('data:image/jpeg'));
 console.log('Decoded stream, subtitles, audio graphs and scrub previews');
 await b.click('#skip');await a.waitForFunction(()=>document.querySelector('#video').currentTime>9);
 await b.click('#play');await a.waitForFunction(()=>document.querySelector('#video').paused);
 await b.click('#mic');await b.waitForSelector('#mic.active');
 await a.waitForFunction(()=>document.querySelector('#voice').srcObject?.getAudioTracks().some(t=>!t.muted));
 await a.click('#chat');await a.fill('#message','A moment');await a.press('#message','Enter');
 await b.click('#chat');await b.waitForSelector('article');await b.getByText('Reply',{exact:true}).click();
 await b.fill('#message','I saw it');await b.press('#message','Enter');
 await a.waitForSelector('article:nth-child(2)');assert.equal(posts[1].reply,posts[0].id);
 await b.click('#collapse');await b.click('#emote');await b.click('#reactions button:first-child');
 await a.waitForSelector('#pops span');assert.ok(posts[2].at_sec>=9);
 await a.click('#rate');await a.click('#rating button:last-child');await b.click('#rate');await b.click('#rating button:first-child');
 await a.waitForFunction(()=>document.querySelector('#scores').textContent.includes('1/5'));
 if(process.env.SHOTS)await a.screenshot({path:'/tmp/stars.jpg'});
 await a.click('#stars > button');await b.click('#stars > button');
 if(process.env.SHOTS)await a.screenshot({path:'/tmp/watch.jpg'});
 await make('b',820);await b.waitForSelector('#take');
 assert.deepEqual(errors,[]);console.log('PASS invites, schedule, playback, seek, voice, replies, reactions, ratings and device handover');
} catch(e){for(const p of pages)console.log(await p.evaluate(()=>[...document.querySelectorAll('#signal,#status,#toast,#title,#ready,#play,#sub')].map(n=>n.textContent+' '+n.title)));throw e}finally{await browser.close();await new Promise(r=>server.close(r))}
})();
