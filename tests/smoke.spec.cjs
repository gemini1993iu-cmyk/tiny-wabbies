const {test,expect}=require('@playwright/test');
const {spawn}=require('node:child_process');
let server;
test.beforeAll(async()=>{server=spawn('python3',['-m','http.server','8765','--bind','127.0.0.1'],{stdio:'ignore'});for(let i=0;i<50;i++){try{if((await fetch('http://127.0.0.1:8765')).ok)return}catch{}await new Promise(r=>setTimeout(r,100))}throw Error('Server unavailable')});
test.afterAll(()=>server?.kill());
for(const [name,width,height] of [['phone',390,844],['tablet',820,1180],['desktop',1440,900]])test(name+' login layout and startup',async({page},info)=>{await page.setViewportSize({width,height});const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('http://127.0.0.1:8765/',{waitUntil:'load'});await expect(page.locator('#login-screen')).toBeVisible();await expect(page.locator('#login-form')).toBeVisible();expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width+1);await page.screenshot({path:info.outputPath(name+'.png')});expect(errors).toEqual([])});
