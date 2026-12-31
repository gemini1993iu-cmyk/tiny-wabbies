
// ========================================
// TINY WABBIES
// ========================================

const SUPABASE_URL =
    "https://daepmmggoltendjwujti.supabase.co";

const SUPABASE_KEY =
    "sb_publishable_6VyfY0mj5BdLPsjbk15jxg_RmvrVmro";

const db = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_KEY
);

const $ = id => document.getElementById(id);

const MAX_FILE_SIZE = 20 * 1024 * 1024;

const ALLOWED_TYPES = [
    "image/jpeg",
    "image/png",
    "image/gif",
    "image/webp",
    "video/mp4",
    "video/webm",
    "video/quicktime"
];

let currentUser = null;
let selectedFiles = [];
let reactions = [];
let friendId = null;
let renderSignature = "";
let channel = null;
let sending = false;
let messageMap = new Map();
let refreshTimer = null;
let renderVersion = 0;
let sessionVersion = 0;

const mediaCache = new Map();


// ========================================
// LOGIN
// ========================================

$("login-form").addEventListener(
    "submit",
    async event => {

        event.preventDefault();

        $("login-error").textContent = "";
        $("login-button").disabled = true;
        $("login-button").textContent =
            "Entering our world...";

        try {

            const { data, error } =
                await db.auth.signInWithPassword({
                    email: $("email").value.trim(),
                    password: $("password").value
                });

            if (error) throw error;

            $("password").value = "";

            await openChat(data.user);

        } catch (error) {

            $("login-error").textContent =
                error.message;

        } finally {

            $("login-button").disabled = false;

            $("login-button").textContent =
                "Sign in";

        }
    }
);


// ========================================
// OPEN CHAT
// ========================================

async function openChat(user) {

    const version = ++sessionVersion;
    tw323Connected=false;tw323Changes.clear();clearTimeout(tw323Timer);cancelAnimationFrame(tw323Frame);tw323Frame=0;

    const { data: members, error } = await db
        .from("members")
        .select("id, display_name, avatar_path");

    if (error) throw error;

    if (version !== sessionVersion) return;

    const me = members.find(
        member => member.id === user.id
    );

    if (!me) {
    await db.auth.signOut({ scope: 'local' });

    $("login-screen").hidden = false;
    $("chat-screen").hidden = true;

    $("login-error").textContent =
        "illegal account access.";

    return;
}

    const friend = members.find(
        member => member.id !== user.id
    );

    currentUser = user;
    w6Restore();
    friendId = friend?.id;
    window.twNotificationPortraits?.setContact(user.id,friend);
    void Promise.allSettled([refreshActivity(),loadProfilePhotos()]);

    $("my-name").textContent = me.display_name;

    $("friend-name").textContent =
        friend?.display_name || "Contact";

    $("chat-name").textContent =
        friend?.display_name || "Contact";

    await Promise.race([Promise.resolve().then(()=>window.tw141WarmWall?.(user.id)).catch(()=>{}),new Promise(r=>setTimeout(r,250))]);
    if(version!==sessionVersion)return;
    $("login-screen").hidden = true;
    $("chat-screen").hidden = false;
    window.twPushReady?.();

    if (!messageMap.size) { $("messages").innerHTML = '<div class="motion-skeleton" role="status" aria-label="Loading messages"><i></i><i></i><i></i><i></i><i></i></div>'; }
    void subscribeToMessages().catch(console.warn);
    void loadMessages();

    clearInterval(refreshTimer);

    refreshTimer = setInterval(() => {

        if (currentUser && !document.hidden) {
            loadMessages();
            refreshActivity();
        }

    }, 5000);
}


// ========================================
// LOAD CONVERSATION HISTORY
// ========================================

const TW_ONCE_TTL=7*86400000;
const twOnceOpening=new Set();
let twOnceViewer=null;
function twOnceExpired(m,now=Date.now()){return !!m?.view_once_path&&now>=Date.parse(m.created_at)+TW_ONCE_TTL}
function twOnceRenderExpired(m){return m?.view_once_path?twOnceExpired(m):!!m?.media_expires_at&&Date.now()>=Date.parse(m.media_expires_at)}
function twOnceState(m,uid=currentUser?.id){return m.deleted_at?'Deleted':m.view_once_opened_at?'Opened':twOnceExpired(m)?'Expired':twOnceOpening.has(m.id)?'Opening…':m.sender_id===uid?'View once':'Tap to open'}
function twOnceTile(m){const b=document.createElement('button');b.type='button';b.className='tw331-once';const state=twOnceState(m);b.textContent='① '+(m.media_type==='video'?'Video':'Photo')+' · '+state;b.disabled=state!=='Tap to open';b.onclick=()=>window.twOpenOnce(m,b);return b}
function twOnceClose(){if(twOnceViewer?.open)twOnceViewer.close();twOnceViewer=null}
async function twOnceRequest(body){
 const uid=currentUser?.id;
 const {data:{session},error}=await db.auth.getSession();
 if(error||!session||session.user.id!==uid||currentUser?.id!==uid)throw Error('Session could not be verified.');
 return fetch(SUPABASE_URL+'/functions/v1/wabbie-once',{
  method:'POST',cache:'no-store',headers:{Authorization:'Bearer '+session.access_token,apikey:SUPABASE_KEY,'Content-Type':'application/json'},body:JSON.stringify(body)
 });
}
window.twOnceReady=async()=>{
 const r=await twOnceRequest({action:'capabilities'});
 if(r.status===401)throw Error('Session could not be verified. Try again.');
 if(!r.ok||(await r.json().catch(()=>null))?.version!==2)throw Error('View once is temporarily unavailable. Please try again.');
};
function twOnceRefresh(){renderSignature='';void renderMessages().catch(console.warn)}
let tw323Revision=0,tw323Changes=new Map(),tw323Timer=0,tw323Frame=0,tw323Connected=false;
function tw323Schedule(version){clearTimeout(tw323Timer);tw323Timer=setTimeout(()=>{if(version===sessionVersion&&currentUser)loadMessages()},350)}
function tw323Apply(payload,version){const row=payload.new,id=row?.id||payload.old?.id;if(!id)return;tw323Changes.set(id,++tw323Revision);if((payload.eventType==='DELETE'||row?.deleted_at)&&twOnceViewer?.dataset.messageId===id)twOnceClose();if(payload.eventType==='DELETE')messageMap.delete(id);else if(row?.id&&row.created_at&&row.sender_id)messageMap.set(id,{...messageMap.get(id),...row});else return;if(!tw323Frame)tw323Frame=requestAnimationFrame(()=>{tw323Frame=0;if(version===sessionVersion&&currentUser)void renderMessages().then(()=>{if(version===sessionVersion)markVisible()}).catch(console.warn)});}
let tw118Loading=false,tw118Again=false,tw123Audit=0,tw123AuditSession=-1;
async function loadMessages() {
 if(tw118Loading){tw118Again=true;return;} tw118Loading=true;try{await tw118Load();}catch(e){console.error('Conversation load',e);$('chat-error').textContent='Could not load messages: '+(e?.message||String(e))+' · Retrying…';renderSignature='';}finally{tw118Loading=false;if(tw118Again){tw118Again=false;queueMicrotask(loadMessages);}}
}
async function tw118Load() {

    if (!currentUser) return;

    const version = sessionVersion, revision=tw323Revision;

    const [result]=await Promise.all([db.from("messages").select("*").order("created_at",{ascending:false}).order("id",{ascending:false}).limit(40),Promise.resolve().then(()=>window.twWrInitial?.()).catch(e=>console.warn("Shared AI history",e))]);const {data,error}=result;

    if (version !== sessionVersion) return;

    if (error) {

        $("chat-error").textContent =
            error.message;

        return;
    }

    if (messageMap.size && (tw123AuditSession!==version || Date.now()-tw123Audit>60000)) { tw123Audit=Date.now();tw123AuditSession=version; const known=[...messageMap.keys()].filter(id=>!id.startsWith("pending-")); for(let i=0;i<known.length;i+=100){ const q=await db.from("messages").select("id").in("id",known.slice(i,i+100)); if(version!==sessionVersion)return; if(!q.error){const visible=new Set(q.data.map(x=>x.id)); for(const id of known.slice(i,i+100))if(!visible.has(id)&&(tw323Changes.get(id)||0)<=revision)messageMap.delete(id);}} }
    for (const message of data) {

        if((tw323Changes.get(message.id)||0)<=revision)messageMap.set(message.id, message);

    }

    const recent=new Set(data.map(m=>m.id));
    const olderOnce=[...messageMap.values()].filter(m=>m.view_once_path&&!m.deleted_at&&((!m.view_once_opened_at&&!twOnceExpired(m))||m.id===twOnceViewer?.dataset.messageId)&&!recent.has(m.id)).map(m=>m.id);
    for(let i=0;i<olderOnce.length;i+=100){
        const ids=olderOnce.slice(i,i+100), q=await db.from('messages').select('*').in('id',ids);
        if(version!==sessionVersion)return;
        if(!q.error){const found=new Map(q.data.map(m=>[m.id,m]));for(const id of ids)if((tw323Changes.get(id)||0)<=revision){if(found.has(id))messageMap.set(id,found.get(id));else messageMap.delete(id)}}
    }
    if(twOnceViewer){const active=messageMap.get(twOnceViewer.dataset.messageId);if(!active||active.deleted_at)twOnceClose()}
    window.twPushRows?.(data);
    await renderMessages();
    if($('chat-error').textContent.startsWith('Could not load messages'))$('chat-error').textContent='';
    const social=Promise.allSettled([loadSocial(),w6Sync()]);
    const undelivered=data.filter(m=>m.sender_id!==currentUser?.id&&!m.delivered_at&&!m.deleted_at).map(m=>m.id);
    if(undelivered.length){const ack=await db.rpc('wabbie_delivered',{ids:undelivered});if(ack.error) console.warn('Delivery acknowledgement failed',ack.error.message);}
    if(version!==sessionVersion)return;
    await social;
    await renderMessages();
    markVisible();
}


