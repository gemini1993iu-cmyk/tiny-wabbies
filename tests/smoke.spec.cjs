const {test,expect}=require('@playwright/test');
const {spawn}=require('node:child_process');
let server;
test.beforeAll(async()=>{server=spawn('python3',['-m','http.server','8765','--bind','127.0.0.1'],{stdio:'ignore'});for(let i=0;i<50;i++){try{if((await fetch('http://127.0.0.1:8765')).ok)return}catch{}await new Promise(r=>setTimeout(r,100))}throw Error('Server unavailable')});
test.afterAll(()=>server?.kill());
for(const [name,width,height] of [['phone',390,844],['tablet',820,1180],['desktop',1440,900]])test(name+' login layout and startup',async({page},info)=>{await page.setViewportSize({width,height});const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('http://127.0.0.1:8765/',{waitUntil:'load'});await expect(page.locator('#login-screen')).toBeVisible();await expect(page.locator('#login-form')).toBeVisible();expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width+1);await page.screenshot({path:info.outputPath(name+'.png')});expect(errors).toEqual([])});

const assert=require('node:assert/strict');
// Synthetic accounts only. Block all external calls, including live Supabase.
for (const width of [390,1366]) test('view once at '+width+'px', async ({page})=>{
 await page.setViewportSize({width,height:820});
 await page.route('**/*',r=>new URL(r.request().url()).origin==='http://127.0.0.1:8765'?r.continue():r.abort());
 await page.addInitScript(()=>{
 let chain=new Proxy(()=>{}, {get:(target,k)=>k==='then'?resolve=>resolve({data:[],error:null}):chain,apply:()=>chain});
 window.supabase={createClient:()=>({auth:{getSession:async()=>({data:{session:window.testing?{user:{id:'recipient'},access_token:'synthetic'}:null}}),onAuthStateChange:()=>{}},from:chain,rpc:chain,channel:chain,storage:chain})};
 Object.defineProperty(navigator,'onLine',{get:()=>false});
 });
 await page.goto('http://127.0.0.1:8765/index.html');
 await page.evaluate(async()=>{
 window.testing=true;currentUser={id:'recipient'};friendId='sender';$('login-screen').hidden=true;$('chat-screen').hidden=false;loadMessages=async()=>{};
 const m={id:'00000000-0000-4000-8000-000000000014',sender_id:'sender',view_once_path:'sender/id',media_type:'image',created_at:new Date().toISOString(),seen_at:new Date().toISOString()};
 messageMap.set(m.id,m);
 window.fetch=async (url,init)=>{
 if(!String(url).endsWith('/wabbie-once'))throw Error("other request");
 if(JSON.parse(init.body).action)return Response.json({version:2});
 const form=new FormData();const c=document.createElement('canvas');c.width=500;c.height=900;
 form.append('media',await new Promise(resolve=>c.toBlob(resolve)),'file.png');form.append('caption','Private synthetic caption');
 return new Response(form)};
 await renderMessages()
 });
 await page.waitForSelector('.tw331-once');
 await expect(page.locator('.tw333-once-row')).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
 await page.locator('button.tw331-once').click();
 await page.waitForSelector('.tw333-caption');
 assert.equal(await page.locator('.tw333-caption').innerText(),'Private synthetic caption');
 // Check the final viewport dimensions after the dialog's entrance animation.
 await expect.poll(async()=>await page.locator('dialog.tw331-view').boundingBox()).toMatchObject({x:0,y:0,width,height:820});
 await page.locator('dialog.tw331-view>button').click();
 await page.waitForSelector('dialog.tw331-view',{state:'detached'});
 await expect(page.locator('body')).not.toContainText('Private synthetic caption');
 assert.equal(await page.locator('.tw331-once').isDisabled(),true);
 const attach=()=>page.evaluate(async()=>{const c=document.createElement('canvas'); const f=new File([await new Promise(r=>c.toBlob(r))],'test.png',{type:'image/png'});selectedFiles=[f];showFiles()});
 await attach();await page.locator('.tw331-toggle').click();
 await page.locator('.tw222-footer textarea').fill('private cancelled');
 await page.locator('[aria-label="Back to chat"]').click();
 assert.equal(await page.locator('#message-input').inputValue(),'');
 await attach();await page.locator('.tw331-toggle').click();
 await page.locator('.tw222-footer textarea').fill('private pending');
 await page.locator('button.tw222-send').click();
 await page.waitForSelector('[data-attachment-pending-id] .tw331-once');
 assert.equal((await page.locator('#messages').textContent()).includes('private'),false);
 const stored=await page.evaluate(async()=>new Promise((resolve,reject)=>{
  const req=indexedDB.open('tw118-attachments');
  req.onsuccess=()=>{const rows=req.result.transaction('queue').objectStore('queue').getAll();
   rows.onsuccess=()=>resolve(rows.result[0].message);rows.onerror=()=>reject(rows.error)};
  req.onerror=()=>reject(req.error)
 }));
 expect(stored.content).toBe('private pending');
 expect(stored.media_path).toBeNull();
 expect(stored.view_once_path).toBe('recipient/'+stored.id);
 await page.locator('.tw-unsent-delete').click();
 await page.waitForSelector('[data-attachment-pending-id]',{state:'detached'});
});
