import {front,rear,upper} from './theatre-kemar.js?v=340';
export const defaults=Object.freeze({mode:'cinema',intensity:1,detail:.8,bass:.6,room:.48,speed:.8,dialogueLock:true});
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(x,hi));

// Convert measured ear pairs into relative transfer functions once at startup.
// Divide out the common loudspeaker/ear coloration and propagation delay.
// Interpolate complex ratios in Hz, so a device rate change never shifts the cues.
function relative(ears,rate,fft){
 const n=fft.n,half=n/2;
 const [near,far]=ears.map(samples=>{
  const r=new Float64Array(n),i=new Float64Array(n);
  r.set(samples);fft.run(r,i);return {r,i};
 });
 const re=new Float64Array(half+1),im=new Float64Array(half+1);
 for(let k=0;k<half;k++){
  const a=near.r[k],b=near.i[k],c=far.r[k],d=far.i[k];
  // Regularize ear notches and avoid amplifying contralateral treble.
  const div=Math.max(a*a+b*b+1024**2,Math.hypot(a,b)*Math.hypot(c,d));
  re[k]=(a*c+b*d)/div;im[k]=(a*d-b*c)/div;
 }
 const x=new Float64Array(half+1),y=new Float64Array(half+1);
 for(let k=1;k<half;k++){
  const f=k*rate/n,p=f*n/44100,j=Math.floor(p),m=p-j;
  if(j>=half)break;
  const taper=clamp((21000-f)/4000,0,1);
  x[k]=(re[j]*(1-m)+re[j+1]*m)*taper;y[k]=(im[j]*(1-m)+im[j+1]*m)*taper;
 }
 return {x,y};
}
export class DirectField {
 constructor(rate,fft){
  this.front=relative(front,rate,fft);this.rear=relative(rear,rate,fft);this.upper=relative(upper,rate,fft);
  this.options=defaults;this.binHz=rate/fft.n;this.rate=rate;this.depth=1;this.bass=.6;this.detail=.8;
  this.voiceBand=Float64Array.from({length:fft.n/2+1},(_,k)=>{
   const f=k*rate/fft.n;return clamp((f-140)/200,0,1)*clamp((5200-f)/1400,0,1);
  });
  this.focus=0;this.space=1;this.attack=0;
 }
 begin(hop){
  const s=this.options,t=1-Math.exp(-hop/(this.rate*.032));
  this.depth+=((s.mode==='stereo'?0:s.intensity)-this.depth)*t;
  this.bass+=(s.bass-this.bass)*t;this.detail+=(s.detail-this.detail)*t;
  this.energy=this.common=this.ambient=this.onset=0;
 }
 // Each bin has its own position, brightness and ambient share. The reference
 // is always the unmodified pair. No clock, thresholds on quiet audio or gates.
 pair(k,l,i,r,j,c,d,low,transient){
  const power=l*l+i*i+r*r+j*j,high=1-low;
  this.energy+=power*high;this.common+=power*c*this.voiceBand[k];
  this.ambient+=power*high*d;this.onset+=power*high*transient;
  const m=(l+r)*.5*c,n=(i+j)*.5*c;
  const h=d*clamp((k*this.binHz-1700)/5700,0,.55)*(1-transient);
  const direct=(1-d)*.69,surround=(d-h)*.83,elevated=h*.76;
  const amount=this.depth*high*(1-.54*transient);
  const x=amount*(direct*this.front.x[k]+surround*this.rear.x[k]+elevated*this.upper.x[k]);
  const y=amount*(direct*this.front.y[k]+surround*this.rear.y[k]+elevated*this.upper.y[k]);
  // Preserve the original timing on the near side. Only the residual goes
  // to the opposite ear. Protect both common and opposed components against
  // destructive interference, including when they share the same frequency.
  const plus=Math.max(.94,1+x*(1-c))-1,minus=1-Math.max(.94,1-x);
  const a=.5*(plus-minus),b=.5*(plus+minus);
  const L=l+a*l+b*r-y*(j-n),I=i+a*i+b*j+y*(r-m);
  const R=r+a*r+b*l-y*(i-n),J=j+a*j+b*i+y*(l-m);
  // Local power matching keeps a loud bass note from hiding a lost quiet bin.
  const norm=clamp(Math.sqrt((power+1e-24)/(L*L+I*I+R*R+J*J+1e-24)),.54,1.065);
  const tone=this.depth*(low*(this.bass-.45)*.34+high*(d*(this.detail-.45)*.22+c*this.voiceBand[k]*.022));
  const g=norm*(1+tone);
  this.l=L*g;this.i=I*g;this.r=R*g;this.j=J*g;
 }
 finish(hop){
  const e=this.energy+1e-20,t=hop/this.rate;
  // Strong center in the speech range, existing room energy and sharp attacks
  // all call for less synthetic room. Never duck the actual film.
  const focus=clamp(this.common/e,0,1),attack=clamp(this.onset/e,0,1);
  this.focus+=(focus-this.focus)*(1-Math.exp(-t/(focus>this.focus?.026:.19)));
  this.attack+=(attack-this.attack)*(1-Math.exp(-t/(attack>this.attack?.009:.095)));
  const space=1-.7*clamp(this.ambient/e,0,1);
  this.space+=(space-this.space)*(1-Math.exp(-t/.105));
 }
}
// ITU BS.1770 K-weighting stages, recomputed for the device sample rate.
// We compare simultaneous rolling energies, not integrated programme LUFS.
class Weight {
 constructor(rate){
  const k=Math.tan(Math.PI*1681.974450955533/rate),q=.7071752369554196,h=10**(3.999843853973347/20),b=h**.4996667741545416,d=1+k/q+k*k;
  this.b0=(h+b*k/q+k*k)/d;this.b1=2*(k*k-h)/d;this.b2=(h-b*k/q+k*k)/d;
  this.a1=2*(k*k-1)/d;this.a2=(1-k/q+k*k)/d;
  const t=Math.tan(Math.PI*38.13547087602444/rate),u=t/.5003270373238773;
  this.h1=2*(t*t-1)/(1+u+t*t);this.h2=(1-u+t*t)/(1+u+t*t);
  this.z1=this.z2=this.z3=this.z4=0;
 }
 power(x){
  const y=x*this.b0+this.z1;this.z1=x*this.b1-this.a1*y+this.z2;this.z2=x*this.b2-this.a2*y;
  const z=y+this.z3;this.z3=-2*y-this.h1*z+this.z4;this.z4=y-this.h2*z;return z*z;
 }
}
// Estimate intersample peaks with three fractional phases and the original
// samples. A 16-tap Blackman-windowed sinc fits within the existing lookahead.
// This is a playback safety measure, not a certified true-peak meter.
const phases=[.25,.5,.75].map(f=>{
 const taps=Float64Array.from({length:16},(_,i)=>{
  const a=Math.PI*(i-7-f);
  return Math.sin(a)/a*(.42+.5*Math.cos(a/8)+.08*Math.cos(a/4));
 });
 const sum=taps.reduce((a,b)=>a+b);
 return taps.map(v=>v/sum);
});
export class MatchLevel {
 constructor(rate){
  this.weights=Array.from({length:4},()=>new Weight(rate));this.rate=rate;
  this.ref=this.mix=0;this.gain=this.limit=1;
  this.look=Math.ceil(rate*.003);this.size=this.look+1;this.pos=0;this.hold=0;
  this.l=new Float32Array(this.size);this.r=new Float32Array(this.size);
  this.histL=new Float64Array(16);this.histR=new Float64Array(16);this.head=0;
  this.release=1-Math.exp(-1/(.095*rate));
 }
 peak(x,y){
  const l=this.histL,r=this.histR,h=this.head=(this.head+1)&15;
  l[h]=x;r[h]=y;
  let max=Math.max(Math.abs(x),Math.abs(y));
  for(let p=0;p<3;p++){
   const taps=phases[p];let a=0,b=0;
   for(let j=0;j<16;j++){
    const q=(h-j)&15;a+=l[q]*taps[j];b+=r[q]*taps[j];
   }
   max=Math.max(max,Math.abs(a),Math.abs(b));
  }
  return max;
 }
 process(input,reference,out){
  const [l,r]=out,n=l.length,w=this.weights;
  let a=0,b=0;
  for(let i=0;i<n;i++){
   a+=w[0].power(reference[0]?.[i]||0)+w[1].power(reference[1]?.[i]||0);
   b+=w[2].power(input[0]?.[i]||0)+w[3].power(input[1]?.[i]||0);
  }
  const f=1-Math.exp(-n/(this.rate*.36));
  this.ref+=(a/n-this.ref)*f;this.mix+=(b/n-this.mix)*f;
  // Bounded correction follows relative colour/level changes, never chases silence.
  const target=this.ref>1e-8&&this.mix>1e-8?clamp(Math.sqrt(this.ref/this.mix)*1.025,.80,1.58):1;
  const step=(target-this.gain)*(1-Math.exp(-n/(this.rate*(target<this.gain?.09:.19))))/n;
  for(let i=0;i<n;i++){
   this.gain+=step;
   const x=(input[0]?.[i]||0)*this.gain,y=(input[1]?.[i]||0)*this.gain;
   const p=this.pos;this.l[p]=x;this.r[p]=y;this.pos=(p+1)%this.size;
   const ceiling=.966/Math.max(.966,this.peak(x,y));
   if(ceiling<=this.limit){this.limit=ceiling;this.hold=this.look}
   else if(this.hold>0)this.hold--;
   else this.limit+=(1-this.limit)*this.release;
   l[i]=clamp(this.l[this.pos]*this.limit,-.97,.97);
   r[i]=clamp(this.r[this.pos]*this.limit,-.97,.97);
  }
 }
}
