const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('theatre.js','utf8');
const html=fs.readFileSync('theatre.html','utf8');
function fixture(){
 const elements={};
 function make(){
  const flags=new Set();
  return {children:[],textContent:'',style:{},classList:{
   toggle(k,on){if(on)flags.add(k);else flags.delete(k)},add(...names){names.forEach(n=>flags.add(n))},remove(...names){names.forEach(n=>flags.delete(n))}
  },append(...items){this.children.push(...items)},replaceChildren(){this.children=[]},
  addEventListener(){},close(){this.open=false},showModal(){this.open=true},setAttribute(){},
  removeAttribute(){},querySelector(){return null},insertAdjacentHTML(){},load(){},pause(){this.paused=true},play(){this.paused=false;return Promise.resolve()}};
 }
 for(const [,id] of html.matchAll(/ id="([^"]+)"/g))elements[id]=make();
 // Keep the synthetic room clock independent of CI scheduling delays.
 const instant=Date.now();
 class Clock extends Date{static now(){return instant}}
 const timers=new Map();let timerId=0;
 const sandbox=vm.createContext({URL,crypto,Date:Clock,MediaStream:class {},
  setTimeout(fn,ms){timers.set(++timerId,{fn,ms});return timerId},
  clearTimeout(id){timers.delete(id)},
  createIntelligence:()=>({reset(){},sourceChanged(){},youtubeTitle(){}}),
  createAudioTest:()=>({stop(){}}),
  createSpatialAudio:()=>({detach(){},dispose(){return false},sync(){},refresh(){},volume(){},resume(){}}),
  createPreviews:()=>({reset(){},packet(){}}),
  document:{getElementById:id=>elements[id],createElement:make,querySelector:make,querySelectorAll:()=>[]},
  window:{addEventListener(){}}});
 const run=s=>vm.runInContext(s,sandbox);
 run(source.slice(source.indexOf('const $='),source.lastIndexOf('init().catch')));
 run("me={id:'a',display_name:'Brown'};other={id:'b',display_name:'White'};live=true;lastBeat=Date.now()");
 const room={rev:1,ready:[],stalled:[],ratings:{},screening:'one',anchor:new Date(instant).toISOString(),seconds:0,playing:false};
 sandbox.initial=room;
 run("restoreChat=async()=>{};apply({...initial,seats:{a:device}})");
 return {run,elements,timers};
}
test('All theatre controls have DOM targets and icons',()=>{
 const ids=Array.from(html.matchAll(/ id="([^"]+)"/g),m=>m[1]);
 assert.equal(new Set(ids).size,ids.length);
 const {run}=fixture();
 for(const [,id] of [source,...['theatre-intelligence.js','theatre-audio.js','theatre-preview.js'].map(p=>fs.readFileSync(p,'utf8'))].join('\n').matchAll(/(?:\$|click)\('([\w-]+)'/g))assert.ok(ids.includes(id),id);
 for(const [,key] of html.matchAll(/data-icon="([^"]+)"/g))assert.ok(run('paths.'+key),key);
});
test('Recognizes YouTube IDs without accepting lookalike domains or unsafe protocols',()=>{
 const {run}=fixture();
 for(const url of ['youtu.be/123456789ab','www.youtube.com/watch?v=123456789ab&t=5','youtube.com/shorts/123456789ab']){
  assert.equal(run("direct('https://"+url+"').id"),'123456789ab');
 }
 assert.equal(run("direct('https://notyoutube.com/test.mp4').type"),'url');
 for(const url of ['javascript:alert(1)','http://example.com','https://name:pass@example.com','https://youtube.com/watch?v=bad'])assert.throws(()=>run("direct('"+url+"')"));
});
test('Readiness, scheduled start, shared pause and drift correction',()=>{
 const {run,elements}=fixture();
 const v=elements.video;
 Object.assign(v,{readyState:4,currentTime:1,duration:100,paused:true});
 run("prepared=true;room.source={type:'url'};room.ready=['a'];render()");
 assert.equal(elements.play.disabled,true);
 run("room.ready.push('b');room.starts=new Date(Date.now()+90000).toISOString();render()");
 assert.equal(elements.play.disabled,true);
 run("room.starts=null;room.playing=true;room.seconds=15;render();sync()");
 assert.equal(elements.play.disabled,false);assert.equal(v.paused,false);assert.ok(Math.abs(v.currentTime-15)<.5);
 run("video.currentTime=target()-.4;sync()");assert.ok(v.playbackRate>1);
 run("room.stalled=['a'];sync()");assert.equal(v.paused,true);
 run("room.stalled=[];sync()");assert.equal(v.paused,false);
 run("room.playing=false;sync()");assert.equal(v.paused,true);
});
test('Ignores stale room changes and stops when another device takes the seat',()=>{
 const {run,elements}=fixture();
 run("apply({...room,rev:0,playing:true})");
 assert.equal(run('room.playing'),false);
 run("resetPeer=()=>{};retireTest=0;retire=()=>retireTest++;apply({...room,rev:2,seats:{a:'new'}})");
 assert.equal(run('retireTest'),1);
 assert.equal(elements.hello.textContent,'Welcome, Brown');
});

test('a lone viewer can play, seek and pause without a ready vote, presence restores the two-seat gate',async()=>{
 const {run,elements}=fixture();
 const v=elements.video;
 Object.assign(v,{readyState:4,currentTime:0,duration:100,paused:true});
 run("lastBeat=0;prepared=true;room.source={type:'file'};room.owner_id='a';render()");
 assert.equal(elements.play.disabled,false);assert.equal(elements.ready.hidden,true);
 run("opSent='';command=async op=>{opSent=op}");
 await elements.play.onclick();
 assert.equal(run('opSent'),'play_solo');
 run("room.ready=['a'];room.seconds=11;room.playing=true;render();sync()");
 assert.equal(v.paused,false);assert.ok(Math.abs(v.currentTime-11)<.1);
 await elements.play.onclick();assert.equal(run('opSent'),'pause');
 run("room.playing=false;room.ready=[];room.starts=new Date(Date.now()+90000).toISOString();render();sync()");
 assert.equal(v.paused,true);assert.equal(elements.play.disabled,true);
 run("room.starts=null;room.source.type='url';render()");assert.equal(elements.play.disabled,false);
 run("lastBeat=Date.now();render()");
 assert.equal(elements.play.disabled,true);assert.equal(elements.ready.hidden,false);
 run("room.source.type='file';room.owner_id='b';lastBeat=0;render()");
 assert.equal(elements.play.disabled,true);
});

function playback(){
 const state=fixture(),{run,elements}=state;
 const v=elements.video;
 Object.assign(v,{duration:3600,readyState:4,currentTime:1234,paused:false});
 run(`room.source={type:'url',url:'https://example.org/test.mp4'};room.ready=['a','b'];room.playing=true;
 room.seconds=1234;ops=[];
 command=async(op,arg)=>{ops.push([op,arg]);if(op==='buffer')room.stalled=arg?['a']:[];if(op==='pause')room.playing=false};
 session={started:true,id:room.screening,attempts:0,last:1234};openVideo(session);video.onloadeddata();`);
 return state;
}
test('a stall holds the clock until ready and escalates a stuck decoder without dropping Ready',async()=>{
 const {run,elements,timers}=playback();
 elements.video.readyState=1;elements.video.onwaiting();
 timers.get(run('bufferTimer')).fn();
 assert.equal(run('waiting'),true);
 const watch=timers.get(run('session.watch'));assert.equal(watch.ms,12000);
 watch.fn();
 assert.equal(run('session.recovering'),true);
 assert.equal(run('session.at'),1234);
 assert.equal(run('JSON.stringify(ops)'), '[["buffer",true]]');
 assert.equal(run('room.ready.length'),2);
});
test('a fast canplay cannot race an in-flight buffer request or release a different screening',async()=>{
 const {run}=playback();
 run("command=(op,arg)=>{ops.push([op,arg]);if(arg)return new Promise(r=>{finish=()=>{room.stalled=['a'];r()}});return Promise.resolve()};holdClock();releaseClock()");
 assert.equal(run('ops.length'),1);
 run('finish()');await new Promise(r=>setImmediate(r));
 assert.equal(run('JSON.stringify(ops)'),'[["buffer",true],["buffer",false]]');
 run("ops=[];holdClock();releaseClock();cancelSession();finish()");
 await new Promise(r=>setImmediate(r));assert.equal(run('ops.length'),1);
});
test('replacing a screening cancels late decoder events and recovery timers',async()=>{
 const {run,elements,timers}=playback();
 const old=elements.video.onerror;old();
 const retry=timers.get(run('session.retry'));
 run("cancelSession();room.screening='next';prepared=true");
 old();await retry.fn();
 assert.equal(run('prepared'),true);assert.equal(run('session'),null);
 assert.equal(run('ops.length'),1);
});
test('repeat decode failures stop after three retries, retain time and offer an explicit skip',async()=>{
 const {run,elements}=playback();
 const v=elements.video;v.error={code:3};v.currentTime=0;
 run('session.attempts=3;session.restoredAt=1234;video.onerror()');
 assert.equal(run('session.failed'),true);
 assert.equal(elements.skipDamage.hidden,false);
 assert.equal(elements.repairActions.hidden,false);
 assert.match(elements.waitingTitle.textContent,/20:34/);
 assert.equal(run('JSON.stringify(ops)'),'[["pause",null]]');
 run('restart=s=>{s.reopened=true}');
 await elements.skipDamage.onclick();
 assert.equal(run('session.reopened'),true);
 assert.equal(run('session.at'),1239);
 assert.equal(run('JSON.stringify(ops[1])'),'["seek",1239]');
});
test('short stalls release only the local seat and no longer force a seven second restart',async()=>{
 const {run,elements,timers}=playback();
 elements.video.onwaiting();timers.get(run('bufferTimer')).fn();
 const watch=run('session.watch');elements.video.oncanplay();await new Promise(r=>setImmediate(r));
 assert.equal(timers.has(watch),false);
 assert.equal(run('JSON.stringify(ops)'),'[["buffer",true],["buffer",false]]');
 assert.equal(run('session.attempts'),0);
});
test('user pause during recovery wins and a later seek is respected on the fresh decoder',async()=>{
 const {run,elements,timers}=playback();
 const v=elements.video;
 v.error={code:2};v.onerror();
 const retry=timers.get(run('session.retry'));
 run("room.playing=false;room.stalled=[];room.seconds=1300;waiting=false;bufferRequest=null");
 v.cloneNode=()=>({...v,error:null,readyState:0,currentTime:0});v.replaceWith=()=>{};
 await retry.fn();
 assert.equal(run('video!==document.getElementById("video")'),true);
 run('video.onloadedmetadata()');
 assert.equal(run('video.currentTime'),1300);
 run('video.readyState=2;video.onloadeddata()');
 assert.equal(run('prepared'),false);
 run('video.readyState=4;video.oncanplay()');
 assert.equal(run('prepared'),true);
 assert.equal(run('video.paused'),true);
 assert.equal(run('room.playing'),false);
});
test('a recovered frame alone cannot renew the retry budget, sustained playback can',()=>{
 const {run,elements}=playback();
 const v=elements.video;
 run('session.attempts=2;session.restoredAt=1234');
 v.currentTime=1235;v.ontimeupdate();
 assert.equal(run('session.attempts'),2);
 v.currentTime=1320;v.ontimeupdate();
 assert.equal(run('session.attempts'),2,'a long seek is not sustained playback');
 for(let i=0;i<12;i++){v.currentTime++;v.ontimeupdate()}
 assert.equal(run('session.attempts'),0);
});
test('a silent clock freeze cannot be masked by sync or cause a skipped scene',async()=>{
 const {run,elements,timers}=playback();
 elements.unlock.hidden=true;
 run('monitor(session,0);room.seconds+=7;for(let i=1;i<=7;i++){monitor(session,i*1000);sync()}');
 assert.equal(run('session.recovering'),true);
 assert.equal(run('session.at'),1234);
 run('restart=()=>{}');
 await timers.get(run('session.retry')).fn();
 assert.equal(run('JSON.stringify(ops)'),'[["buffer",true],["seek",1234]]');
});
test('audio moving with a frozen picture goes back to the last displayed point',()=>{
 const {run,elements}=playback();
 elements.unlock.hidden=true;
 run(`let frames=100;video.getVideoPlaybackQuality=()=>({totalVideoFrames:frames,droppedVideoFrames:3});
 video.videoWidth=1920;monitor(session,0);frames++;
 for(let i=1;i<=13;i++){video.currentTime++;monitor(session,i*1000)}`);
 assert.equal(run('session.code'),3);
 assert.equal(run('session.at'),1235);
});
test('background, blocked playback, a paused room and dropped frames do not trigger a restart',()=>{
 const {run,elements}=playback();
 elements.unlock.hidden=true;
 run(`function watch(){for(let i=0;i<20;i++)monitor(session,i*1000)}
 document.hidden=true;watch();document.hidden=false;
 $('unlock').hidden=false;watch();$('unlock').hidden=true;
 room.playing=false;watch();room.playing=true;
 video.videoWidth=1920;
 let frames=100;
 video.getVideoPlaybackQuality=()=>({totalVideoFrames:frames*24,droppedVideoFrames:frames*23});
 for(let i=0;i<20;i++){frames++;video.currentTime++;monitor(session,i*1000)}`);
 assert.equal(run('session.attempts'),0);
});
test('an unending seek, premature end and repeated waiting events are recoverable',()=>{
 for(const scenario of [
  'video.seeking=true;for(let i=0;i<18;i++)monitor(session,i*1000)',
  'video.onended()'
 ]){
  const {run,elements}=playback();
  elements.unlock.hidden=true;run(scenario);
  assert.equal(run('session.recovering'),true);
  assert.equal(run('session.at'),1234);
  assert.ok(!elements.stars.open);
 }
 const {run}=playback();
 assert.equal(run('video.onwaiting();const first=bufferTimer;video.onwaiting();first===bufferTimer'),true);
});
test('a failed clock release retries only for this seat after the cooldown',()=>{
 const {run}=playback();
 run("room.stalled=['b'];monitor(session);room.stalled.push('a');command=async(...args)=>{ops.push(args)};monitor(session);monitor(session)");
 assert.equal(run('JSON.stringify(ops)'),'[["buffer",false]]');
 run('session.releaseAfter=0;monitor(session)');
 assert.equal(run('ops.length'),2);
});
test('the repair timeline allows a precise backward or forward retry, with no automatic jump',async()=>{
 const {run,elements}=playback();
 run("session.attempts=3;video.onerror();restart=()=>{}");
 assert.equal(elements.repairPosition.hidden,false);
 elements.repairTime.value='1300';elements.repairTime.oninput();
 assert.equal(elements.repairAt.textContent,'Retry at 21:40');
 assert.equal(run('ops.length'),1);
 await elements.repairAt.onclick();
 assert.equal(run('session.at'),1300);
});
test('the last local position is private to the member and screening and needs an explicit return',async()=>{
 const {run,elements}=playback();
 run(`const storage=new Map(),localStorage={getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
 saveBookmark(session);room.playing=false;room.seconds=1890;session.saved=readBookmark(room.screening);render()`);
 assert.equal(run('readBookmark("different")'),0);
 assert.equal(run("me.id='b';readBookmark(room.screening)"),0);
 assert.equal(run("me.id='a';storage.get(bookmarkKey())"),'{"id":"one","at":1234}');
 assert.equal(elements.resumeSaved.hidden,false);
 assert.equal(elements.resumeSaved.textContent,'Return to 20:34');
 assert.equal(run('ops.length'),0);
 await elements.resumeSaved.onclick();
 assert.equal(run('JSON.stringify(ops)'),'[["seek",1234]]');
 assert.equal(elements.resumeSaved.hidden,true);
 run('forgetBookmark()');assert.equal(run('storage.size'),0);
});
test('new screenings terminate the local MP4 worker and storage may be unavailable',()=>{
 const {run}=playback();
 run('let closed=0;session.stream={close(){closed++}};saveBookmark(session);cancelSession();cancelSession()');
 assert.equal(run('closed'),1);assert.equal(run('readBookmark("one")'),0);
});
