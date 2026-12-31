// Only the film audio m-section opts into full-band stereo Opus. Voice retains browser defaults.
export function filmStereoSdp(sdp){
 const newline=sdp.includes('\r\n')?'\r\n':'\n',parts=sdp.split(/(?=^m=)/m);let audio=0;
 return parts.map(part=>{
  if(!part.startsWith('m=audio ')||++audio!==2)return part;
  const match=part.match(/^a=rtpmap:(\d+) opus\/48000\/2\s*$/im);if(!match)return part;
  const pt=match[1],lines=part.split(newline),i=lines.findIndex(l=>l.startsWith('a=fmtp:'+pt+' '));
  const entries=new Map((i<0?'':lines[i].slice(('a=fmtp:'+pt+' ').length)).split(';').map(x=>x.trim()).filter(Boolean).map(x=>{const k=x.indexOf('=');return k<0?[x,'']:[x.slice(0,k),x.slice(k+1)]}));
  for(const [k,v] of Object.entries({stereo:1,'sprop-stereo':1,maxaveragebitrate:192000,maxplaybackrate:48000,usedtx:0,useinbandfec:1}))entries.set(k,String(v));
  const line='a=fmtp:'+pt+' '+[...entries].map(([k,v])=>v?k+'='+v:k).join(';');
  if(i>=0)lines[i]=line;else lines.splice(lines.findIndex(l=>l.startsWith('a=rtpmap:'+pt+' '))+1,0,line);
  return lines.join(newline);
 }).join('');
}
async function localFilmDescription(p,desc){
 try{await p.setLocalDescription({type:desc.type,sdp:filmStereoSdp(desc.sdp)})}
 catch(e){await p.setLocalDescription(desc)}
}
// The first audio channel is conversation. The other two tracks are the film.
// Reserve all three up front to avoid renegotiation when someone mutes or changes films.
export function createPeer({servers, send, receive, state, leader}) {
  let pc, epoch, slots=[], pending=[], timer, lastStats, attempts=0, chain=Promise.resolve();
  const tracks=[null,null,null];
  let level=1, clearSamples=0;
  const limits=[450000,1400000,3400000];
  async function tune() {
    const sender=slots[1]?.sender;
    if(!sender?.track) return;
    const params=sender.getParameters();
    if(!params.encodings?.length) return;
    Object.assign(params.encodings[0],{maxBitrate:limits[level],scaleResolutionDownBy:[2.5,1.5,1][level]});
    await sender.setParameters(params).catch(()=>{});
  }
  async function tuneFilmAudio(){
    const sender=slots[2]?.sender;if(!sender?.track)return;
    try{const params=sender.getParameters();if(params.encodings?.length){params.encodings[0].maxBitrate=192000;await sender.setParameters(params)}}catch{}
  }
  async function replace(i,track) {
    tracks[i]=track;
    const sender=slots[i]?.sender;
    if(sender && sender.track!==track) await sender.replaceTrack(track);
    if(i===1) await tune();
    if(i===2) await tuneFilmAudio();
  }
  function close() {
    clearTimeout(timer);
    const old=pc; pc=null; slots=[]; epoch=null; pending=[]; lastStats=null;
    old?.close();
    state('offline');
  }
  function retry() {
    clearTimeout(timer);
    timer=setTimeout(()=>leader?start():send({reset:true}),Math.min(12000,1800+attempts*1000));
  }
  function build(id) {
    close();
    epoch=id;
    const p=pc=new RTCPeerConnection({iceServers:servers});
    state('connecting');
    p.onicecandidate=e=>{if(p===pc&&e.candidate) send({id,ice:e.candidate.toJSON()})};
    p.onconnectionstatechange=()=>{
      if(pc!==p) return;
      state(p.connectionState);
      if(p.connectionState==='connected'){clearTimeout(timer);attempts=0;tuneFilmAudio()}
      if(['disconnected','failed'].includes(p.connectionState)) retry();
    };
    p.ontrack=e=>{
      if(p!==pc) return;
      const index=p.getTransceivers().indexOf(e.transceiver);
      receive(index,e.track);
    };
    timer=setTimeout(()=>{if(p===pc&&p.connectionState!=='connected')retry()},14000);
    return p;
  }
  async function prepare(p) {
    if(p!==pc)return;
    slots=p.getTransceivers();
    await Promise.all(slots.map((slot,i)=>{
      slot.direction='sendrecv';
      return replace(i,tracks[i]);
    }));
  }
  async function start() {
    if(!leader) return send({reset:true});
    attempts++;
    const id=crypto.randomUUID(),p=build(id);
    try {
      for(const kind of ['audio','video','audio'])p.addTransceiver(kind,{direction:'sendrecv'});
      await prepare(p);
      await localFilmDescription(p,await p.createOffer());
      if(pc===p) send({id,description:p.localDescription.toJSON()});
    } catch { if(pc===p)retry() }
  }
  async function accept({id,description,ice,reset}) {
    if(reset){if(leader) await start();return}
    if(ice) {
      if(id===epoch&&pc?.remoteDescription) await pc.addIceCandidate(ice);
      else pending=[...pending.slice(-63),{id,ice}];
      return;
    }
    if(!description) return;
    const offer=description.type==='offer';
    if(leader===offer||(!offer&&id!==epoch)) return;
    const queued=pending.filter(x=>x.id===id);
    const p=offer?build(id):pc;
    if(!p) return;
    await p.setRemoteDescription(description);
    if(pc!==p) return;
    pending=[];
    for(const item of queued)await p.addIceCandidate(item.ice).catch(()=>{});
    if(offer){
      await prepare(p);
      await localFilmDescription(p,await p.createAnswer());
      if(pc===p)send({id,description:p.localDescription.toJSON()});
    }
  }
  async function quality() {
    if(pc?.connectionState!=='connected')return '';
    const stats=await pc.getStats();
    let rtt=0,loss=0;
    stats.forEach(s=>{
      if(s.type==='candidate-pair'&&s.state==='succeeded'&&s.nominated)rtt=Math.round((s.currentRoundTripTime||0)*1000);
      if(s.type==='remote-inbound-rtp'&&s.kind==='video'){
        if(lastStats&&s.ssrc===lastStats.ssrc)loss=Math.max(0,s.packetsLost-lastStats.packetsLost);
        lastStats=s;
      }
    });
    const old=level;
    if(loss>5||rtt>450){level=Math.max(0,level-1);clearSamples=0}
    else if(loss<2&&rtt<220&&++clearSamples>=3){level=Math.min(2,level+1);clearSamples=0}
    if(level!==old)await tune();
    return [rtt?rtt+' ms':'Connected',tracks[1]?['Data saver','Balanced','High'][level]:''].filter(Boolean).join(' · ');
  }
  return {start,close,replace,quality,accept:msg=>{chain=chain.then(()=>accept(msg)).catch(retry)}};
}
