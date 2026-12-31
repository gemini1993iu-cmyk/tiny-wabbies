const {test}=require('node:test'),assert=require('node:assert/strict');
const modules=Promise.all([import('../theatre-intelligence.js'),import('../theatre-audio.js'),import('../theatre-preview.js')]);
test('identifies release filenames, years and TV episode variants without guessing generic names',async()=>{
 const [{identify}]=await modules;
 assert.deepEqual(identify('The.Matrix.1999.1080p.BluRay.x264-GRP.mkv'),{title:'The Matrix',year:1999,season:null,episode:null});
 assert.deepEqual(identify('Friends_S01E02_720p.mp4'),{title:'Friends',year:null,season:1,episode:2});
 assert.deepEqual(identify('Example.Show.3x12.WEB-DL.mkv'),{title:'Example Show',year:null,season:3,episode:12});
 assert.equal(identify('1917.mp4').title,'1917');
 assert.equal(identify('Blade Runner 2049.mp4').title,'Blade Runner 2049');
 assert.equal(identify('video_001.mp4').title,'');
 assert.equal(identify('A%20Film%20(2024).mp4').year,2024);
});
test('OpenSubtitles file fingerprint is little endian, bounded to 128 KiB and wraps at 64 bits',async()=>{
 const [{movieHash}]=await modules;
 const b=new Uint8Array(131072);const v=new DataView(b.buffer);
 v.setBigUint64(0,1n,true);v.setBigUint64(65536,0xffffffffffffffffn,true);
 assert.equal(await movieHash(new Blob([b])),'0000000000020000');
 assert.equal(await movieHash(new Blob([new Uint8Array(20)])),null);
});
test('catalogue ranks correct year and refuses ambiguous movie/series or a series without episode',async()=>{
 const [{rankTitles,confidentTitle}]=await modules;
 const all=[{name:'A Film',year:'2020',type:'movie'},{name:'A Film',year:'1999',type:'movie'},{name:'A Film',year:'2021',type:'series'}];
 const one={title:'A Film',year:1999,episode:null};
 assert.equal(confidentTitle(rankTitles(all,one),one).year,'1999');
 const ambiguous={title:'A Film',year:null,episode:null};
 assert.equal(confidentTitle(rankTitles(all,ambiguous),ambiguous),null);
 const episode={title:'A Film',year:null,episode:2,season:1};
 assert.equal(confidentTitle(rankTitles(all,episode),episode).type,'series');
});
test('subtitle timing handles SRT, WebVTT overlaps, seek boundaries, ASS, markup and encodings',async()=>{
 const [{parseSubtitles,cueAt,decodeSubtitles}]=await modules;
 const s=parseSubtitles('1\r\n00:00:01,000 --> 00:00:03,500\r\n<i>Hello, Wabby!</i>\r\n\r\n2\r\n00:00:02,500 --> 00:00:04,000\r\nNext line');
 assert.equal(cueAt(s,.99),'');assert.equal(cueAt(s,1),'Hello, Wabby!');
 assert.equal(cueAt(s,2.8),'Hello, Wabby!\nNext line');assert.equal(cueAt(s,3.5),'Next line');assert.equal(cueAt(s,4),'');
 const vtt=parseSubtitles('WEBVTT\n\nNOTE fake\n00:00.000 --> 00:09.000\nnot a cue\n\n00:01.000 --> 00:02.000 align:center\nHi &amp; bye\n');
 assert.equal(cueAt(vtt,1.5),'Hi & bye');
 const ass=parseSubtitles('[Script Info]\n[Events]\nFormat: Layer, Start, End, Text\nDialogue: 0,0:00:01.20,0:00:03.00,First\\NSecond');
 assert.equal(cueAt(ass,2),'First\nSecond');assert.equal(decodeSubtitles(new Uint8Array([0x63,0x61,0x66,0xe9])),'café');
 assert.throws(()=>parseSubtitles('<html>error</html>'),/No readable/);
});
test('keyless provider protocol: title search, episode-specific lookup, hash, release matching and download',async()=>{
 const [{searchTitles,searchSubtitles,downloadTrack,cueAt}]=await modules;
 const old=global.fetch,calls=[];
 const movie={id:'tt1234567',name:'Example Show',releaseInfo:'2020',poster:'https://example.test/image.jpg'};
 global.fetch=async(url,opts)=>{
  calls.push([String(url),opts]);
  if(url.includes('/catalog/series/'))return Response.json({metas:[movie]});
  if(url.includes('/subtitles/series/'))return Response.json({subtitles:[
   {id:'a',url:'https://example.test/a.srt',lang:'eng',subtitleFileName:'A.WEB-DL.srt',releaseGroup:'Other',movieReleaseName:'WEB-DL'},
   {id:'b',url:'https://example.test/b.srt',lang:'eng',subtitleFileName:'B.1080p.BluRay-GRP.srt',releaseGroup:'GRP',movieReleaseName:'1080p.BluRay-GRP'},
   {id:'unsafe',url:'http://example.test/a',lang:'eng'}
  ]});
  if(url==='https://example.test/b.srt')return new Response('1\n00:00:01,000 --> 00:00:03,000\nSynthetic caption');
  throw Error('Unexpected URL '+url);
 };
 try{
  const hint={title:'Example Show',year:2020,season:2,episode:3};
  const results=await searchTitles(hint);
  const tracks=await searchSubtitles(results[0],hint,{hash:'0123456789abcdef',size:1234567,name:'Example.Show.S02E03.1080p.BluRay-GRP.mkv'});
  assert.equal(tracks.length,2);assert.equal(tracks[0].id,'b');
  assert.match(calls[1][0],/tt1234567:2:3\/videoHash=0123456789abcdef&videoSize=1234567\.json$/);
  assert.ok(calls.every(([url,opts])=>opts.credentials==='omit'&&opts.referrerPolicy==='no-referrer'));
  const cues=await downloadTrack(tracks[0]);assert.equal(cueAt(cues,2),'Synthetic caption');
  await assert.rejects(()=>searchSubtitles(results[0],{title:'Example Show'},{},undefined),/season and episode/);
 }finally{global.fetch=old}
});
test('spatial DSP positions orbit continuously and maintain dry signal with bounded wet blend',async()=>{
 const [, {speakerPosition,spatialMix}]=await modules;
 assert.deepEqual(spatialMix('stereo',1),{dry:1,wet:0});
 for(const mode of ['cinema','orbit']){
  const m=spatialMix(mode,1);assert.ok(m.dry===0&&m.wet===1);
 }
 assert.notDeepEqual(speakerPosition('orbit',1,0),speakerPosition('orbit',1,5));
 assert.deepEqual(speakerPosition('cinema',1,0),speakerPosition('cinema',1,5));
});
test('spatial audio graph routes only film audio, restores stream stereo and refuses non-CORS or YouTube',async()=>{
 const [, {createSpatialAudio}]=await modules;
 const saved={window:global.window,document:global.document,MediaStream:global.MediaStream};
 const modeButtons=['stereo','cinema','orbit'].map(mode=>({dataset:{mode},setAttribute(){}}));
 const control=()=>({dataset:{},value:'.75',classList:{toggle(){}},setAttribute(){},showModal(){},querySelectorAll(){return modeButtons}});
 const nodes=new Map();global.document={getElementById:id=>{if(!nodes.has(id))nodes.set(id,control());return nodes.get(id)}};
 const param=()=>({value:0,cancelScheduledValues(){},setTargetAtTime(v){this.value=v}});
 const audioNode=()=>({gain:param(),positionX:param(),positionY:param(),positionZ:param(),threshold:param(),ratio:param(),knee:param(),attack:param(),release:param(),connect(n){return n},disconnect(){}});
 const contexts=[];
 class AudioContext{
  constructor(){this.currentTime=0;this.state='running';this.destination=audioNode();contexts.push(this)}
  async resume(){} async close(){this.closed=true}
  createGain(){return audioNode()} createChannelSplitter(){return audioNode()} createDynamicsCompressor(){return audioNode()} createPanner(){return audioNode()}
  createMediaStreamSource(s){this.stream=s;return audioNode()}createMediaElementSource(v){this.element=v;return audioNode()}
 }
 global.window={AudioContext};global.MediaStream=class{constructor(tracks){this.tracks=tracks}};
 const video={muted:false,volume:1},track={kind:'audio'},info={video,track,guest:true,prepared:true,source:{type:'file'},screen:'one'};
 let player;
 try{
  const writes=[];player=createSpatialAudio({getInfo:()=>info,toast(){},save:async s=>writes.push(s),makeRenderer:async()=>({master:audioNode(),input:audioNode(),engine:'spectral',setMode(){},dispose(){}})});
  await player.sync(null,false);assert.equal(contexts.length,1);assert.deepEqual(contexts[0].stream.tracks,[track]);assert.equal(video.muted,true);
  player.volume(.4);assert.equal(video.volume,.4);
  assert.ok(modeButtons.every(b=>b.disabled));await modeButtons[0].onclick();assert.equal(writes.length,0);assert.equal(video.muted,true);
  await player.sync(null,true);await modeButtons[0].onclick();assert.equal(writes[0].mode,'stereo');assert.equal(video.muted,false);player.dispose();assert.equal(contexts[0].closed,true);
  Object.assign(info,{source:{type:'url'},guest:false,track:null,cors:false});await player.refresh();assert.equal(contexts.length,1);
  Object.assign(info,{source:{type:'youtube'},cors:true});await player.refresh();assert.equal(contexts.length,1);
  Object.assign(info,{source:{type:'url'},cors:true});await player.sync(null,true);assert.equal(contexts[1].element,video);assert.equal(video.volume,1);
  await modeButtons[0].onclick();assert.equal(contexts[1].closed,undefined);assert.equal(player.dispose(),true);assert.equal(video.volume,.4);
 }finally{player?.dispose();Object.assign(global,saved)}
});
test('preview clamps quantized thumbnails to film duration',async()=>{
 const [,,{previewTime}]=await modules;
 assert.equal(previewTime(3.1,20),4);assert.equal(previewTime(-4,20),0);assert.equal(previewTime(20,20),19.9);
});
test('guest preview asks active host for an isolated thumbnail and rejects stale responses',async()=>{
 const [,,{createPreviews}]=await modules;
 const old=global.document,handlers={},nodes=new Map(),sent=[];
 function make(){return {hidden:true,disabled:false,style:{},getBoundingClientRect:()=>({left:0,width:300}),addEventListener:(name,cb)=>handlers[name]=cb,removeAttribute(k){delete this[k]}}}
 global.document={getElementById:id=>{if(!nodes.has(id))nodes.set(id,make());return nodes.get(id)}};
 let p;
 try{
  p=createPreviews({getInfo:()=>({source:{type:'file'},guest:true,prepared:true,screen:'first',duration:100}),send:m=>sent.push(m),clock:t=>String(t)});
  handlers.pointermove({pointerType:'mouse',clientX:90});
  await new Promise(r=>setTimeout(r,180));
  assert.equal(sent.length,1);assert.equal(sent[0].previewRequest.t,30);
  const {token}=sent[0].previewRequest,image='data:image/jpeg;base64,AAAA';
  p.packet({previewResponse:{screen:'old',token,t:30,image}});assert.equal(nodes.get('previewImage').hidden,true);
  p.packet({previewResponse:{screen:'first',token,t:30,image}});assert.equal(nodes.get('previewImage').src,image);assert.equal(nodes.get('previewImage').hidden,false);
  p.reset();assert.equal(nodes.get('seekPreview').hidden,true);
  p.packet({previewResponse:{screen:'first',token,t:30,image}});assert.equal(nodes.get('seekPreview').hidden,true);
 }finally{p?.reset();global.document=old}
});
