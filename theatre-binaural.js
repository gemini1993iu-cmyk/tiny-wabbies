// A full-band first arrival with interaural delay and frequency-dependent shadow.
// Generic HRTFs are reserved for the delayed reflection paths in the native graph.
export const defaults=Object.freeze({mode:'orbit',intensity:1,detail:.8,bass:.6,room:.48,speed:.8,dialogueLock:true});
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(x,hi));
class EarPair {
 constructor(rate,angle){
  this.rate=rate;this.angle=angle*Math.PI/180;this.x=Math.sin(this.angle);
  this.ring=new Float32Array(512);this.pos=0;this.low=0;
  this.cut=1-Math.exp(-2*Math.PI*1050/rate);
 }
 add(src,left,right,phase,level,motion,depth){
  const target=Math.sin(this.angle+phase),a=this.ring,n=left.length;
  const step=(target-this.x)*(1-Math.exp(-n/(this.rate*(motion?.014:.048))))/n;
  for(let j=0;j<n;j++){
   const x=this.x+=step,side=Math.abs(x),v=src[j]*level;
   // Keep the near ear unfiltered. Up to 640 microseconds at the opposite ear.
   const p=this.pos++&511;a[p]=v;
   const delay=side*this.rate*.00064,whole=Math.floor(delay),t=delay-whole,q=p-whole;
   const y0=a[(q+1)&511],y1=a[q&511],y2=a[(q-1)&511],y3=a[(q-2)&511];
   const lag=whole===0?v+(y2-v)*t:y1+.5*t*(y2-y0+t*(2*y0-5*y1+4*y2-y3+t*(3*(y1-y2)+y3-y0)));
   this.low+=this.cut*(lag-this.low);
   const far=lag*(1-.80*side)+this.low*.40*side;
   const g=depth/Math.sqrt(1+(1-.77*side)**2);
   left[j]+=g*(x>0?far:v);right[j]+=g*(x>0?v:far);
  }
 }
}
export class DirectField {
 constructor(rate){
  this.rate=rate;this.phase=0;this.options=defaults;
  this.pairs=[0,-52,52,-116,116].map(a=>new EarPair(rate,a));
  this.sub=[new Float32Array(256),new Float32Array(256)];this.index=0;this.offset=0;
  this.depth=1;this.detail=1.14;this.bass=1.04;
 }
 render(stems,out){
  const [l,r]=out,n=l.length,s=this.options,moving=s.mode==='orbit';
  const ease=1-Math.exp(-n/(this.rate*.028));
  this.depth+=(s.intensity-this.depth)*ease;
  this.detail+=(.82+.4*s.detail-this.detail)*ease;
  this.bass+=(.86+.30*s.bass-this.bass)*ease;
  const dry=1-this.depth,bass=this.bass*this.depth;
  // Bass direction is mostly a timing cue. Keep each channel intact and
  // vary the arrival at the two ears gently, without a second delayed copy.
  const [bl,br]=this.sub,delta=((moving?Math.sin(this.phase):0)*this.rate*.00034-this.offset)*ease/n;
  for(let j=0;j<n;j++){
   const p=this.index++&255;bl[p]=stems[5][0][j];br[p]=stems[6][0][j];
   this.offset+=delta;
   const d=Math.abs(this.offset),i=Math.floor(d),f=d-i;
   l[j]=stems[7][0][j]*dry+(this.offset>0?bl[(p-i)&255]*(1-f)+bl[(p-i-1)&255]*f:bl[p])*bass;
   r[j]=stems[7][1][j]*dry+(this.offset<0?br[(p-i)&255]*(1-f)+br[(p-i-1)&255]*f:br[p])*bass;
  }
  for(let k=0;k<5;k++){
   const orbit=moving&&(k!==0||!s.dialogueLock);
   this.pairs[k].add(stems[k][0],l,r,orbit?this.phase:0,k>=3?this.detail:1,orbit,this.depth);
  }
  // Opposed ambience would cancel when its virtual speakers cross the
  // same azimuth. Preserve the stereo side signal around that crossing.
  if(moving){
   const width=Math.sin(this.phase)**8*.74*this.depth;
   for(let j=0;j<n;j++){const v=width*(stems[3][0][j]-stems[4][0][j])*.5;l[j]+=v;r[j]-=v}
  }
  if(moving)this.phase=(this.phase+2*Math.PI*n*s.speed/(15*this.rate))%(2*Math.PI);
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
export class MatchLevel {
 constructor(rate){
  this.weights=Array.from({length:4},()=>new Weight(rate));this.rate=rate;
  this.ref=this.mix=0;this.gain=this.limit=1;
  this.look=Math.ceil(rate*.003);this.size=this.look+1;this.pos=0;this.hold=0;
  this.l=new Float32Array(this.size);this.r=new Float32Array(this.size);
  this.release=1-Math.exp(-1/(.095*rate));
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
   const ceiling=.966/Math.max(.966,Math.abs(x),Math.abs(y));
   if(ceiling<this.limit){this.limit=ceiling;this.hold=this.look}
   else if(this.hold>0)this.hold--;
   else this.limit+=(1-this.limit)*this.release;
   l[i]=clamp(this.l[this.pos]*this.limit,-.97,.97);
   r[i]=clamp(this.r[this.pos]*this.limit,-.97,.97);
  }
 }
}
