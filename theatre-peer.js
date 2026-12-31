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
  async function replace(i,track) {
    tracks[i]=track;
    const sender=slots[i]?.sender;
    if(sender && sender.track!==track) await sender.replaceTrack(track);
    if(i===1) await tune();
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
      if(p.connectionState==='connected'){clearTimeout(timer);attempts=0}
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
      await p.setLocalDescription(await p.createOffer());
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
      await p.setLocalDescription(await p.createAnswer());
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
