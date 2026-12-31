const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const app=fs.readFileSync('app.js','utf8');
const helpers=app.slice(app.indexOf('const TW_ONCE_TTL='),app.indexOf('let tw323Revision='));
const viewer=app.slice(app.indexOf('window.twOpenOnce=async'));
function setup(responder){
 const dialogs=[], revoked=[], requests=[];
 class Element{
  constructor(tag){this.tagName=tag;this.children=[];this.dataset={};this.open=false;this.textContent='';}
  setAttribute(){} append(...nodes){this.children.push(...nodes)}
  showModal(){this.open=true;dialogs.push(this)} close(){this.open=false;this.onclose?.()} remove(){}
  removeAttribute(){} replaceWith(){} pause(){}
 }
 const message={id:'id',sender_id:'sender',view_once_path:'sender/id',media_type:'image',created_at:new Date().toISOString()};
 const map=new Map([[message.id,message]]);
 const context={window:{addEventListener(){}},currentUser:{id:'recipient'},sessionVersion:1,
  db:{auth:{getSession:async()=>({data:{session:{user:{id:'recipient'},access_token:'test-token'}}})}},
  SUPABASE_URL:'https://example.test',SUPABASE_KEY:'public-key',fetch:async(url,opts)=>{const body=JSON.parse(opts.body);requests.push(body);return responder(body)},
  document:{createElement:t=>new Element(t),body:new Element('body')},
  $:id=>id==='messages'?{querySelectorAll:()=>[]}:context.chatError,
  chatError:{textContent:''},URL:{createObjectURL:()=> 'blob:test',revokeObjectURL:u=>revoked.push(u)},
  Blob,FormData,Date,Map,Set,console,renderMessages:async()=>{},renderSignature:'',loadMessages:async()=>{},
  messageMap:map,tw323Changes:new Map(),tw323Revision:0};
 vm.createContext(context);vm.runInContext(helpers+viewer,context);
 return {context,dialogs,revoked,requests,message,map,button:()=>new Element('button')};
}
const capable=()=>Response.json({version:2});
test('state, expiry boundary, sender and recipient',()=>{
 const {context,message}=setup(()=>capable());context.m=message;
 assert.equal(vm.runInContext('twOnceState(m,"sender")',context),'View once');
 assert.equal(vm.runInContext('twOnceState(m,"recipient")',context),'Tap to open');
 assert.equal(vm.runInContext('twOnceExpired(m,Date.parse(m.created_at)+TW_ONCE_TTL-1)',context),false);
 assert.equal(vm.runInContext('twOnceExpired(m,Date.parse(m.created_at)+TW_ONCE_TTL)',context),true);
 message.view_once_opened_at=new Date().toISOString();
 assert.equal(vm.runInContext('twOnceState(m,"recipient")',context),'Opened');
});
test('one request across simultaneous clicks, text inside viewer, then revoke on close',async()=>{
 let release;const gate=new Promise(r=>release=r);
 const s=setup(async b=>{if(b.action)return capable();await gate;const form=new FormData();form.append('media',new Blob(['sample'],{type:'image/png'}),'photo');form.append('caption','private caption');return new Response(form)});
 const one=s.context.window.twOpenOnce(s.message,s.button()),two=s.context.window.twOpenOnce(s.message,s.button());
 release();await Promise.all([one,two]);
 assert.equal(s.requests.filter(r=>r.id).length,1);assert.equal(s.dialogs.length,1);
 assert.equal(s.dialogs[0].children.find(x=>x.className==='tw333-caption').textContent,'private caption');
 assert.ok(s.map.get('id').view_once_opened_at);assert.equal(s.map.get('id').content,null);
 s.dialogs[0].close();assert.deepEqual(s.revoked,['blob:test']);
});
test('transient failure does not mark message opened, can retry',async()=>{
 const s=setup(b=>b.action?capable():Response.json({code:'temporarily_unavailable'},{status:503}));
 await s.context.window.twOpenOnce(s.message,s.button());
 assert.equal(s.map.get('id').view_once_opened_at,undefined);assert.equal(s.dialogs.length,0);
 await s.context.window.twOpenOnce(s.message,s.button());assert.equal(s.requests.filter(r=>r.id).length,2);
});
test('old backend blocks claim entirely',async()=>{
 const s=setup(()=>Response.json({version:1}));
 await s.context.window.twOpenOnce(s.message,s.button());
 assert.equal(s.requests.filter(r=>r.id).length,0);assert.equal(s.dialogs.length,0);
});
test('sender cannot call claim endpoint',async()=>{
 const s=setup(()=>capable());s.context.currentUser={id:'sender'};
 await s.context.window.twOpenOnce(s.message,s.button());assert.equal(s.requests.length,0);
});

test('logout during preflight prevents a subsequent claim',async()=>{
 const s=setup(()=>{s.context.sessionVersion++;s.context.currentUser=null;return capable()});
 await s.context.window.twOpenOnce(s.message,s.button());
 assert.equal(s.requests.filter(r=>r.id).length,0);assert.equal(s.dialogs.length,0);
});
test('deletion during preflight prevents a subsequent claim',async()=>{
 const s=setup(()=>{s.map.delete('id');return capable()});
 await s.context.window.twOpenOnce(s.message,s.button());
 assert.equal(s.requests.filter(r=>r.id).length,0);assert.equal(s.dialogs.length,0);
});
test('a second device sees a consumed message without getting a viewer',async()=>{
 const s=setup(b=>b.action?capable():Response.json({code:'already_opened_or_expired'},{status:410}));
 s.context.loadMessages=async()=>s.map.set('id',{...s.message,view_once_opened_at:new Date().toISOString()});
 await s.context.window.twOpenOnce(s.message,s.button());
 await s.context.window.twOpenOnce(s.message,s.button());
 assert.equal(s.requests.filter(r=>r.id).length,1);assert.equal(s.dialogs.length,0);
});