// ========================================
// REAL-TIME MESSAGING
// ========================================

async function subscribeToMessages() {

    if (channel) {
        await db.removeChannel(channel);
    }

    const version = sessionVersion;

    channel = db
        .channel("tiny-wabbies-chat")
        .on(
            "postgres_changes",
            {
                event: "*",
                schema: "public",
                table: "messages"
            },
            payload => {

                if (version !== sessionVersion) {
                    return;
                }

                window.twPushChange?.(payload);
                tw323Apply(payload,version);
                tw323Schedule(version);

            }
        )
        .on("postgres_changes", {
            event: "INSERT", schema: "public", table: "tw_push_wr_seen", filter: "user_id=eq."+currentUser.id
        }, payload => {
            if (version===sessionVersion && payload.new?.user_id===currentUser?.id)
                window.twPushSeen?.([], [payload.new.turn_id]);
        })
        .subscribe(status => {

            if (version !== sessionVersion) {
                return;
            }

            tw323Connected=status==="SUBSCRIBED";
            if (status === "SUBSCRIBED") {

                $("connection-status").textContent =
                    "Chat connected ♡";

                loadMessages();

            } else {

                $("connection-status").textContent =
                    "Connecting to chat...";

            }
        });
}


// ========================================
// MEDIA ACCESS
// ========================================

const tw123MediaPending=new Map();
async function getMediaURL(path) {
 if(tw123MediaPending.has(path))return tw123MediaPending.get(path);const task=tw123GetMediaURL(path);tw123MediaPending.set(path,task);try{return await task}finally{tw123MediaPending.delete(path)}
}
async function tw123GetMediaURL(path) {

    const cached = mediaCache.get(path);

    if (
        cached &&
        cached.expires > Date.now()
    ) {
        return cached.url;
    }

    const { data, error } = await db.storage
        .from("wabbie-media")
        .createSignedUrl(path, 3600);

    if (error) return null;

    mediaCache.set(path, {
        url: data.signedUrl,
        expires: Date.now() + 3300000
    });

    return data.signedUrl;
}


// ========================================
// DISPLAY MESSAGES
// ========================================

