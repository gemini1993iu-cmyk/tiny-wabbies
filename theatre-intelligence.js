// Keyless metadata + subtitle client. Only lookup hints (title, episode, hash) leave the device.
const CATALOG='https://v3-cinemeta.strem.io', SUBS='https://opensubtitles-v3.strem.io';
const MAX_SUB=2*1024*1024;
const clean=s=>String(s||'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
export function identify(name=''){
 let raw=String(name).slice(0,250);
 try{raw=decodeURIComponent(raw)}catch{}
 raw=raw.replace(/\.(mp4|mkv|webm|avi|mov|m4v|wmv|ts|mpeg|mpg)$/i,'').replace(/^(?:\[[^\]]{1,40}\]\s*)+/,'');
 const episode=raw.match(/(?:^|[^a-z\d])(?:S(\d{1,3})[ ._-]*E(\d{1,4})|(\d{1,3})x(\d{1,4}))(?=$|[^a-z\d])/i);
 const season=episode?Number(episode[1]||episode[3]):null, ep=episode?Number(episode[2]||episode[4]):null;
 let before=episode?raw.slice(0,episode.index):raw;
 const tag=before.search(/(?:[ ._\-\[(])(?:2160p|1080p|720p|480p|4k|bluray|blu-ray|web[ ._-]?(?:dl|rip)|hdtv|x26[45]|h[ .]?26[45]|hevc|av1|remux|dvdrip|hdr10|aac|proper|repack)(?:\b|[._])/i);
 if(tag>0)before=before.slice(0,tag);
 const years=[...before.matchAll(/(?:^|[ ._\-([])((?:19|20)\d{2})(?=$|[ ._\-)\]])/g)];
 const y=years.at(-1);let year=null;
 if(y&&y.index>0&&Number(y[1])<=new Date().getFullYear()+1){year=Number(y[1]);before=before.slice(0,y.index)}
 const title=before.replace(/[._]+/g,' ').replace(/[\[\]()]+/g,' ').replace(/\s+/g,' ').replace(/[-\s]+$/,'').trim();
 const generic=/^(?:video|movie|film|clip|download|watch|youtube|stream|index|playback|file)(?:[ _-]*\d+)?$/i.test(title)||/^[a-f\d]{12,}$/i.test(title)||/^\d{6,}$/.test(title)||/^https?:/i.test(title);
 return {title:generic?'':title,year,season,episode:ep};
}
export async function movieHash(file){
 if(!file||file.size<131072)return null;
 const [first,last]=await Promise.all([file.slice(0,65536).arrayBuffer(),file.slice(-65536).arrayBuffer()]);
 let sum=BigInt(file.size);
 for(const block of [first,last]){
  const view=new DataView(block);
  for(let i=0;i<65536;i+=8)sum=BigInt.asUintN(64,sum+view.getBigUint64(i,true));
 }
 return sum.toString(16).padStart(16,'0');
}
function safeURL(raw){try{const u=new URL(raw);return u.protocol==='https:'&&!u.username&&!u.password?u.href:''}catch{return ''}}
function safeMeta(m,type){
 if(!/^tt\d{5,12}$/.test(m?.id||m?.imdb_id||'')||!m.name)return null;
 return {id:m.id||m.imdb_id,type,name:String(m.name).slice(0,180),year:String(m.releaseInfo||m.year||'').slice(0,30),poster:safeURL(m.poster),background:safeURL(m.background),description:String(m.description||'').slice(0,1400),rating:String(m.imdbRating||'').slice(0,8)};
}
async function get(url,signal){
 const response=await fetch(url,{signal:signal?AbortSignal.any([signal,AbortSignal.timeout(12000)]):AbortSignal.timeout(12000),credentials:'omit',referrerPolicy:'no-referrer'});
 if(!response.ok){const err=Error('Provider returned '+response.status+(response.status===429?'. Try again later.':'. Try again.'));err.status=response.status;throw err;}
 return response;
}
export function rankTitles(items,hint){
 const target=clean(hint.title);
 return items.map(m=>{
  const exact=clean(m.name)===target, yearMatch=hint.year&&String(m.year).slice(0,4)===String(hint.year);
  const wrongYear=hint.year&&/^\d{4}/.test(m.year)&&!yearMatch;
  const score=(exact?100:clean(m.name).includes(target)?40:0)+(yearMatch?40:wrongYear?-55:0)+(hint.episode!=null&&m.type==='series'?20:0);
  return {...m,exact,yearMatch:!!yearMatch,wrongYear:!!wrongYear,score};
 }).sort((a,b)=>b.score-a.score);
}
export function confidentTitle(items,hint){
 const exact=items.filter(m=>m.exact&&!m.wrongYear&&(hint.episode!=null?m.type==='series':true));
 const matches=hint.year?exact.filter(m=>m.yearMatch):exact;
 return matches.length===1&&(hint.episode!=null||matches[0].type==='movie')?matches[0]:null;
}
export async function searchTitles(hint,signal){
 if(!hint.title||hint.title.length<2)return [];
 const types=hint.episode!=null?['series']:['movie','series'];
 const rs=await Promise.allSettled(types.map(async type=>{
  const id=hint.title.match(/^tt\d{5,12}$/i);
  if(id){const x=await (await get(CATALOG+'/meta/'+type+'/'+id[0].toLowerCase()+'.json',signal)).json();return [safeMeta(x.meta,type)].filter(Boolean)}
  const data=await (await get(CATALOG+'/catalog/'+type+'/top/search='+encodeURIComponent(hint.title)+'.json',signal)).json();
  return (Array.isArray(data.metas)?data.metas:[]).slice(0,30).map(m=>safeMeta(m,type)).filter(Boolean);
 }));
 if(signal?.aborted)throw signal.reason;
 const items=rs.flatMap(x=>x.status==='fulfilled'?x.value:[]);
 if(!items.length&&/^tt\d{5,12}$/i.test(hint.title)){
  const id=hint.title.toLowerCase();
  // An explicit IMDb ID can be used even when the catalogue lacks artwork or metadata.
  return [{id,type:hint.episode!=null?'series':'movie',name:'IMDb '+id,year:'',description:'',poster:'',rating:'',exact:false}];
 }
 if(rs.every(x=>x.status==='rejected'))throw Error('Movie catalogue unavailable. Try again or import subtitles.');
 return rankTitles(items,hint).slice(0,15);
}
export async function detail(meta,signal){
 const data=await(await get(CATALOG+'/meta/'+meta.type+'/'+meta.id+'.json',signal)).json();
 return safeMeta(data.meta,meta.type)||meta;
}
const languages={eng:'English',afr:'Afrikaans',zul:'Zulu',xho:'Xhosa',sot:'Sesotho',tsn:'Setswana',spa:'Spanish',fra:'French',fre:'French',por:'Portuguese',pob:'Portuguese (Brazil)',ara:'Arabic',hin:'Hindi',kor:'Korean',jpn:'Japanese',chi:'Chinese',zho:'Chinese',deu:'German',ger:'German',ita:'Italian',rus:'Russian',tur:'Turkish',nld:'Dutch',dut:'Dutch',swa:'Swahili',ind:'Indonesian',tha:'Thai',vie:'Vietnamese'};
const aliases={en:'eng',af:'afr',zu:'zul',xh:'xho',st:'sot',tn:'tsn',es:'spa',fr:'fra',fre:'fra',pt:'por','pt-br':'pob',ar:'ara',hi:'hin',ko:'kor',ja:'jpn',zh:'zho',chi:'zho',de:'deu',ger:'deu',it:'ita',ru:'rus',tr:'tur',nl:'nld',dut:'nld',sw:'swa',id:'ind',th:'tha',vi:'vie'};
const langCode=x=>aliases[String(x).toLowerCase()]||String(x||'und').toLowerCase();
export function languageName(x){
 const code=langCode(x);if(languages[code])return languages[code];
 try{return new Intl.DisplayNames(['en'],{type:'language',fallback:'none'}).of(code)||code}catch{return String(x||'Unknown')}
}
export function rankTracks(items,source){
 const name=clean(source?.name),words=new Set(name.split(' '));
 const ranked=items.map((t,index)=>{
  const group=clean(t.group),release=clean(t.release),tokens=release.split(' ').filter(x=>x.length>1);
  const score=(group&&name.endsWith(' '+group)?18:group&&words.has(group)?10:0)+tokens.filter(x=>words.has(x)).length*3;
  return {...t,score,index};
 });
 return ranked.sort((a,b)=>b.score-a.score||a.index-b.index);
}
export async function searchSubtitles(meta,hint,source,signal){
 if(meta.type==='series'&&(!Number.isInteger(hint.season)||!Number.isInteger(hint.episode)||hint.episode<1))throw Error('Enter the season and episode to find matching subtitles.');
 const id=meta.id+(meta.type==='series'?':'+hint.season+':'+hint.episode:'');
 const base=SUBS+'/subtitles/'+meta.type+'/'+id;
 const args=new URLSearchParams();
 if(/^[a-f0-9]{16}$/.test(source?.hash||''))args.set('videoHash',source.hash);
 if(Number.isSafeInteger(source?.size)&&source.size>0)args.set('videoSize',String(source.size));
 // Do not transmit direct URLs or arbitrary names. The hash and size are enough release hints.
 let data,usedHints=!!args.size;
 try{data=await(await get(base+(usedHints?'/'+args.toString():'')+'.json',signal)).json()}
 catch(e){if(signal?.aborted||!usedHints||[403,429].includes(e.status))throw e;usedHints=false;data=await(await get(base+'.json',signal)).json()}
 if(usedHints&&!data.subtitles?.length)data=await(await get(base+'.json',signal)).json();
 const seen=new Set();
 const items=(Array.isArray(data.subtitles)?data.subtitles:[]).slice(0,400).map((s,i)=>({id:String(s.id||i),url:safeURL(s.url),lang:langCode(s.lang),label:String(s.label||s.subtitleFileName||s.movieReleaseName||'').slice(0,200),release:String(s.movieReleaseName||'').slice(0,160),group:String(s.releaseGroup||'').slice(0,60),fps:Number(s.fpsMilli)||null})).filter(s=>s.url&&!seen.has(s.url)&&seen.add(s.url));
 return rankTracks(items,source);
}
async function readBytes(response){
 if(Number(response.headers.get('content-length'))>MAX_SUB)throw Error('Subtitle file is too large.');
 if(!response.body){const b=await response.arrayBuffer();if(b.byteLength>MAX_SUB)throw Error('Subtitle file is too large.');return new Uint8Array(b)}
 const reader=response.body.getReader(),parts=[];let total=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>MAX_SUB)throw Error('Subtitle file is too large.');parts.push(value)}}
 finally{await reader.cancel().catch(()=>{})}
 const bytes=new Uint8Array(total);let offset=0;for(const part of parts){bytes.set(part,offset);offset+=part.length}return bytes;
}
export function decodeSubtitles(bytes){
 const b=bytes instanceof Uint8Array?bytes:new Uint8Array(bytes);
 if(b[0]===255&&b[1]===254)return new TextDecoder('utf-16le').decode(b);
 if(b[0]===254&&b[1]===255)return new TextDecoder('utf-16be').decode(b);
 try{return new TextDecoder('utf-8',{fatal:true}).decode(b)}catch{return new TextDecoder('windows-1252').decode(b)}
}
export async function downloadTrack(track,signal){
 const url=safeURL(track.url);if(!url)throw Error('Unsupported subtitle URL.');
 const response=await get(url,signal);
 return parseSubtitles(decodeSubtitles(await readBytes(response)));
}
const timed=/^\s*((?:\d{1,3}:)?\d{1,2}:\d{2}[,.]\d{2,3})\s*-->\s*((?:\d{1,3}:)?\d{1,2}:\d{2}[,.]\d{2,3})(?:\s.*)?$/;
const seconds=s=>s.replace(',','.').split(':').reduce((n,p)=>n*60+Number(p),0);
const plain=s=>s.replace(/<[^>]*>/g,'').replace(/\{\\[^}]*\}/g,'').replace(/\\[Nn]/g,'\n').replace(/&(?:amp|lt|gt|nbsp|quot|apos);/g,x=>({'&amp;':'&','&lt;':'<','&gt;':'>','&nbsp;':' ','&quot;':'"','&apos;':"'"})[x]).trim();
export function parseSubtitles(text){
 const lines=String(text).replace(/^\ufeff/,'').replace(/\r\n?/g,'\n').split('\n'),cues=[];
 function add(start,end,text){text=plain(text);if(Number.isFinite(start)&&end>start&&start>=0&&end<604800&&text)cues.push({start,end,text:text.slice(0,1200)})}
 if(/^\s*\[Script Info\]/i.test(lines.join('\n').slice(0,100))){
  let fields=[];
  for(const l of lines){if(/^Format:/i.test(l))fields=l.slice(7).split(',').map(x=>x.trim().toLowerCase());if(/^Dialogue:/i.test(l)&&fields.includes('start')&&fields.includes('end')&&fields.at(-1)==='text'){
   const a=l.slice(9).split(',');add(seconds(a[fields.indexOf('start')]),seconds(a[fields.indexOf('end')]),a.slice(fields.length-1).join(','));
  }}
 }else{
  for(let i=0;i<lines.length;i++){
   if(/^(NOTE(?:\s|$)|STYLE\s*$|REGION\s*$)/.test(lines[i])){while(i+1<lines.length&&lines[i+1].trim())i++;continue}
   const match=lines[i].match(timed);if(!match)continue;
   const body=[];let j=i+1;
   while(j<lines.length&&lines[j].trim()&&!timed.test(lines[j])){if(/^\d+$/.test(lines[j].trim())&&timed.test(lines[j+1]||''))break;body.push(lines[j++])}
   add(seconds(match[1]),seconds(match[2]),body.join('\n'));i=j-1;
  }
 }
 if(!cues.length)throw Error('No readable timed captions found. Use SRT, WebVTT or ASS.');
 if(cues.length>50000)throw Error('Subtitle file has too many cues.');
 cues.sort((a,b)=>a.start-b.start||a.end-b.end);
 let max=0;return cues.map(c=>({...c,maxEnd:max=Math.max(max,c.end)}));
}
export function cueAt(cues,time){
 let lo=0,hi=cues.length;
 while(lo<hi){const mid=(lo+hi)>>1;if(cues[mid].start<=time)lo=mid+1;else hi=mid}
 const active=[];
 for(let i=lo-1;i>=0&&cues[i].maxEnd>time;i--)if(cues[i].end>time)active.unshift(cues[i].text);
 return active.join('\n');
}
function preference(key,fallback){try{return localStorage.getItem('wabby-theatre-'+key)??fallback}catch{return fallback}}
function save(key,value){try{localStorage.setItem('wabby-theatre-'+key,value)}catch{}}
export function createIntelligence({position,video,toast,canShow,onMeta}){
 const $=id=>document.getElementById(id),panel=$('ccPanel'),status=$('ccStatus'),results=$('ccResults'),tracks=$('ccTracks'),output=$('subtitles'),select=$('ccLang');
 let screen,source,hint,meta,available=[],loaded=[],active=false,shift=0,request,epoch=0,metaEpoch=0,manual=false,lastText='',auto=preference('auto-cc','on')==='on';
 const lang=preference('cc-lang','eng');
 for(const code of ['eng','afr','zul','xho','sot','tsn','spa','fra','por','pob','ara','hin','kor','jpn','zho','deu','ita','rus','tur','nld','swa','ind','tha','vie','all']){
  const o=document.createElement('option');o.value=code;o.textContent=code==='all'?'All languages':languageName(code);select.append(o);
 }
 select.value=lang; if(!select.value)select.value='eng';
 $('ccAuto').checked=auto;
 function setStatus(text){status.textContent=text}
 function state(){ $('cc').classList.toggle('active',active);$('cc').setAttribute('aria-pressed',String(active));$('ccToggle').textContent=active?'Turn subtitles off':'Turn subtitles on';$('ccToggle').disabled=!loaded.length; }
 function stopRequest(){request?.abort();request=new AbortController();epoch++;return {signal:request.signal,token:epoch}}
 function current(token){return token===epoch&&!!screen}
 function currentHint(){const query=$('ccQuery').value.trim(),parsed=identify(query);if(parsed.episode==null&&!/\(\d{4}\)$/.test(query)&&!/[._]/.test(query)) {parsed.title=query;parsed.year=null;}const s=$('ccSeason').value,e=$('ccEpisode').value;return {...parsed,season:s===''?parsed.season:Number(s),episode:e===''?parsed.episode:Number(e)}}
 function setHint(h){hint=h;$('ccQuery').value=h.title+(h.year?' ('+h.year+')':'');$('ccSeason').value=h.season??'';$('ccEpisode').value=h.episode??''}
 function setMeta(m){
  meta=m;onMeta(m,hint);const token=++metaEpoch;
  if(!m)return;
  detail(m).then(d=>{if(token===metaEpoch&&meta?.id===d.id){meta=d;onMeta(d,hint)}}).catch(()=>{});
 }
 function showTracks(){
  tracks.replaceChildren();
  const filtered=available.filter(t=>select.value==='all'||t.lang===select.value);
  if(!filtered.length){if(available.length)setStatus('No subtitles in this language. Choose another language or All languages.');return}
  filtered.slice(0,24).forEach((t,i)=>{
   const b=document.createElement('button');b.type='button';b.className='track-result';b.textContent=languageName(t.lang)+' · '+(t.label||'Track '+(i+1));b.onclick=()=>load(t);tracks.append(b);
  });
 }
 async function load(track,token=null){
  const job=token===null?stopRequest():{token,signal:request.signal};
  setStatus('Retrieving '+languageName(track.lang)+' subtitles…');
  try{const cues=await downloadTrack(track,job.signal);if(!current(job.token))return;loaded=cues;active=true;shift=0;$('ccDelay').value='0';state();setStatus(languageName(track.lang)+' subtitles ready · '+cues.length+' cues · adjust timing if needed');render();return true; }
  catch(e){if(current(job.token)&&!job.signal.aborted)setStatus('Could not retrieve this subtitle. '+(e instanceof TypeError?'The provider or network is unavailable.':e.message||'')+' Try another track or import a file.');if([403,429].includes(e.status))return true;}
 }
 async function choose(m,autoLoad=false){
  const job=stopRequest();available=[];tracks.replaceChildren();setMeta(m);setStatus('Finding subtitles for '+m.name+'…');
  try{
   const found=await searchSubtitles(m,hint,source,job.signal);if(!current(job.token))return;available=found;
   for(const code of new Set(available.map(t=>t.lang))){if(!Array.from(select.options).some(o=>o.value===code)){const o=document.createElement('option');o.value=code;o.textContent=languageName(code);select.insertBefore(o,select.lastElementChild)}}
   setStatus(available.length?'Choose a matching subtitle track.':'No subtitle tracks found. Try a different title, episode or import.');
   showTracks();
   const matches=available.filter(t=>t.lang===select.value);
   if(autoLoad&&auto&&matches.length){for(const track of matches.slice(0,2)){if(!current(job.token)||await load(track,job.token))break}}
  }catch(e){if(current(job.token)&&!job.signal.aborted)setStatus(e.message||'Subtitle search failed.')}
 }
 async function find(automatic=false){
  const job=stopRequest();hint=automatic?hint:currentHint();metaEpoch++;results.replaceChildren();tracks.replaceChildren();available=[];
  if(!hint.title){setStatus('Enter a movie or series title, or import a subtitle file.');return}
  setStatus('Identifying '+hint.title+'…');
  try{
   const items=await searchTitles(hint,job.signal);if(!current(job.token))return;
   if(!items.length){setStatus('No title found. Try a shorter search or IMDb ID.');return}
   for(const m of items){
    const b=document.createElement('button');b.type='button';b.className='movie-result';
    if(m.poster){const img=document.createElement('img');img.src=m.poster;img.alt='';img.loading='lazy';img.referrerPolicy='no-referrer';b.append(img)}
    const label=document.createElement('span');label.textContent=m.name+' · '+[m.year,m.type==='series'?'Series':'Film'].filter(Boolean).join(' · ');b.append(label);
    b.onclick=()=>{manual=true;hint=currentHint();choose(m,false)};results.append(b);
   }
   const match=confidentTitle(items,hint);
   if(automatic&&match){await choose(match,auto);return}
   setStatus('Select the correct title'+(hint.episode==null?' (enter season and episode for a series).':'.'));
  }catch(e){if(current(job.token)&&!job.signal.aborted)setStatus(e.message||'Search unavailable.')}
 }
 function render(){
  const text=active&&canShow()?cueAt(loaded,position()-shift):'';
  if(text!==lastText){lastText=text;output.textContent=text;output.hidden=!text}
 }
 $('cc').onclick=()=>{if(screen&&!panel.open)panel.showModal()};
 $('ccForm').onsubmit=e=>{e.preventDefault();manual=true;find(false)};
 $('ccAuto').onchange=()=>{auto=$('ccAuto').checked;save('auto-cc',auto?'on':'off');if(auto&&screen&&!manual&&!loaded.length)find(true);else if(!auto&&!manual){request?.abort();epoch++;setStatus('Automatic lookup is off. Search or import subtitles when needed.')}};
 select.onchange=()=>{save('cc-lang',select.value);if(available.length){setStatus('Choose a subtitle track.');showTracks()}};
 $('ccToggle').onclick=()=>{active=!active;state();render()};
 $('ccDelay').oninput=()=>{shift=Math.max(-120,Math.min(120,Number($('ccDelay').value)||0));render()};
 $('ccImport').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f||!screen)return;manual=true;const job=stopRequest();
  try{if(f.size>MAX_SUB)throw Error('Subtitle file is too large (2 MB max).');const cues=parseSubtitles(decodeSubtitles(await f.arrayBuffer()));if(!current(job.token))return;loaded=cues;active=true;shift=0;$('ccDelay').value='0';state();setStatus(f.name+' · '+cues.length+' cues');render()}
  catch(e){if(current(job.token))setStatus(e.message)}
 };
 function reset(){
  request?.abort();epoch++;metaEpoch++;screen=null;source=null;hint=null;meta=null;loaded=[];available=[];active=false;manual=false;shift=0;results.replaceChildren();tracks.replaceChildren();$('ccDelay').value='0';setStatus('Choose a video first.');output.hidden=true;output.textContent='';lastText='';state();panel.close();onMeta(null,null);
 }
 function sourceChanged(id,src){reset();screen=id;source=src;if(!src)return;setHint(identify(src.name));if(src.type==='youtube'){setStatus('YouTube: use its own CC button or search by title.');return} if(auto&&hint.title)find(true);else setStatus('Search for the title or import a subtitle file.')}
 function youtubeTitle(title){if(!screen||source?.type!=='youtube'||manual||!title||title==='YouTube')return;const h=identify(title);if(!h.title)return;setHint(h);if(auto)find(true)}
 // Separate clock supports remote WebRTC (room timeline) and YouTube (player time).
 const timer=setInterval(render,100);
 return {sourceChanged,youtubeTitle,reset,render,dispose(){clearInterval(timer);reset()}};
}
