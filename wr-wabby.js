(()=>{const E=(tag,cls,text)=>{const n=document.createElement(tag);n.className=cls||"";if(text)n.textContent=text;return n},B=(text,fn)=>{const n=E("button","",text);n.type="button";n.onclick=fn;return n};const dialog=E("dialog","wr-dialog"),head=E("header"),title=E("h2","","Wr Wabby"),feed=E("section","wr-feed"),input=E("textarea"),status=E("p","wr-status"),consent=E("input"),shared=E("input");consent.type=shared.type="checkbox";input.placeholder="Dear Wr Wabby…";input.setAttribute("aria-label","Write a letter to Wr Wabby");input.addEventListener("keydown",e=>{if(e.key==="Enter"&&(e.ctrlKey||e.metaKey)){e.preventDefault();void ask()}});const label=E("label");label.append(consent,document.createTextNode(" I agree to send my request and relevant context to Google Gemini free tier, where it may be used for product improvement."));const shareLabel=E("label");shareLabel.append(shared,document.createTextNode(" Allow shared-chat context when either Wabby mentions Wr Wabby"));const privacy=B("Privacy",()=>{settings.open=false;label.hidden=false;shareLabel.hidden=false;consent.checked=false;if(currentUser)localStorage.removeItem("wr-consent-v2:"+currentUser.id)});const clear=B("Clear chat",async()=>{if(scope!=="private"||busy||!currentUser||!confirm("Permanently clear your private Wr Wabby conversation?"))return;const uid=currentUser.id;const q=await db.rpc("wr_clear_private");if(currentUser?.id!==uid)return;if(q.error){status.textContent=q.error.message;return}await open()});const identity=E("div","wr-identity");identity.append(E("small","","THE MOONBURROW"),title);const portrait=E("img","wr-profile");portrait.src="wr-portrait.svg";portrait.alt="Wocter Wabby";const tools=E("div","wr-tools");const settings=E("details","wr-settings");const summary=E("summary","","Settings");const settingsBody=E("div","wr-settings-body");settingsBody.append(privacy,clear);settings.append(summary,settingsBody);tools.append(settings,B("Leave",()=>dialog.close()));head.append(portrait,identity,tools);let scope="private",note="",target=null,busy=false,owner="";const modeSelect=E("select","wr-mode");for(const [v,t] of [["auto","Auto · adaptive"],["quick","Quick"],["deep","Think deeper"]]){const o=E("option","",t);o.value=v;modeSelect.append(o)}modeSelect.setAttribute("aria-label","AI reasoning mode");const send=B("Ask Wr Wabby",()=>ask());const stars=E("div","wr-stars");stars.setAttribute("aria-hidden","true");for(let i=0;i<36;i++){const star=E("i","","");star.style.setProperty("--x",((i*37+11)%100)+"%");star.style.setProperty("--y",((i*53+7)%100)+"%");star.style.setProperty("--delay",-(i%9)*.47+"s");star.style.setProperty("--s",(7+i%5*3)+"px");stars.append(star)}const composerBox=E("div","wr-composer"),bar=E("div","wr-composer-bar");const seal=E("span","wr-seal","✦");composerBox.append(E("small","wr-letter-label","A letter to Wocter Wabby"));bar.append(modeSelect,send);send.textContent="Seal & send";composerBox.append(input,bar);const scene=E("aside","wr-study");scene.setAttribute("aria-hidden","true");scene.innerHTML='<img class="wr-study-portrait" src="wr-portrait.svg" alt="Wocter Wabby"><strong>Moonburrow study</strong><small>Tea, tales &amp; curious things</small>';dialog.append(stars,head,scene,feed,status,label,shareLabel,composerBox);status.setAttribute("role","status");document.body.append(dialog);function markdown(value){const root=E("div","wr-markdown");const inline=(node,text)=>{const re=/(\*\*\*([^*\n]+)\*\*\*|\*\*([^*\n]+)\*\*|__([^_\n]+)__|\*([^*\n]+)\*|_([^_\n]+)_|~~([^~\n]+)~~|`([^`\n]+)`)/g;let at=0;for(const m of text.matchAll(re)){appendLinkedText(node,text.slice(at,m.index));const tag=E(m[2]||m[3]||m[4]?"strong":m[5]||m[6]?"em":m[7]?"s":"code");if(m[2])tag.append(E("em","",m[2]));else tag.textContent=m[3]||m[4]||m[5]||m[6]||m[7]||m[8];node.append(tag);at=m.index+m[0].length}appendLinkedText(node,text.slice(at))};let list=null,pre=null;for(const line of String(value??"").split(/\r?\n/)){if(line.startsWith("```")){if(pre){pre=null}else{pre=E("pre");root.append(pre)}list=null;continue}if(pre){pre.textContent+=line+"\n";continue}const h=line.match(/^(#{1,6})\s+(.+)$/),li=line.match(/^\s*([-*+]|\d+\.)\s+(.+)$/);if(li){const kind=/^\d/.test(li[1])?"ol":"ul";if(!list||list.tagName.toLowerCase()!==kind){list=E(kind);root.append(list)}const item=E("li");inline(item,li[2]);list.append(item);continue}list=null;if(!line.trim())continue;const n=E(h?"h"+Math.min(6,h[1].length+2):line.startsWith("> ")?"blockquote":"p");inline(n,h?h[2]:line.replace(/^> /,""));root.append(n)}return root}function bubble(role,text){const n=E("article","wr-"+role);n.append(E("small","",role==="ai"?"From the study":"Your correspondence"),role==="ai"?markdown(text):E("div","wr-letter-text",text));if(role==="ai"){const avatar=E("img","wr-letter-avatar");avatar.src="wr-portrait.svg";avatar.alt="Wocter Wabby";n.prepend(avatar);const copy=B("Copy letter",async()=>{try{await navigator.clipboard.writeText(text);copy.textContent="Copied"}catch{copy.textContent="Copy unavailable"}});copy.className="wr-copy";n.append(copy)}feed.querySelector(".wr-welcome")?.remove();feed.append(n);feed.scrollTop=feed.scrollHeight}
// Keep the original chat draft and any already-uploaded images through first-use consent.
let pendingShared=null,consentVersion=0,sharedBusy=false;
function approved(uid){
  try{return localStorage.getItem('wr-consent-v2:'+uid)==='yes';}catch{return false;}
}
async function requestWr(uid,payload){
  const auth=await db.auth.getSession();
  const session=auth.data?.session;
  if(auth.error||!session?.access_token||session.user.id!==uid||currentUser?.id!==uid){
    throw Error('Your session expired. Sign in again to ask Wr Wabby.');
  }
  let res;
  try{
    res=await fetch(SUPABASE_URL+'/functions/v1/wr-wabby',{
      method:'POST',
      headers:{Authorization:'Bearer '+session.access_token,apikey:SUPABASE_KEY,'Content-Type':'application/json'},
      body:JSON.stringify({...payload,consent:true}),
      signal:AbortSignal.timeout?.(120000)
    });
  }catch(e){
    throw Error(e.name==='TimeoutError'?'Wr Wabby took too long to reply.':'Could not reach the wr-wabby function. Check the connection and deployment.');
  }
  const data=await res.json().catch(()=>null);
  if(!res.ok){
    const detail=data?.error||data?.message||'Wr Wabby request failed';
    throw Object.assign(Error(detail+' (HTTP '+res.status+')'),{status:res.status});
  }
  if(!data?.answer)throw Error('Wr Wabby returned an empty answer.');
  return data;
}
async function open(mode="private",initial="",editor=null,request=null){
  if(!currentUser||busy)return;
  pendingShared=request;
  const version=++consentVersion;
  shared.checked=false;
  shared.disabled=true;
  settings.open=false;scope=mode;clear.hidden=mode!=="private";owner=currentUser.id;target=editor;note=editor?(editor.value??editor.innerText??""):"";feed.replaceChildren();const welcome=E("div","wr-welcome");const welcomePortrait=E("img","wr-welcome-portrait");welcomePortrait.src="wr-portrait.svg";welcomePortrait.alt="Wocter Wabby";welcome.append(welcomePortrait,E("h3","","A little magic for the everyday"),E("p","","Come in, dear Wabby. What wittle mystery shall we unravel today?"));const starters=E("div","wr-starters");if(mode==="private")for(const t of ["Tell me something curious","Help me untangle an idea","Let’s write something magical"])starters.append(B(t,()=>{input.value=t;input.focus()}));welcome.append(starters);feed.append(welcome);input.value=initial;status.textContent="";consent.checked=approved(owner);label.hidden=consent.checked;shareLabel.hidden=consent.checked&&mode!=="shared";title.textContent=mode==="notes"?"Wr Wabby · Notes":mode==="shared"?"Wr Wabby · Shared chat":"Wr Wabby";if(!dialog.open)dialog.showModal();
  const uid=owner;
  if(mode==='shared')status.textContent=request?.posted
    ?'Your message is in the chat. Both Wabbies must allow shared AI context before Wr Wabby can answer.'
    :'Both Wabbies must allow shared AI context. Confirm below to ask in the chat.';
  const c=await db.from('wr_consent').select('enabled').eq('uid',uid).maybeSingle();
  if(version!==consentVersion||owner!==uid||currentUser?.id!==uid)return;
  shared.disabled=false;
  shared.checked=!!c.data?.enabled;
  shareLabel.hidden=shared.checked&&consent.checked;
  if(c.error)status.textContent='Could not read shared AI permission. '+c.error.message;
  else if(mode==='shared'&&shared.checked&&request?.permissionDenied)
    status.textContent='You already allowed shared AI context. The other Wabby must also allow it in Wr Wabby settings.';
  if(mode==="private"){const q=await db.from("wr_turns").select("id,prompt,answer").eq("uid",uid).eq("scope","private").order("created_at",{ascending:false}).limit(30);if(owner!==uid||scope!==mode)return;if(q.error){status.textContent="AI database setup required.";return}if(q.data.length)welcome.remove();for(const r of q.data.reverse()){bubble("user",r.prompt);bubble("ai",r.answer);const del=B("Delete",async()=>{if(busy||currentUser?.id!==uid||!confirm("Delete this exchange?"))return;const x=await db.rpc("wr_delete_private",{turn_id:r.id});if(x.error)status.textContent=x.error.message;else await open()});del.className="wr-delete";feed.lastElementChild.append(del)}}}
consent.onchange=()=>{
  if(!consent.checked||currentUser?.id!==owner)return;
  try{localStorage.setItem('wr-consent-v2:'+owner,'yes');}catch{}
  label.hidden=true;
  shareLabel.hidden=shared.checked&&!shared.disabled;
};
shared.onchange=async()=>{
  if(currentUser?.id!==owner)return;
  const uid=owner,version=consentVersion,enabled=shared.checked;
  shared.disabled=true;
  const q=await db.from('wr_consent').upsert({uid,enabled});
  if(version!==consentVersion||currentUser?.id!==uid)return;
  shared.disabled=false;
  if(q.error){shared.checked=!enabled;status.textContent=q.error.message;}
  else{
    shareLabel.hidden=enabled&&consent.checked;
    status.textContent=enabled?'Shared AI context allowed for your account.':'Shared AI context turned off.';
  }
};
async function ask(){
  if(busy||!currentUser||currentUser.id!==owner)return;
  if(!consent.checked){status.textContent='Please approve Gemini data sharing before sending.';return;}
  const prompt=input.value.trim();
  if(!prompt){status.textContent='Enter a question for Wr Wabby.';return;}
  if(scope==='shared'){
    if(shared.disabled){status.textContent='Please wait for your shared AI permission to sync.';return;}
    if(!shared.checked){status.textContent='Allow shared-chat context to ask Wr Wabby here.';return;}
    if(sharedBusy||!pendingShared)return;
    const request=pendingShared;
    pendingShared=null;
    if(!request.posted&&request.prompt!==prompt)request.content='@Wr Wabby '+prompt;
    request.prompt=prompt;
    request.mode=modeSelect.value;
    dialog.close();
    return sendShared(request);
  }
  const uid=currentUser.id,mode=scope,editor=target;busy=true;dialog.classList.add("wr-thinking");send.disabled=true;input.value="";bubble("user",prompt);status.textContent="The quill is at work…";try{
    const data=await requestWr(uid,{scope:mode,prompt,note,mode:modeSelect.value});
    if(currentUser?.id!==uid||owner!==uid||scope!==mode||!dialog.open)return;bubble("ai",data.answer);if(mode==="private"&&data.id){const del=B("Delete",async()=>{if(busy||currentUser?.id!==uid||!confirm("Delete this exchange?"))return;const x=await db.rpc("wr_delete_private",{turn_id:data.id});if(x.error)status.textContent=x.error.message;else await open()});del.className="wr-delete";feed.lastElementChild.append(del)}if(mode==="notes"&&editor){feed.append(B("Insert suggestion",()=>{if(currentUser?.id!==uid||!editor.isConnected)return;if("value"in editor)editor.value+="\n"+data.answer;else editor.append(document.createTextNode("\n"+data.answer));editor.dispatchEvent(new Event("input",{bubbles:true}));dialog.close()}))}status.textContent="";}catch(e){status.textContent=e.message;input.value=prompt}finally{busy=false;dialog.classList.remove("wr-thinking");send.disabled=false}}window.twWrWabby=()=>open();const nav=document.querySelector(".n141-nav"),dock=document.querySelector(".v9-dock");for(const host of [nav,dock])if(host){const b=B("",()=>open());b.className=host===nav?"n141-tab wr-nav":"wr-nav";b.title="Wr Wabby";b.setAttribute("aria-label","Wr Wabby");b.innerHTML='<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M6 10V4Q6 0 9 4L11 9M13 9L15 4Q18 0 18 4V10Q22 13 20 18Q18 22 12 22Q6 22 4 18Q2 13 6 10Z"/><circle cx="8.5" cy="15" r="2.5"/><circle cx="15.5" cy="15" r="2.5"/><path d="M11 15h2M10 19q2 2 4 0"/></svg>';if(host===nav)b.append(E("span","","Wr Wabby"));host.append(b)}
dialog.addEventListener('close',()=>{
  if(!dialog.open){
    pendingShared=null;
    consentVersion++;
  }
});
const composer=$('message-input');
const chatError=$('chat-error');
function updateComposer(){
  w6SaveDraft();
  composer.dispatchEvent(new Event('input',{bubbles:true}));
}
function thinking(active){
  try{window.twWrThinking?.(active);}catch{/* A failed typing broadcast must not block a question. */}
}
window.twWrSendShared=(prompt,attachmentIds=[])=>{
  if(!currentUser||!prompt)return;
  if(sharedBusy||busy){
    chatError.textContent='Wr Wabby is still answering. Please wait before asking again.';
    return;
  }
  const uid=currentUser.id,posted=attachmentIds.length>0;
  const request={uid,prompt,attachmentIds,posted,mode:'auto',
    original:posted?'':composer.value,content:posted?'':composer.value.trim(),
    replyId:posted?null:w6ReplyId};
  chatError.textContent='';
  if(!approved(uid))return open('shared',prompt,null,request).catch(()=>{
    chatError.textContent='Could not open Wr Wabby permissions. Try again from Wr Wabby settings.';
  });
  return sendShared(request);
};
async function sendShared(request){
  const {uid,prompt,attachmentIds,replyId,original,content,mode}=request;
  if(sharedBusy||currentUser?.id!==uid)return;
  sharedBusy=true;
  let answered=false;
  try{
    if(!request.posted){
      if(composer.value===original){
        composer.value='';
        w6Reply(null);
        updateComposer();
      }
      const sent=await db.from('messages').insert({
        id:crypto.randomUUID(),sender_id:uid,content,reply_to:replyId
      }).select().single();
      if(sent.error)throw sent.error;
      request.posted=true;
      if(currentUser?.id!==uid)return;
      messageMap.set(sent.data.id,sent.data);
      // Media rendering can stall or fail. Start the AI call as soon as the insert succeeds.
      Promise.resolve().then(()=>renderMessages()).then(()=>{
        if(currentUser?.id===uid)window.tw263Bottom?.(true);
      }).catch(()=>{if(currentUser?.id===uid)chatError.textContent='Sent. The chat could not refresh.';});
    }
    thinking(true);
    await requestWr(uid,{scope:'shared',prompt,mode,attachmentIds});
    answered=true;
    if(currentUser?.id!==uid)return;
    // Do not reuse a poll that started before the answer was saved.
    if(sharedTask)await sharedTask.catch(()=>{});
    if(currentUser?.id===uid)await sharedRows();
  }catch(e){
    if(currentUser?.id!==uid)return;
    if(!request.posted){
      chatError.textContent='Could not post your question. Wr Wabby was not contacted. '+e.message;
      if(!composer.value){
        composer.value=original;
        if(replyId&&!w6ReplyId&&messageMap.has(replyId))w6Reply(messageMap.get(replyId));
        updateComposer();
      }
    }else if(e.status===403&&/both wabbies/i.test(e.message)){
      request.permissionDenied=true;
      await open('shared',prompt,null,request);
    }else{
      chatError.textContent=answered?'Wr Wabby answered, but the chat could not refresh. '+e.message:e.message;
    }
  }finally{
    sharedBusy=false;
    if(currentUser?.id===uid)thinking(false);
  }
}

let sharedCache=[],sharedOwner=null,loadingShared=false;let wrReactions=[];window.twWrMenu=(n,id)=>{const r=sharedCache.find(x=>x.id===id);if(r)showMessageMenu(n,{id,content:r.answer,created_at:r.created_at,wr:true},false)};window.twWrReply=(id)=>{const r=sharedCache.find(x=>x.id===id);if(!r)return;w6Reply(null);const input=$('message-input');input.value='↪ Wr Wabby: “'+r.answer.slice(0,240).replace(/\s+/g,' ')+'”\n'+input.value;input.focus();input.dispatchEvent(new Event('input'))};window.twWrReact=async(id,emoji)=>{if(!currentUser)return;const uid=currentUser.id;const old=wrReactions.find(x=>x.turn_id===id&&x.uid===uid);const q=old?.emoji===emoji?await db.from('wr_reactions').delete().eq('turn_id',id).eq('uid',uid):await db.from('wr_reactions').upsert({turn_id:id,uid,emoji});if(q.error){$('chat-error').textContent=q.error.message;return}await sharedRows()};window.twMergeWrEvents=(desired,container)=>{if(sharedOwner!==currentUser?.id)return;const existing=new Map([...container.querySelectorAll("article[data-wr-id]")].map(n=>[n.dataset.wrId,n]));const oldest=Math.min(...[...messageMap.values()].map(m=>Date.parse(m.created_at)));for(const r of sharedCache){if(messageMap.size&&Date.parse(r.created_at)<oldest)continue;let n=existing.get(r.id);if(!n){n=E("article","message received wr-shared");n.dataset.wrId=r.id;n.dataset.wrDate=r.created_at;const img=E("img","tw-message-avatar");img.src="wr-portrait.svg";img.alt="Wr Wabby";const body=markdown(r.answer);body.classList.add("message-text");const time=E("time","message-time",new Date(r.created_at).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"}));const menu=B("⌄",()=>window.twWrMenu(n,r.id));menu.className="message-menu";menu.setAttribute("aria-label","Message actions");const react=B("☺",()=>openReactions(n,r.id));react.className="reaction-button";react.setAttribute("aria-label","React");n.append(img,body,time,menu,react,E("div","wr-reaction-bar"));n.addEventListener("contextmenu",e=>{e.preventDefault();window.twWrMenu(n,r.id)});n.addEventListener("dblclick",e=>{if(!matchMedia("(pointer:coarse)").matches)openReactions(n,r.id)})}const bar=n.querySelector(".wr-reaction-bar");if(bar){bar.replaceChildren();for(const x of wrReactions.filter(x=>x.turn_id===r.id))bar.append(B(x.emoji,()=>window.twWrReact(r.id,x.emoji)))}const next=desired.findIndex(el=>Date.parse(messageMap.get(el.dataset.messageId||el.querySelector("[data-message-id]")?.dataset.messageId)?.created_at||el.dataset.callDate||el.dataset.wrDate||el.dataset.date||"")>Date.parse(r.created_at));desired.splice(next<0?desired.length:next,0,n)}};let sharedTask=null,sharedReady=null;async function sharedRows(deferRender=false){if(!currentUser)return;const uid=currentUser.id;if(sharedOwner!==uid){sharedOwner=uid;sharedCache=[];sharedReady=null;sharedTask=null}if(sharedTask)return sharedTask;const task=(async()=>{const q=await db.from("wr_turns").select("id,prompt,answer,created_at").eq("scope","shared").order("created_at",{ascending:false}).limit(40);if(q.error)throw q.error;if(currentUser?.id!==uid||sharedOwner!==uid)return;const rows=q.data.reverse();const rq=await db.from("wr_reactions").select("turn_id,uid,emoji").in("turn_id",rows.map(x=>x.id));const nextReactions=rq.error?[]:rq.data;const changed=JSON.stringify(rows)!==JSON.stringify(sharedCache)||JSON.stringify(nextReactions)!==JSON.stringify(wrReactions);wrReactions=nextReactions;sharedCache=rows;sharedReady=uid;if(changed){renderSignature="";if(!deferRender)await renderMessages()}})();sharedTask=task;try{await task}finally{if(sharedTask===task)sharedTask=null}}window.twWrInitial=()=>sharedReady===currentUser?.id?Promise.resolve():sharedRows(true);
// A restored session can load its first messages before this script arrives.
if(currentUser)void sharedRows().catch(console.warn);
setInterval(()=>{if(sharedReady===currentUser?.id&&currentUser)void sharedRows().catch(console.warn)},4000);setInterval(()=>{if(dialog.open&&currentUser?.id!==owner){dialog.close();feed.replaceChildren();input.value=""}const d=document.querySelector(".s121-notes[open]");if(d&&!d.querySelector(".wr-note")){const b=B("Ask Wr Wabby",()=>{const ed=d.querySelector("textarea,[contenteditable=true]");if(ed)open("notes","",ed)});b.className="wr-note";d.prepend(b)}},600)})();