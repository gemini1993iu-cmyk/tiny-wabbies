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
 const sandbox=vm.createContext({URL,crypto,Date:Clock,MediaStream:class {},setTimeout(){},clearTimeout(){},
  createIntelligence:()=>({reset(){},sourceChanged(){},youtubeTitle(){}}),
  createAudioTest:()=>({stop(){}}),
  createSpatialAudio:()=>({dispose(){return false},sync(){},refresh(){},volume(){},resume(){}}),
  createPreviews:()=>({reset(){},packet(){}}),
  document:{getElementById:id=>elements[id],createElement:make,querySelector:make,querySelectorAll:()=>[]},
  window:{addEventListener(){}}});
 const run=s=>vm.runInContext(s,sandbox);
 run(source.slice(source.indexOf('const $='),source.lastIndexOf('init().catch')));
 run("me={id:'a',display_name:'Brown'};other={id:'b',display_name:'White'};live=true;lastBeat=Date.now()");
 const room={rev:1,ready:[],stalled:[],ratings:{},screening:'one',anchor:new Date(instant).toISOString(),seconds:0,playing:false};
 sandbox.initial=room;
 run("restoreChat=async()=>{};apply({...initial,seats:{a:device}})");
 return {run,elements};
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
