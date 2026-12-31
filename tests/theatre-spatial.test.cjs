const {test}=require('node:test'),assert=require('node:assert/strict');
const core=import('../theatre-spatial-dsp.js');
async function render(channels,rate=48000){
 const {SpatialField,FFT_SIZE}=await core,n=channels[0].length,field=new SpatialField(rate);
 const out=Array.from({length:8},(_,i)=>Array.from({length:i===7?2:1},()=>new Float32Array(n+FFT_SIZE)));
 for(let p=0;p<n+FFT_SIZE;p+=128){
  const input=channels.map(ch=>{const a=new Float32Array(128);a.set(ch.subarray(p,p+128));return a});
  const block=out.map(b=>b.map(()=>new Float32Array(128)));
  field.process(input,block);for(let k=0;k<8;k++)for(let c=0;c<block[k].length;c++)out[k][c].set(block[k][c].subarray(0,Math.min(128,n+FFT_SIZE-p)),p);
 }
 return out;
}
const sine=(f,a=1,n=24064,rate=48000)=>Float32Array.from({length:n},(_,i)=>a*Math.sin(2*Math.PI*f*i/rate));
const rms=(b,start=8192)=>Math.sqrt(b.subarray(start).reduce((s,v)=>s+v*v,0)/(b.length-start));
const mono=o=>o.map(b=>b[0]);
test('spectral decomposition reconstructs the original stereo sample for sample, including impulses and tiny signals',async()=>{
 const {FFT_SIZE}=await core,n=24064,l=sine(55,.14,n),r=sine(55,.14,n);
 for(let i=0;i<n;i++){l[i]+=.16*Math.sin(i*.101)+.00002*Math.sin(i*.39);r[i]+=.12*Math.sin(i*.073)-.00002*Math.sin(i*.39)}
 l[6000]+=.7;r[6000]-=.21;const o=await render([l,r]);let max=0;
 for(let i=0;i<n;i++){const p=i+FFT_SIZE,c=o[0][0][p]*Math.SQRT1_2;
  max=Math.max(max,Math.abs(l[i]-c-o[1][0][p]-o[3][0][p]-o[5][0][p]),Math.abs(r[i]-c-o[2][0][p]-o[4][0][p]-o[6][0][p]));
  assert.equal(o[7][0][p],l[i]);assert.equal(o[7][1][p],r[i]);
 }
 assert.ok(max<2e-7,'reconstruction error '+max);
});
test('sub-bass, coherent center, hard-panned details and opposed quiet ambience reach their intended stems',async()=>{
 const b=sine(47,.14),c=sine(1125,.16),side=sine(2062.5,.00008),zero=new Float32Array(b.length);
 let o=mono(await render([b,b]));assert.ok(rms(o[5])>rms(b)*.88);assert.ok(rms(o[6])>rms(b)*.88);
 o=mono(await render([c,c]));assert.ok(rms(o[0])>rms(c)*1.2);assert.ok(rms(o[3])<rms(c)*.04);
 o=mono(await render([c,zero]));assert.ok(rms(o[1])>rms(c)*.9);assert.ok(rms(o[0])<1e-7);assert.ok(rms(o[2])<1e-7);
 o=mono(await render([side,Float32Array.from(side,v=>-v)]));assert.ok(rms(o[3])>rms(side)*.8);assert.ok(rms(o[4])>rms(side)*.8);assert.ok(rms(o[0])<1e-10);
 o=mono(await render([zero,zero]));assert.ok(o.every(b=>b.every(v=>v===0)));
});
test('quiet distinct-frequency ambience survives a much louder centered mix; mono stays centered',async()=>{
 const c=sine(750,.4),a=sine(2250,.00008),l=Float32Array.from(c,(v,i)=>v+a[i]),r=Float32Array.from(c,(v,i)=>v-a[i]);
 const o=mono(await render([l,r])),energy=rms(o[3]);assert.ok(energy>0.000015,'quiet ambience RMS '+energy);
 const m=mono(await render([c]));assert.ok(rms(m[0])>rms(c));assert.ok(rms(m[3])<.01);
});
test('native 5.1 keeps its actual center, surrounds and LFE channels separate',async()=>{
 const {FFT_SIZE}=await core,channels=[sine(300,.1),sine(400,.2),sine(500,.3),sine(50,.4),sine(800,.05),sine(900,.06)];
 const o=mono(await render(channels)),map=[2,0,1,4,5,3,3];
 for(let j=0;j<7;j++)for(let k=0;k<channels[0].length;k+=77)assert.ok(Math.abs(o[j][k+FFT_SIZE]-channels[map[j]][k]*(j>=5?Math.SQRT1_2:1))<1e-7);
});
test('film-only SDP stereo Opus configuration never changes the voice section',async()=>{
 const {filmStereoSdp}=await import('../theatre-peer.js');
 const voice='m=audio 9 UDP/TLS/RTP/SAVPF 111\r\na=rtpmap:111 opus/48000/2\r\na=fmtp:111 minptime=10;useinbandfec=1\r\n';
 const video='m=video 9 UDP/TLS/RTP/SAVPF 96\r\na=rtpmap:96 VP8/90000\r\n';
 const film='m=audio 9 UDP/TLS/RTP/SAVPF 109\r\na=rtpmap:109 opus/48000/2\r\na=fmtp:109 minptime=10;stereo=0\r\n';
 const input='v=0\r\n'+voice+video+film,s=filmStereoSdp(input);
 assert.ok(s.startsWith('v=0\r\n'+voice+video));assert.match(s,/a=fmtp:109 minptime=10;stereo=1;sprop-stereo=1;maxaveragebitrate=192000;maxplaybackrate=48000;usedtx=0;useinbandfec=1\r\n/);
 assert.equal(filmStereoSdp(s),s);
 assert.equal(filmStereoSdp('v=0\r\n'+voice+video),'v=0\r\n'+voice+video);
});
