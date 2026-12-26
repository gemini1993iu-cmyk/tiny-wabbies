const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
(async()=>{
  const handlers={},notifications=[],opened=[],messages=[];
  const self={registration:{scope:'https://example.test/tiny-wabbies/',showNotification:async(t,o)=>notifications.push([t,o])},
    addEventListener:(name,fn)=>handlers[name]=fn,clients:{matchAll:async()=>[],openWindow:async(url)=>opened.push(url)}};
  vm.runInNewContext(fs.readFileSync('push-worker.js','utf8'),{self,URL,Date,Set,String,Number});
  async function fire(type,event){let work;handlers[type]({...event,waitUntil:p=>{work=p}});await work;}
  const payload={title:'Tiny Wabbies',body:'New message',kind:'message',id:'a1',expiresAt:Date.now()+10000};
  await fire('push',{data:{json:()=>payload}});
  assert.equal(notifications.length,1);
  assert.equal(notifications[0][1].tag,'wabbie-message-a1');
  assert.equal(notifications[0][1].icon,'https://example.test/tiny-wabbies/icon-192.png');
  await fire('push',{data:{json:()=>({...payload,kind:'call',expiresAt:Date.now()-1000})}});
  assert.equal(notifications.length,1);
  await fire('notificationclick',{notification:{close(){},data:{kind:'message',id:'a1'}}});
  assert.equal(opened[0],'https://example.test/tiny-wabbies/?push=message&id=a1');
  self.clients.matchAll=async()=>[{url:'https://example.test/tiny-wabbies/',focus:async()=>{},postMessage:m=>messages.push(m)}];
  await fire('notificationclick',{notification:{close(){},data:{kind:'call',id:'x'}}});
  assert.equal(messages[0].kind,'call');assert.equal(opened.length,1);
  console.log('Worker tests passed: push, expiry, click, app reuse.');
})().catch(e=>{console.error(e);process.exitCode=1});