let tw263Frame=0,tw263Following=false,tw263Owner=null,tw269Until=0;
function tw263Cancel(){cancelAnimationFrame(tw263Frame);tw263Frame=0;tw263Following=false}
function tw263Bottom(smooth=true){const el=$("messages");if(!smooth||matchMedia("(max-width:900px), (prefers-reduced-motion: reduce)").matches){tw263Cancel();el.scrollTop=el.scrollHeight;return}if(tw263Following)return;const uid=currentUser?.id;let last=performance.now();tw263Following=true;function tick(now){if(uid!==currentUser?.id){tw263Cancel();return}const end=Math.max(0,el.scrollHeight-el.clientHeight),distance=end-el.scrollTop,dt=Math.min(40,Math.max(1,now-last));last=now;if(Math.abs(distance)<=1){el.scrollTop=end;tw263Cancel();return}el.scrollTop+=Math.sign(distance)*Math.max(1,Math.abs(distance)*(1-Math.exp(-dt/85)));tw263Frame=requestAnimationFrame(tick)}tw263Frame=requestAnimationFrame(tick)}
window.tw263Bottom=tw263Bottom;for(const event of ["wheel","touchstart","pointerdown","keydown"])$("messages").addEventListener(event,()=>{tw269Until=0;tw263Cancel()},{passive:true});
const tw269List=$("messages");function tw269Settle(){if(currentUser&&performance.now()<tw269Until){tw269List.scrollTop=tw269List.scrollHeight;requestAnimationFrame(()=>{if(performance.now()<tw269Until)tw269List.scrollTop=tw269List.scrollHeight})}}new ResizeObserver(tw269Settle).observe(tw269List);new MutationObserver(tw269Settle).observe(tw269List,{childList:true,subtree:true});tw269List.addEventListener("load",tw269Settle,true);
let tw271RenderTask=null,tw271RenderAgain=false;
function renderMessages(){if(tw271RenderTask){tw271RenderAgain=true;return tw271RenderTask}tw271RenderTask=(async()=>{do{tw271RenderAgain=false;await tw271RenderOnce()}while(tw271RenderAgain)})().finally(()=>{tw271RenderTask=null});return tw271RenderTask}
async function tw271RenderOnce() {

    if (!currentUser) return;

    const userId = currentUser.id;

    const container = $("messages");

    let nearBottom = tw263Following ||
        container.scrollHeight -
        container.scrollTop -
        container.clientHeight < 180;

    let previousScroll = container.scrollTop;
    let viewportTop=container.getBoundingClientRect().top; let anchor=nearBottom?null:[...container.querySelectorAll("[data-message-id]")].find(n=>n.getBoundingClientRect().bottom>viewportTop); let anchorId=anchor?.dataset?.messageId, anchorOffset=anchor?anchor.getBoundingClientRect().top-viewportTop:0;

    const messages = [...messageMap.values()]
        .sort((a, b) =>
            new Date(a.created_at) -
            new Date(b.created_at) ||
            a.id.localeCompare(b.id)
        );

    const existingIds = Array.from(
        container.querySelectorAll("[data-message-id]")
    ).map(element => element.dataset.messageId);

    const newIds = messages.map(
        message => message.id
    );

    const signature = JSON.stringify([new Date().toDateString(),messages, reactions, [...w6Stars], messages.map(twOnceRenderExpired)]);
    if (signature === renderSignature && !$("messages").querySelector(".motion-skeleton")) return;
    const version=++renderVersion;
    const fragment = document.createDocumentFragment();
    if (!messages.length) { const empty = document.createElement('p'); empty.className='welcome-message'; empty.textContent='No messages yet. Send a message to begin.'; fragment.append(empty); }

    const unread = messages.filter(m=>m.sender_id!==userId&&!m.seen_at&&!m.deleted_at);
    const unreadKey = tw310AtLatest() ? undefined : unread[0]?.id;
    const albumGroups = new Map();

    const priorArticles=new Map([...container.querySelectorAll('article[data-message-id]')].filter(n=>n.matches('article[data-message-id]')).map(n=>[n.dataset.messageId,n]));
    const renderKeyFor=m=>JSON.stringify([[m],reactions.filter(r=>r.message_id===m.id),[w6Stars.has(m.id)],[twOnceRenderExpired(m)],window.tw118Pref?.('dataSaver')]);
    const paths=[...new Set(messages.filter(m=>m.media_path&&!m.deleted_at&&!m.media_expired&&(!m.media_expires_at||Date.parse(m.media_expires_at)>Date.now())).map(m=>m.media_path))];
    const mediaPromises=new Map(paths.map(path=>[path,getMediaURL(path).catch(()=>null)]));
    for (const message of messages) {
        try {
        if(message.id===unreadKey){const d=document.createElement('div');d.className='tw-unread';d.textContent=`${unread.length} unread message${unread.length===1?'':'s'}`;fragment.append(d);}
        const prior=priorArticles.get(message.id);
        if(prior&&!message.album_id&&prior.dataset.renderKey===renderKeyFor(message)){const placeholder=document.createElement('article');placeholder.dataset.messageId=message.id;fragment.append(placeholder);continue;}
        const bubble = document.createElement("article");

        bubble.dataset.messageId = message.id;

        const mine =
            message.sender_id === userId;

        bubble.className =
            `message ${mine ? "sent" : "received"}`;
        const avatar=document.createElement("img");avatar.className="tw-message-avatar";avatar.alt="";avatar.src=$(mine?"my-avatar":"friend-avatar")?.src||"logo.webp";bubble.append(avatar);

        if (message.reply_to && !message.deleted_at) { const quote=w6Button(w6Summary(messageMap.get(message.reply_to)),()=>w6Jump(message.reply_to)); quote.className="w6-quote"; bubble.append(quote); }
        if (message.deleted_at) {
 const notice=document.createElement("p"); notice.className="deleted-message"; notice.textContent="This message was deleted"; bubble.append(notice);
} else if (message.view_once_path) {
 bubble.classList.add('tw333-once-row');
 bubble.append(twOnceTile(message));
} else if (
    message.media_expired ||
    (
        message.media_expires_at &&
        Date.now() >=
            new Date(message.media_expires_at).getTime()
    )
) {
    const expired = document.createElement("div");

    expired.className = "expired-media";

    expired.textContent =
        "⌛ This attachment has expired after 7 days.";

    bubble.appendChild(expired);

} else if (message.media_path) {

            const url = await mediaPromises.get(message.media_path);

            if (url) {

                if (message.media_type === "image") {

                    const image =
                        document.createElement("img");

                    image.src = url;
                    image.alt = "Shared image";
                    image.loading = "lazy"; image.decoding="async"; if(window.tw118Pref?.("dataSaver") && /\.gif$/i.test(message.file_name||"")){image.dataset.deferredSrc=url;image.removeAttribute("src");image.alt="Load GIF";image.addEventListener("click",()=>{image.src=url;delete image.dataset.deferredSrc;},{once:true});}
                    image.className = "message-media";

                    bubble.appendChild(image);

                } else if (message.media_type === "video" || message.media_type === "audio") {

                    const video =
                        document.createElement(message.media_type);

                    video.src = url;
                    video.controls = true;
                    video.playsInline = true;
                    video.preload = window.tw118Pref?.("dataSaver")?"none":"metadata";
                    video.className = "message-media";

                    bubble.appendChild(video);
                }

                const link =
                    document.createElement("a");

                link.href = url;
                link.target = "_blank";
                link.rel = "noopener noreferrer";
                link.className = "media-link";

                link.textContent =
                    message.file_name || "Open original file ↗";

                bubble.appendChild(link);
                


            } else {

                const notice =
                    document.createElement("p");

                notice.textContent =
                    "Media could not be loaded.";

                bubble.appendChild(notice);
            }
        }

        if(message.checklist && !message.deleted_at) { bubble.append(window.twChecklist(message)); }
        if (message.content && !message.deleted_at && !message.checklist && !message.view_once_path) {

            const text =
                document.createElement("p");

            text.className = "message-text";

            // textContent prevents messages from
            // being interpreted as executable HTML.

            appendLinkedText(text, message.content);

            bubble.appendChild(text);
            if(!message.view_once_path && !message.media_path && !message.reply_to && isEmojiOnly(message.content)) bubble.classList.add('tw-emoji-only');
        }

        const time =
            document.createElement("time");

        time.className = "message-time";

        time.dateTime = message.created_at;

        time.textContent = new Date(message.created_at).toLocaleTimeString(
            [],
            {
                hour: "2-digit",
                minute: "2-digit"
            }
        );

        if(message.edited_at && !message.deleted_at) time.prepend('edited · ');
        if (mine && !message.deleted_at) { const receipt = document.createElement('span'); receipt.className='receipt'+(message.seen_at?' seen':''); receipt.textContent=message.seen_at?' ✓✓ Seen':message.delivered_at?' ✓✓ Delivered':' ✓ Sent'; receipt.title=message.seen_at?'Seen':message.delivered_at?'Delivered':'Sent'; receipt.setAttribute('aria-label',receipt.title); receipt.classList.toggle('delivered',!!message.delivered_at); time.append(receipt); }
        if(w6Stars.has(message.id)&&!message.deleted_at) time.prepend("☆ ");
        bubble.appendChild(time);
        if(!message.deleted_at) {
          const menu=document.createElement('button'); menu.type='button'; menu.className='message-menu'; menu.textContent='⌄'; menu.setAttribute('aria-label','Message actions'); menu.onclick=()=>showMessageMenu(menu,message,mine); bubble.append(menu);
          const react=document.createElement('button'); react.type='button'; react.className='reaction-button'; react.textContent='☺'; react.setAttribute('aria-label','React'); react.onclick=()=>openReactions(bubble,message.id); bubble.append(react);
          const existing=reactions.filter(r=>r.message_id===message.id);
          if(existing.length){bubble.classList.add('has-reactions'); const bar=document.createElement('button'); bar.type='button'; bar.className='reaction-bar'; bar.textContent=[...new Set(existing.map(r=>r.emoji))].join(' ')+(existing.length>1?' '+existing.length:''); bar.title='View reactions'; bar.onclick=()=>showReactionDetails(bar,message.id); bubble.append(bar);}
        }
        if(message.album_id && !message.view_once_path && !message.deleted_at && ['image','video'].includes(message.media_type) && !message.media_expired && (!message.media_expires_at || Date.parse(message.media_expires_at)>Date.now())){
          let group=albumGroups.get(message.album_id);
          if(!group || fragment.lastElementChild!==group){group=document.createElement('section');group.className='tw-album '+(mine?'sent':'received');albumGroups.set(message.album_id,group);fragment.append(group);}
          bubble.classList.add('tw-album-item');group.append(bubble);
        }else fragment.appendChild(bubble);
        } catch(e) { console.error('Message rendering failed',e); const fallback=document.createElement('article');fallback.className='message '+(message.sender_id===userId?'sent':'received');fallback.dataset.messageId=message.id;const p=document.createElement('p');p.className='message-text';p.textContent=message.deleted_at?'This message was deleted':message.view_once_path?'View-once media temporarily unavailable':message.content||'Attachment temporarily unavailable';fallback.append(p);fragment.append(fallback); }
    }

    if (
        version !== renderVersion ||
        !currentUser ||
        currentUser.id !== userId
    ) {
        return;
    }

    // Capture the live reading position immediately before DOM changes, not before network awaits.
    const keyOf=n=>n.classList.contains('tw-avatar-row')?'m:'+n.querySelector('article').dataset.messageId:n.matches('article[data-message-id]')?'m:'+n.dataset.messageId:n.matches('.tw-album')?'a:'+Array.from(n.querySelectorAll('[data-message-id]')).map(x=>x.dataset.messageId).join(','):n.classList.contains('date-divider')?'d:'+new Date(n.dataset.date).toDateString():n.classList.contains('tw-unread')?'u:'+n.textContent:null;
    const old=new Map([...container.children].map(n=>[keyOf(n),n.classList.contains('tw-avatar-row')?n.querySelector('article'):n]).filter(([k])=>k));
    const reuse=new Map();
    for(const n of [...fragment.children]){const k=keyOf(n);if(!k)continue;const ids=(n.matches('article[data-message-id]')?[n]:Array.from(n.querySelectorAll('[data-message-id]'))).map(x=>x.dataset.messageId);n.dataset.renderKey=JSON.stringify([ids.map(id=>messageMap.get(id)),reactions.filter(r=>ids.includes(r.message_id)),ids.map(id=>w6Stars.has(id)),ids.map(id=>{const m=messageMap.get(id);return twOnceRenderExpired(m)}),window.tw118Pref?.('dataSaver')]);const prior=old.get(k);if(prior&&prior.dataset.renderKey===n.dataset.renderKey)reuse.set(n,prior);}
    const timelineKey=n=>n.dataset.wrId?'wr:'+n.dataset.wrId:n.dataset.callId?'call:'+n.dataset.callId:keyOf(n);nearBottom=tw263Following||container.scrollHeight-container.scrollTop-container.clientHeight<48;previousScroll=container.scrollTop;viewportTop=container.getBoundingClientRect().top;const visibleAnchor=[...container.children].find(n=>timelineKey(n)&&n.getBoundingClientRect().bottom>viewportTop);const visibleKey=visibleAnchor&&timelineKey(visibleAnchor);anchorOffset=visibleAnchor?visibleAnchor.getBoundingClientRect().top-viewportTop:0;
    const desired=[...fragment.children].filter(n=>!n.classList.contains('tw-unread')||!tw310AtLatest()).map(n=>reuse.get(n)||n);window.twMergeCallEvents?.(desired,container);window.twMergeWrEvents?.(desired,container);for(const n of [...container.children]){const id=n.dataset.outboxId||n.dataset.attachmentPendingId;if(id&&!messageMap.has(id))desired.push(n)}// Rebuild day boundaries after all event types have been merged.
const dayKey=value=>{const d=new Date(value);return Number.isFinite(+d)?[d.getFullYear(),d.getMonth()+1,d.getDate()].join('-'):null};
const dayLabel=value=>{const d=new Date(value),n=new Date();const ordinal=x=>Date.UTC(x.getFullYear(),x.getMonth(),x.getDate())/86400000;const age=ordinal(n)-ordinal(d);return age===0?'Today':age===1?'Yesterday':d.toLocaleDateString(undefined,{day:'numeric',month:'long',year:'numeric'})};
const oldDays=new Map([...container.querySelectorAll('.date-divider')].map(n=>[dayKey(n.dataset.date),n]));const events=desired.filter(n=>!n.classList.contains('date-divider'));desired.length=0;let lastDay=null;for(const n of events){const id=n.dataset.messageId||n.querySelector('[data-message-id]')?.dataset.messageId;const stamp=messageMap.get(id)?.created_at||n.dataset.wrDate||n.dataset.callDate;const key=dayKey(stamp);if(key&&key!==lastDay){const d=oldDays.get(key)||document.createElement('div');d.className='date-divider';d.dataset.date=stamp;d.textContent=dayLabel(stamp);desired.push(d);lastDay=key}desired.push(n)}
for(let i=0;i<desired.length;i++){const n=desired[i];if(!n.matches('article.message[data-message-id],article.wr-shared[data-wr-id]'))continue;let row=n.parentElement?.classList.contains('tw-avatar-row')?n.parentElement:null;if(!row){row=document.createElement('div');row.className='tw-avatar-row '+(n.classList.contains('sent')?'sent-row':'received-row');const img=n.querySelector(':scope > .tw-message-avatar')||document.createElement('img');img.className='tw-message-avatar';img.alt='';img.src=n.dataset.wrId?'wr-portrait.svg':$(n.classList.contains('sent')?'my-avatar':'friend-avatar')?.src||'logo.webp';row.append(img,n)}if(n.dataset.wrId)row.dataset.wrId=n.dataset.wrId;desired[i]=row}let previousAvatarSender=null;for(const row of desired){if(!row.classList.contains('tw-avatar-row')){previousAvatarSender=null;continue}const article=row.querySelector('article');const sender=article?.dataset.wrId?'wr-wabby':messageMap.get(article?.dataset.messageId)?.sender_id;row.classList.toggle('tw-avatar-continuation',!!sender&&sender===previousAvatarSender);previousAvatarSender=sender||null} const typingTail=window.twTypingTail?.();if(typingTail)desired.push(typingTail);const keep=new Set(desired);for(const n of [...container.children])if(!keep.has(n))n.remove();for(let i=0;i<desired.length;i++){if(container.children[i]!==desired[i])container.insertBefore(desired[i],container.children[i]||null);}const desiredSet=new Set(desired);for(const n of [...container.children])if(!desiredSet.has(n)&&!(n.classList.contains('tw99-outbox')&&!messageMap.has(n.dataset.outboxId)))n.remove();

    renderSignature = signature;
    requestAnimationFrame(markVisible);
    const first=tw263Owner!==userId;tw263Owner=userId;
    const appended=newIds.length>0&&!existingIds.includes(newIds[newIds.length-1]);
    if (first || nearBottom) {
        if(first){tw269Until=performance.now()+2500;tw263Bottom(false);tw269Settle();for(const delay of [100,300,700,1500,2300])setTimeout(tw269Settle,delay);}else if(performance.now()<tw269Until)tw269Settle();else if(!tw263Following&&container.scrollHeight-container.clientHeight-container.scrollTop>2)tw263Bottom(true);
    } else {
        const nextAnchor=visibleKey&&[...container.children].find(n=>timelineKey(n)===visibleKey); {if(nextAnchor){const delta=nextAnchor.getBoundingClientRect().top-container.getBoundingClientRect().top-anchorOffset;if(Math.abs(delta)>1)container.scrollTop+=delta;}else if(Math.abs(container.scrollTop-previousScroll)>1)container.scrollTop=previousScroll;}
    }
}


// ========================================
// SELECT IMAGE OR VIDEO
// ========================================

const types = {media:'image/jpeg,image/png,image/gif,image/webp,video/mp4,video/webm,video/quicktime',audio:'audio/mpeg,audio/mp4,audio/wav,audio/ogg,audio/webm,audio/x-wav,audio/aac',document:'application/pdf,text/plain,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.openxmlformats-officedocument.presentationml.presentation,text/csv'};

for(const b of $('attach-menu').querySelectorAll('button')) b.onclick=()=>{ $('file-input').accept=types[b.dataset.kind]; $('attach-menu').hidden=true; $('file-input').click(); };
function showFiles(){ $('attachment-preview').hidden=!selectedFiles.length; const list=$('attachment-name');list.replaceChildren();selectedFiles.forEach((f,i)=>{const row=document.createElement('div');row.className='iris-file';const name=document.createElement('span');name.textContent=f.name+' · '+(f.size/1048576).toFixed(1)+' MB';const remove=document.createElement('button');remove.type='button';remove.textContent='×';remove.setAttribute('aria-label','Remove '+f.name);remove.onclick=()=>{if(!sending){selectedFiles.splice(i,1);showFiles();}};row.append(name,remove);list.append(row);}); }
$('file-input').onchange=e=>{ for(const f of e.target.files){if(f.size>MAX_FILE_SIZE || !Object.values(types).join(',').split(',').includes(f.type)){ $('chat-error').textContent='Unsupported file or larger than 20 MB: '+f.name; continue;} if(selectedFiles.length<10)selectedFiles.push(f); } e.target.value=''; showFiles(); };
function clearAttachment(){window.twOnceFile=null;selectedFiles=[]; $('file-input').value=''; showFiles();}
$('remove-attachment').onclick=clearAttachment;
const twLegacySend=async e=>{e.preventDefault();if(window.twOnceFile){$('chat-error').textContent='View-once upload service is not ready. Please reload.';return;}if(!currentUser||sending)return; let content=$('message-input').value.trim(); if(!content&&!selectedFiles.length)return; sending=true; const uid=currentUser.id,replyId=w6ReplyId; $('chat-error').textContent=''; for(const id of ['send-button','attach-button','remove-attachment','message-input','emoji-button'])$(id).disabled=true;
try{ const totalFiles=selectedFiles.length;let doneFiles=0;window.twUploadProgress?.(0,totalFiles); const albumId=selectedFiles.length>1&&selectedFiles.every(f=>/^(image|video)\//.test(f.type))?crypto.randomUUID():null; do {const f=selectedFiles[0];const id=crypto.randomUUID();let path=null;let kind=null;if(f){kind=f.type.startsWith('image/')?'image':f.type.startsWith('video/')?'video':f.type.startsWith('audio/')?'audio':'document';path=uid+'/'+crypto.randomUUID();const up=await db.storage.from('wabbie-media').upload(path,f,{contentType:f.type});if(up.error)throw up.error;}const result=await db.from('messages').insert({id,sender_id:uid,content:content||null,media_path:path,media_type:kind,file_name:f?(kind==='image'?(/^TW-(Sticker|GIF)-/.test(f.name)?f.name:'TW-'+new Date().toISOString().slice(0,10).replaceAll('-','')+'-'+id.slice(0,8)+'.'+({'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/gif':'gif'}[f.type]||'img')):f.name):null,reply_to:replyId,...(albumId?{album_id:albumId}:{})}).select().single();if(result.error){if(path){const check=await db.from('messages').select('id').eq('id',id).maybeSingle();if(!check.error&&!check.data)await db.storage.from('wabbie-media').remove([path]);}throw result.error;}messageMap.set(id,result.data);content='';$('message-input').value='';w6Reply(null);w6SaveDraft();if(f){selectedFiles.shift();window.twUploadProgress?.(++doneFiles,totalFiles);}showFiles();}while(selectedFiles.length);await renderMessages();tw263Bottom(true);}catch(err){$('chat-error').textContent=err.message;}finally{window.twUploadProgress?.(0,0);sending=false;irisNetwork();for(const id of ['send-button','attach-button','remove-attachment','message-input','emoji-button'])$(id).disabled=false;}};

// ========================================
// KEYBOARD CONTROLS
// ========================================

$("message-input").addEventListener(
    "keydown",
    event => {

        if (
            event.key === "Enter" &&
            !event.shiftKey &&
            !event.isComposing
        ) {

            event.preventDefault();

            $("message-form").requestSubmit();
        }
    }
);

$("message-input").addEventListener(
    "input",
    event => {

        const input=event.target,list=$('messages');
        const near=list.scrollHeight-list.scrollTop-list.clientHeight<48;
        const top=list.scrollTop,oldHeight=input.style.height;
        input.style.height="auto";
        const next=Math.min(input.scrollHeight,130)+"px";
        input.style.height=next;
        if(oldHeight!==next&&matchMedia('(max-width:900px)').matches){
            if(near)list.scrollTop=list.scrollHeight;
            else list.scrollTop=top;
        }
    }
);


// ========================================
// LOGOUT
// ========================================

async function closeChat() {

    sessionVersion++;
    renderVersion++;
    twOnceClose();twOnceOpening.clear();

    window.twPushClose?.();
    w6SaveDraft(); w6Reply(null); w6Stars.clear(); $("w6-pin").hidden=true; $("w6-library").close();
    currentUser = null;
    avatarURLs.clear(); avatarRequest++;
    for(const id of ["my-avatar","friend-avatar"]) $(id).src="logo.webp";

    clearInterval(refreshTimer);

    if (channel) {

        await db.removeChannel(channel);

        channel = null;
    }

    tw263Cancel();tw269Until=0;tw263Owner=null;messageMap.clear();
    reactions=[]; friendId=null; renderSignature="";
    mediaCache.clear();

    clearAttachment();

    $("message-input").value = "";
    $("chat-error").textContent = "";
    $("messages").replaceChildren();

    $("chat-screen").hidden = true;
    $("login-screen").hidden = false;
}

async function logout() {

    if (sending) {

        $("chat-error").textContent =
            "Please wait for your message to finish sending.";

        return;
    }

    await window.twPushSignOut?.();
    const { error } = await db.auth.signOut({ scope: 'local' });

    if (error) {

        $("chat-error").textContent =
            error.message;

        return;
    }

    await closeChat();
}

$("logout-button").addEventListener(
    "click",
    logout
);

$("mobile-logout").addEventListener(
    "click",
    logout
);

db.auth.onAuthStateChange(event => {

    if (event === "SIGNED_OUT") {

        setTimeout(closeChat, 0);
    }
});


// ========================================
// REFRESH WHEN RETURNING TO THE TAB
// ========================================

document.addEventListener(
    "visibilitychange",
    () => {

        if (!document.hidden && currentUser) {
            tw123Audit=0;
            loadMessages();
        }
    }
);


// ========================================
// RESTORE LOGIN SESSION
// ========================================

async function initialise() {

    try {

        const { data, error } =
            await db.auth.getSession();

        if (error) throw error;

        if (data.session) {

            await openChat(data.session.user);
        }

    } catch (error) {

        $("login-error").textContent =
            error.message;
    }
}


const avatarURLs = new Map();
let avatarRequest = 0;
async function loadProfilePhotos(force=false) {
    if (!currentUser) return;
    const uid=currentUser.id, request=++avatarRequest;
    const {data:members,error}=await db.from('members').select('id, display_name, avatar_path');
    if(error||currentUser?.id!==uid||request!==avatarRequest)return;
    await Promise.all(members.map(async member=>{
        const element=$(member.id===uid?'my-avatar':'friend-avatar');
        if(!element)return;
        const notify=(url,image)=>{
            if(member.id!==friendId||currentUser?.id!==uid||request!==avatarRequest)return;
            window.twNotificationPortraits?.setContact(uid,member,url,image);
            window.twPushSyncProfile?.();
        };
        if(!member.avatar_path){element.src='logo.webp';avatarURLs.delete(member.id);notify();return;}
        const cached=avatarURLs.get(member.id);
        if(!force&&cached?.path===member.avatar_path&&cached.until>Date.now()) {if(element.src!==cached.url)element.src=cached.url;notify(cached.url);return;}
        const {data}=await db.storage.from('wabbie-avatars').createSignedUrl(member.avatar_path,3600);
        if(!data||currentUser?.id!==uid||request!==avatarRequest)return;
        const image=new Image();
        if(member.id===friendId){
            image.crossOrigin='anonymous';
            image.onerror=()=>{
                if(currentUser?.id!==uid||request!==avatarRequest)return;
                // Keep the chat avatar usable even if a storage response blocks canvas access.
                image.onerror=null;
                image.removeAttribute('crossorigin');
                image.src=data.signedUrl;
            };
        }
        image.onload=()=>{
            if(currentUser?.id!==uid||request!==avatarRequest)return;
            avatarURLs.set(member.id,{path:member.avatar_path,url:data.signedUrl,until:Date.now()+3000000});
            element.src=data.signedUrl;
            notify(data.signedUrl,image);
        };
        image.src=data.signedUrl;
    }));
}

$("avatar-input").addEventListener(
    "change",
    async event => {
        const file = event.target.files[0];

        if (!file || !currentUser) return;

        const userId = currentUser.id;

        const allowed = [
            "image/jpeg",
            "image/png",
            "image/webp"
        ];

        if (!allowed.includes(file.type)) {
            alert("Please select a JPG, PNG or WebP image.");
            event.target.value = "";
            return;
        }

        if (file.size > 2 * 1024 * 1024) {
            alert("Profile photos must be under 2 MB.");
            event.target.value = "";
            return;
        }

        const path = `${userId}/avatar`;

        try {
            const { error: uploadError } =
                await db.storage
                    .from("wabbie-avatars")
                    .upload(path, file, {
                        upsert: true,
                        contentType: file.type,
                        cacheControl: "60"
                    });

            if (uploadError) throw uploadError;

            const { error } = await db
                .from("members")
                .update({ avatar_path: path })
                .eq("id", userId);

            if (error) throw error;

            await loadProfilePhotos(true);

        } catch (error) {
            alert(error.message);
        } finally {
            event.target.value = "";
        }
    }
);

setInterval(() => {
    if (currentUser && !document.hidden) {
        loadProfilePhotos();
    }
}, 60000);


const emojiList = Array.from(new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment('😀😃😄😁😆😅😂🤣😊🙂🙃😉😍🥰😘😋😛😜🤪😎🤩🥳😏😒😔😢😭😤😡🤔🤭🤫😴🥺😳😱🤯🙄😬🤗🫶❤️🩷💜💙💚💛🖤🤍💔💕💞✨⭐🔥🎉🎂🎁🐰🐇🐻🐱🐶🌸🌷🌙☀️👍👎👏🙌🙏👋✌️🤞💯'),x=>x.segment);
function fillEmoji(el,callback,items=emojiList){el.replaceChildren();for(const emoji of items){const b=document.createElement('button');b.type='button';b.textContent=emoji;b.onclick=()=>callback(emoji);el.append(b);}}
fillEmoji($('emoji-panel'),emoji=>{const t=$('message-input');t.setRangeText(emoji,t.selectionStart,t.selectionEnd,'end');t.dispatchEvent(new Event('input'));t.focus();});

let activePopup=null;
function dismissPopup(){activePopup?.remove();activePopup=null;}
function popupAt(anchor,cls){dismissPopup();const panel=document.createElement('div');panel.className='message-popup '+cls;document.body.append(panel);activePopup=panel;const r=anchor.getBoundingClientRect();panel.style.left=Math.max(8,Math.min(r.left,innerWidth-panel.offsetWidth-8))+'px';panel.style.top=Math.max(8,r.top-panel.offsetHeight-8)+'px';return panel;}
function placePopup(panel,anchor){const r=anchor.getBoundingClientRect(),v=window.visualViewport,left=v?.offsetLeft||0,top=v?.offsetTop||0,w=v?.width||innerWidth,h=v?.height||innerHeight;panel.style.maxWidth=Math.max(0,w-16)+'px';panel.style.maxHeight=Math.max(40,h-16)+'px';const pw=panel.offsetWidth,ph=panel.offsetHeight;panel.style.left=Math.max(left+8,Math.min(r.left,left+w-pw-8))+'px';const above=r.top-ph-8,below=r.bottom+8;panel.style.top=Math.max(top+8,Math.min(top+h-ph-8,above>=top+8?above:below))+'px';}
function twQuickReactions(){try{const v=JSON.parse(localStorage.getItem('tw-quick:'+currentUser?.id));if(Array.isArray(v)&&v.length)return v}catch{}return ['❤️','😂','🥹','😭','🐰','✨']}
function openReactions(bubble,id){dismissPopup();const panel=document.createElement('dialog');panel.className='reaction133';panel.setAttribute('aria-label','Choose reaction');const grid=document.createElement('div');grid.className='reaction133-grid';const head=document.createElement('header');head.textContent='React to message';const close=document.createElement('button');close.type='button';close.textContent='×';close.setAttribute('aria-label','Close');close.onclick=dismissPopup;head.append(close);const tools=document.createElement('div');tools.className='tw-quick-tools';const custom=document.createElement('input');custom.placeholder='Paste an emoji';custom.setAttribute('aria-label','Custom emoji');const add=document.createElement('button');add.textContent='Add to quick reactions';const edit=document.createElement('button');edit.textContent='Edit quick reactions';let editing=false;let quick=twQuickReactions();const save=()=>localStorage.setItem('tw-quick:'+currentUser?.id,JSON.stringify(quick));const pick=e=>{dismissPopup();if(bubble?.dataset.wrId)window.twWrReact?.(bubble.dataset.wrId,e);else setReaction(id,e)};function draw(){fillEmoji(grid,e=>{if(editing){quick=quick.filter(x=>x!==e);save();draw()}else pick(e)},editing?quick:[...new Set([...quick,...emojiList])]);edit.textContent=editing?'Done editing (tap emoji to remove)':'Edit quick reactions'}add.onclick=()=>{const e=custom.value.trim();if(!e||e.length>32||!(/\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20e3/u.test(e)))return;quick=[...new Set([...quick,e])].slice(-12);save();custom.value='';draw()};edit.onclick=()=>{editing=!editing;draw()};tools.append(custom,add,edit);panel.append(head,tools,grid);document.body.append(panel);activePopup=panel;draw();panel.addEventListener('cancel',e=>{e.preventDefault();dismissPopup()});panel.showModal();}

function showReactionDetails(anchor,id){const panel=popupAt(anchor,'action-list');for(const r of reactions.filter(x=>x.message_id===id)){const b=document.createElement('button');b.textContent=r.emoji+'  '+(r.user_id===currentUser.id?'You · remove':$('friend-name').textContent);b.disabled=r.user_id!==currentUser.id;b.onclick=()=>{dismissPopup();setReaction(id,r.emoji);};panel.append(b);}placePopup(panel,anchor);}
function showMessageMenu(anchor,m,mine){const panel=popupAt(anchor,'action-list');const add=(label,fn)=>{const b=document.createElement('button');b.textContent=label;b.onclick=()=>{dismissPopup();fn();};panel.append(b);};add('Reply',()=>w6Reply(m));add(w6Stars.has(m.id)?'Remove saved message':'Save message',()=>w6Star(m.id));add('Pin for both',()=>w6Pin(m.id));add('React',()=>openReactions(anchor.closest('.message'),m.id));if(!m.view_once_path&&m.content)add('Copy text',()=>navigator.clipboard.writeText(m.content).catch(e=>$('chat-error').textContent=e.message));if(mine){if(!m.view_once_path&&m.content)add('Edit message',()=>editMessage(m));add('Delete for everyone',()=>deleteMessage(m));}placePopup(panel,anchor);}
async function editMessage(m){if(m.view_once_path)return;const dialog=$('edit-dialog');$('edit-text').value=m.content;dialog.showModal();const form=$('edit-form');form.onsubmit=async e=>{e.preventDefault();const value=$('edit-text').value.trim();if(!value)return;const {error}=await db.rpc('wabbie_edit_message',{target:m.id,new_content:value});if(error){$('edit-error').textContent=error.message;return;}dialog.close();await loadMessages();};$('edit-error').textContent='';}
async function deleteMessage(m){if(!confirm('Delete this message for everyone?'))return;const {error}=await db.rpc('wabbie_delete_message',{target:m.id});if(error){$('chat-error').textContent=error.message;return;}if(m.media_path){const result=await db.storage.from('wabbie-media').remove([m.media_path]);if(result.error)$('chat-error').textContent='Message deleted; attachment will be removed by scheduled cleanup.';}await loadMessages();}
function appendLinkedText(el,value){const regex=/(https?:\/\/[^\s<>]+|www\.[^\s<>]+)/gi;let last=0;for(const match of value.matchAll(regex)){el.append(document.createTextNode(value.slice(last,match.index)));const raw=match[0];const clean=raw.replace(/[.,!?;:)\]]+$/,'');try{const url=new URL(clean.startsWith('www.')?'https://'+clean:clean);if(!['http:','https:'].includes(url.protocol))throw Error();const a=document.createElement('a');a.href=url.href;a.textContent=clean;a.target='_blank';a.rel='noopener noreferrer';el.append(a,document.createTextNode(raw.slice(clean.length)));}catch{el.append(document.createTextNode(raw));}last=match.index+raw.length;}el.append(document.createTextNode(value.slice(last)));}
document.addEventListener('click',e=>{if(activePopup&&!activePopup.contains(e.target)&&!e.target.closest('.message-menu,.reaction-button,.reaction-bar'))dismissPopup();});document.addEventListener('keydown',e=>{if(e.key==='Escape')dismissPopup();});window.addEventListener('resize',dismissPopup);
async function setReaction(id,emoji){if(!currentUser)return;const uid=currentUser.id;const old=reactions.find(r=>r.message_id===id&&r.user_id===uid);const q=old?.emoji===emoji?await db.from('message_reactions').delete().eq('message_id',id).eq('user_id',uid):await db.from('message_reactions').upsert({message_id:id,user_id:uid,emoji});if(q.error){$('chat-error').textContent=q.error.message;return;}await loadSocial();await renderMessages();}
async function loadSocial(){if(!currentUser||!messageMap.size)return;const {data,error}=await db.from('message_reactions').select('*').in('message_id',[...messageMap.keys()].slice(-100));if(!error)reactions=data.sort((a,b)=>a.user_id.localeCompare(b.user_id));}
async function refreshActivity(){if(!currentUser||document.hidden)return;if(!window.tw118Pref?.("presenceOff"))await db.rpc('wabbie_heartbeat');const {data}=await db.from('members').select('id,last_active');if(!currentUser)return;for(const m of data||[]){const el=$(m.id===currentUser.id?'my-active':'friend-active');if(!el)continue;const active=m.last_active&&Date.now()-Date.parse(m.last_active)<16000;el.textContent=active?'Active now':m.last_active?'Last active '+formatLastActive(m.last_active):'Last active unknown';el.classList.toggle('tw-online',!!active);}}
function tw310AtLatest(){const list=$('messages');return !!currentUser&&!document.hidden&&document.hasFocus()&&!$('chat-screen').hidden&&!document.querySelector('dialog[open]')&&list.clientHeight>0&&(tw263Following||list.scrollHeight-list.scrollTop-list.clientHeight<48);}
function tw310ClearUnread(){if(tw310AtLatest())for(const el of $('messages').querySelectorAll('.tw-unread'))el.remove();}
let marking=false,markAgain=false;
async function markVisible(){
    tw310ClearUnread();
    if(window.tw118Pref?.("receiptsOff")||!currentUser||document.hidden||!document.hasFocus()||
        $('chat-screen').hidden||document.querySelector('dialog[open]'))return;
    const list=$('messages'),box=list.getBoundingClientRect(),uid=currentUser.id;
    const visible=el=>{
        const r=el.getBoundingClientRect();
        return r.width>0&&r.height>0&&r.bottom>box.top&&r.top<box.bottom&&r.right>box.left&&r.left<box.right;
    };
    const atLatest=tw310AtLatest;
    const latest=atLatest();
    const ids=[...list.querySelectorAll('article.received[data-message-id]')].filter(el=>{
        const m=messageMap.get(el.dataset.messageId);
        return m&&m.sender_id!==uid&&!m.seen_at&&!m.deleted_at&&(latest||visible(el));
    }).map(el=>el.dataset.messageId);
    const answers=[...list.querySelectorAll('article.wr-shared[data-wr-id]')].filter(visible)
        .map(el=>({id:el.dataset.wrId,date:el.dataset.wrDate}));
    // Close only alerts for bubbles the recipient can actually see, even on a slow network.
    window.twPushVisible?.(ids,answers);
    if(!ids.length&&!latest)return;
    if(marking){markAgain=true;return;}
    marking=true;
    try{
        if(latest&&friendId){
            const newest=[...messageMap.values()].filter(m=>m.created_at&&!String(m.id).startsWith('pending-')).map(m=>m.created_at).sort().at(-1);
            if(newest){
                const q=await db.from('messages').select('id').eq('sender_id',friendId).is('seen_at',null).is('deleted_at',null).lte('created_at',newest).limit(200);
                if(currentUser?.id!==uid)return;
                if(!q.error&&atLatest())for(const m of q.data)if(!ids.includes(m.id))ids.push(m.id);
            }
        }
        if(!ids.length)return;
        const result=await db.rpc('wabbie_seen',{ids});
        if(currentUser?.id!==uid)return;
        if(!result.error){
            window.twPushSeen?.(ids);
            void window.twPushDismissRemote?.(ids);
            const now=new Date().toISOString();
            for(const id of ids){const m=messageMap.get(id);if(m&&!m.seen_at)m.seen_at=now;}
            renderSignature='';await renderMessages();
        }else console.warn('Read receipt',result.error);
    }finally{
        marking=false;
        if(markAgain){markAgain=false;requestAnimationFrame(markVisible);}
    }
}
$('messages').addEventListener('scroll',markVisible);
window.addEventListener('focus',()=>{refreshActivity();markVisible();});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)requestAnimationFrame(markVisible);});
document.addEventListener('close',()=>requestAnimationFrame(markVisible),true);
initialise();

// V6: conversation library, replies, shared pin and private bookmarks.
let w6ReplyId=null, w6Stars=new Set(), w6Mode='search', w6Request=0;
function w6Button(label,fn){const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=fn;return b;}
function w6Summary(m){return !m?'Original message · tap to load':m.deleted_at?'Deleted message':m.view_once_path?'View-once '+(m.media_type==='video'?'video':'photo'):m.content||m.file_name||m.media_type||'Attachment';}
function w6Error(error){$('chat-error').textContent=error.message||String(error);}
function w6Reply(m){w6ReplyId=m?.id||null;const el=$('w6-reply');el.replaceChildren();el.hidden=!m;if(m){const t=document.createElement('span');t.textContent='Replying to · '+w6Summary(m);el.append(t,w6Button('×',()=>w6Reply(null)));$('message-input').focus();}}
function w6SaveDraft(){if(currentUser&&!window.twOnceFile)try{localStorage.setItem('w6-draft-'+currentUser.id,$('message-input').value);}catch{}}
function w6Restore(){try{$('message-input').value=localStorage.getItem('w6-draft-'+currentUser.id)||'';}catch{} }
$('message-input').addEventListener('input',w6SaveDraft);
async function w6Sync(){if(!currentUser)return;const uid=currentUser.id;const [stars,pin]=await Promise.all([db.from('wabbie_stars').select('message_id'),db.from('wabbie_pin').select('message_id').eq('slot',1).maybeSingle()]);if(currentUser?.id!==uid)return;if(!stars.error)w6Stars=new Set(stars.data.map(x=>x.message_id));if(!pin.error){const el=$('w6-pin');el.replaceChildren();el.hidden=!pin.data?.message_id;if(!el.hidden){const id=pin.data.message_id;el.append(w6Button('⌖ '+w6Summary(messageMap.get(id)),()=>w6Jump(id)),w6Button('×',()=>w6Pin(null)));}}}
async function w6Star(id){if(!currentUser)return;const q=w6Stars.has(id)?await db.from('wabbie_stars').delete().eq('message_id',id).eq('user_id',currentUser.id):await db.from('wabbie_stars').insert({message_id:id,user_id:currentUser.id});if(q.error)return w6Error(q.error);await w6Sync();await renderMessages();}
async function w6Pin(id){const q=await db.from('wabbie_pin').upsert({slot:1,message_id:id});if(q.error)return w6Error(q.error);await w6Sync();}
async function w6Jump(id){if(!currentUser)return;const uid=currentUser.id;const q=await db.from('messages').select('*').eq('id',id).maybeSingle();if(currentUser?.id!==uid)return;if(q.error||!q.data)return w6Error(q.error||'Message unavailable');messageMap.set(id,q.data);await renderMessages();$('w6-library').close();const el=[...$('messages').querySelectorAll('[data-message-id]')].find(x=>x.dataset.messageId===id);if(el){el.scrollIntoView({block:'center'});el.classList.add('w6-highlight');setTimeout(()=>el.classList.remove('w6-highlight'),1800);}}
async function w6Library(){const token=++w6Request;const uid=currentUser?.id;if(!uid)return;const results=$('w6-results');results.replaceChildren();results.classList.toggle('tw-library-grid',w6Mode!=='search');$('w6-status').textContent='Loading…';let q=db.from('messages').select('*').is('deleted_at',null).order('created_at',{ascending:false}).limit(100);const term=$('w6-query').value.trim();if(w6Mode==='stars'){if(!w6Stars.size){$('w6-status').textContent='No saved messages yet.';return;}q=q.in('id',[...w6Stars]);}if(w6Mode==='media')q=q.not('media_path','is',null).gt('media_expires_at',new Date().toISOString());if(term)q=q.is('view_once_path',null).ilike('content','%'+term.replace(/[%_\\]/g,'\\$&')+'%');const {data,error}=await q;if(token!==w6Request||currentUser?.id!==uid)return;$('w6-status').textContent=error?error.message:data.length?`${data.length} result(s) · newest first`:'Nothing found.';for(const m of data||[]){const b=w6Button(w6Summary(m),()=>w6Jump(m.id));if(w6Mode!=="search") decorateLibraryCard(b,m);const time=document.createElement('small');time.textContent=new Date(m.created_at).toLocaleString([],{year:'numeric',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'});b.append(time);results.append(b);}}
for(const [id,mode,title] of [['w6-search','search','Find a message'],['w6-stars','stars','Saved messages'],['w6-media','media','Shared files']])$(id).onclick=()=>{w6Mode=mode;$('w6-title').textContent=title;$('w6-query').value='';$('w6-query').hidden=mode!=='search';$('w6-library').showModal();w6Library();};
$('w6-close').onclick=()=>$('w6-library').close();let w6Timer;$('w6-query').oninput=()=>{clearTimeout(w6Timer);w6Timer=setTimeout(w6Library,300);};
let tw221History={session:-1,busy:false,end:false};async function tw221Older(){if(!currentUser||!messageMap.size)return;const version=sessionVersion;if(tw221History.session!==version)tw221History={session:version,busy:false,end:false};const state=tw221History;if(state.busy||state.end)return;const oldest=[...messageMap.values()].filter(m=>!m.id.startsWith('pending-')).sort((a,b)=>a.created_at.localeCompare(b.created_at)||a.id.localeCompare(b.id))[0];if(!oldest)return;state.busy=true;try{const q=await db.from('messages').select('*').or(`created_at.lt.${oldest.created_at},and(created_at.eq.${oldest.created_at},id.lt.${oldest.id})`).order('created_at',{ascending:false}).order('id',{ascending:false}).limit(60);if(version!==sessionVersion)return;if(q.error){w6Error(q.error);return}state.end=q.data.length<60;for(const m of q.data)if(!messageMap.has(m.id))messageMap.set(m.id,m);if(q.data.length)await renderMessages();}finally{state.busy=false}}$('w6-older').onclick=tw221Older;// Prefetch history before the reader reaches the top.
{const list=$('messages');let previous=list.scrollTop,armed=false;const threshold=()=>Math.max(600,list.clientHeight*1.5);const load=()=>{if(armed&&!tw263Following&&list.scrollTop<threshold())void tw221Older().catch(console.warn)};const arm=()=>{armed=true;tw269Until=0;tw263Cancel();load()};list.addEventListener('wheel',e=>{if(e.deltaY<0)arm();else armed=false},{passive:true});list.addEventListener('touchmove',()=>{armed=true;tw269Until=0;tw263Cancel()},{passive:true});list.addEventListener('pointerdown',()=>{armed=true},{passive:true});list.addEventListener('keydown',e=>{if(['ArrowUp','PageUp','Home'].includes(e.key))arm()});list.addEventListener('scroll',()=>{const top=list.scrollTop;if(top<previous)load();previous=top},{passive:true});}

// V7 presentation helpers; no database changes.
(()=>{const list=document.getElementById('messages'), latest=document.getElementById('w7-latest'), avatar=document.getElementById('friend-avatar'), side=document.getElementById('w7-side-avatar');const sync=()=>{latest.hidden=list.scrollHeight-list.clientHeight-list.scrollTop<180;};list.addEventListener('scroll',sync,{passive:true});new MutationObserver(sync).observe(list,{childList:true});latest.addEventListener('click',()=>{tw263Bottom(true);sync();});const mirror=()=>{side.src=avatar.getAttribute('src')||'logo.webp';};new MutationObserver(mirror).observe(avatar,{attributes:true,attributeFilter:['src']});mirror();for(const img of [avatar,side,document.getElementById('my-avatar')])img.addEventListener('error',()=>{if(!img.src.endsWith('/logo.webp'))img.src='logo.webp';});})();

function irisNetwork(){const el=$('iris-network');el.hidden=navigator.onLine;el.textContent=navigator.onLine?'':'Offline — check your connection before sending.';}
(()=>{const prefs={theme:'ink',density:'normal',size:'14',wall:true};try{Object.assign(prefs,JSON.parse(localStorage.getItem('iris-appearance')||'{}'));}catch{} const apply=()=>{document.body.dataset.irisTheme=prefs.theme;document.body.dataset.irisDensity=prefs.density;document.body.dataset.irisWall=String(prefs.wall);document.body.style.setProperty('--iris-size',prefs.size+'px');for(const key of ['theme','density','size'])$('iris-'+key).value=prefs[key];$('iris-wall').checked=prefs.wall;try{localStorage.setItem('iris-appearance',JSON.stringify(prefs));}catch{}};apply();for(const key of ['theme','density','size','wall'])$('iris-'+key).onchange=e=>{prefs[key]=key==='wall'?e.target.checked:e.target.value;apply();};$('iris-reset').onclick=()=>{Object.assign(prefs,{theme:'ink',density:'normal',size:'14',wall:true});apply();};$('iris-settings').onclick=()=>$('iris-dialog').showModal();$('iris-close').onclick=()=>$('iris-dialog').close();$('iris-image-close').onclick=()=>$('iris-image').close();$('iris-image').addEventListener('close',()=>{$('iris-image').querySelector('img').removeAttribute('src');});const list=$('messages');const openImage=img=>{if(!img.src)return;$('iris-image').querySelector('img').src=img.src;$('iris-image').showModal();};list.addEventListener('click',e=>{if(e.target.matches('img.message-media'))openImage(e.target);});list.addEventListener('keydown',e=>{if(e.target.matches('img.message-media')&&['Enter',' '].includes(e.key)){e.preventDefault();openImage(e.target);}});const decorate=()=>{for(const img of list.querySelectorAll('img.message-media')){img.tabIndex=0;img.setAttribute('role','button');img.setAttribute('aria-label','Open shared image');} };new MutationObserver(decorate).observe(list,{childList:true,subtree:true});decorate();document.addEventListener('keydown',e=>{if(!currentUser)return;if(e.key==='Escape'&&!window.twComposerPanels){for(const id of ['emoji-panel','attach-menu'])$(id).hidden=true;}});window.addEventListener('online',irisNetwork);window.addEventListener('offline',irisNetwork);irisNetwork();const input=$('message-input');const resize=()=>{input.style.height='auto';input.style.height=Math.min(144,input.scrollHeight)+'px';};input.addEventListener('input',resize);$('message-form').addEventListener('submit',()=>setTimeout(resize,0));})();

function formatLastActive(value){const d=new Date(value),n=new Date();const day=x=>Date.UTC(x.getFullYear(),x.getMonth(),x.getDate())/86400000;const age=day(n)-day(d),time=d.toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'});return age===0?time:age>0&&age<=7?d.toLocaleDateString([],{weekday:'long'})+' at '+time:d.toLocaleDateString([],{day:'numeric',month:'short',year:'numeric'})+' at '+time;}


$('message-form').onsubmit=e=>{e.preventDefault();if(!currentUser||sending)return;if(selectedFiles.length)return (window.twSendAttachments||twLegacySend)(e);if(window.twRouteMention?.(e))return;return (window.twSendText||twLegacySend)(e)};

window.addEventListener('online',()=>{if(currentUser){tw123Audit=0;void loadMessages();void refreshActivity()}});
window.addEventListener('pageshow',e=>{if(e.persisted&&currentUser){tw123Audit=0;void loadMessages()}});

// Shared bounded audio tag reads; no persistent private media cache.
(()=>{let owner=null;const jobs=new Map();window.twMediaTags=async(id,src)=>{const uid=currentUser?.id;if(!uid||!src||!window.jsmediatags||window.tw118Pref?.('dataSaver'))return {};if(owner!==uid){jobs.clear();owner=uid}if(jobs.has(id))return jobs.get(id);const task=(async()=>{const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),8000);try{const r=await fetch(src,{headers:{Range:'bytes=0-524287'},signal:controller.signal});if(!r.ok)return {};const reader=r.body?.getReader();if(!reader)return {};let size=0;const chunks=[];try{while(size<524288){const {done,value}=await reader.read();if(done)break;const part=value.subarray(0,524288-size);chunks.push(part);size+=part.length}}finally{void reader.cancel().catch(()=>{})}if(currentUser?.id!==uid)return {};return await new Promise(resolve=>{const timeout=setTimeout(()=>resolve({}),3000);const finish=v=>{clearTimeout(timeout);resolve(v)};try{window.jsmediatags.read(new Blob(chunks),{onSuccess:r=>finish(r.tags||{}),onError:()=>finish({})})}catch{finish({})}})}catch{return {}}finally{clearTimeout(timer)}})();jobs.set(id,task);if(jobs.size>24)jobs.delete(jobs.keys().next().value);task.then(v=>{if(!Object.keys(v).length&&jobs.get(id)===task)jobs.delete(id)});return task}})();

// A one-time claim is server-authoritative; no media URL is persisted.
window.twOpenOnce=async(m,b)=>{
 const uid=currentUser?.id,version=sessionVersion,id=m.id,latest=messageMap.get(id)||m;
 if(!uid||twOnceViewer?.open||twOnceOpening.size||twOnceState(latest,uid)!=='Tap to open')return;
 twOnceOpening.add(id);b.disabled=true;b.textContent='Opening…';
 let url,dialog,claimed=false,terminal=false;
 try{
  await window.twOnceReady();
  if(version!==sessionVersion||currentUser?.id!==uid)return;
  const fresh=messageMap.get(id);
  if(!fresh||fresh.deleted_at||fresh.view_once_opened_at||twOnceExpired(fresh))return;
  const response=await twOnceRequest({id,version:2});
  if(!response.ok){
   if(response.status===410){terminal=true;throw Error('This view-once media is no longer available.');}
   if(response.status===401)throw Error('Session could not be verified. Try again.');
   if(response.status===403)throw Error('You cannot open this media.');
   throw Error('Could not open media. Please try again.');
  }
  claimed=true;
  if(version!==sessionVersion||currentUser?.id!==uid)return;
  const type=response.headers.get('Content-Type')||'';
  let blob,caption='';
  if(type.startsWith('multipart/form-data')){
   const form=await response.formData();blob=form.get('media');caption=String(form.get('caption')||'');
  }
  if(version!==sessionVersion||currentUser?.id!==uid||!messageMap.has(id)||messageMap.get(id).deleted_at)return;
  if(!(blob instanceof Blob)||!blob.size||!['image/jpeg','image/png','image/webp','video/mp4','video/webm'].includes(blob.type))throw Error('Media could not be displayed.');
  url=URL.createObjectURL(blob);
  dialog=document.createElement('dialog');dialog.className='tw331-view';dialog.dataset.messageId=id;dialog.setAttribute('aria-label','View-once media');
  const close=document.createElement('button');close.type='button';close.textContent='×';close.setAttribute('aria-label','Close view-once media');close.onclick=()=>dialog.close();
  const media=document.createElement(blob.type.startsWith('video/')?'video':'img');
  media.src=url;media.controls=blob.type.startsWith('video/');media.playsInline=true;media.alt='View-once photo';
  media.setAttribute('controlsList','nodownload noremoteplayback');media.disablePictureInPicture=true;media.draggable=false;media.oncontextmenu=e=>e.preventDefault();
  media.onerror=()=>{const notice=document.createElement('p');notice.className='tw333-caption';notice.textContent='This media could not be played by your browser.';media.replaceWith(notice)};
  dialog.append(close,media);
  if(caption){const p=document.createElement('p');p.className='tw333-caption';p.textContent=caption;dialog.append(p)}
  dialog.onclose=()=>{media.pause?.();media.removeAttribute('src');URL.revokeObjectURL(url);dialog.remove();if(twOnceViewer===dialog)twOnceViewer=null;void loadMessages()};
  document.body.append(dialog);dialog.showModal();twOnceViewer=dialog;
 }catch(e){
  if(!dialog?.open){if(url)URL.revokeObjectURL(url);dialog?.remove()}
  if(version===sessionVersion&&currentUser?.id===uid)$('chat-error').textContent=e.message||'Could not open media. Please try again.';
 }finally{
  twOnceOpening.delete(id);
  if(version===sessionVersion&&currentUser?.id===uid){
   if(claimed){const row=messageMap.get(id);if(row){tw323Changes.set(id,++tw323Revision);messageMap.set(id,{...row,content:null,view_once_opened_at:row.view_once_opened_at||new Date().toISOString()})}}
   if(terminal)await loadMessages();
   if(version!==sessionVersion||currentUser?.id!==uid)return;
   const row=messageMap.get(id)||m;
   for(const tile of $('messages').querySelectorAll('article[data-message-id="'+id+'"] .tw331-once')){const next=twOnceTile(row);tile.replaceWith(next)}
   twOnceRefresh();if(!terminal)void loadMessages();
  }
 }
};
window.addEventListener('pagehide',twOnceClose);
