// Local, dependency-free weighted-overlap-add filter bank.
// Seven mono stems: C, L, R, diffuse L/R, low L/R; eighth output is aligned stereo.
// These are signal-derived estimates, not recovered studio objects or isolated dialogue.
export const FFT_SIZE=1024, HOP=512, STEMS=7;
const SQRT2=Math.SQRT2, INV_SQRT2=Math.SQRT1_2;
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t)};
export class FFT {
 constructor(n=FFT_SIZE){
  this.n=n;this.reverse=new Uint16Array(n);this.cos=new Float64Array(n/2);this.sin=new Float64Array(n/2);
  for(let i=0,j=0;i<n;i++){this.reverse[i]=j;let bit=n>>1;while(bit&&(j&bit)){j^=bit;bit>>=1}j^=bit}
  for(let i=0;i<n/2;i++){this.cos[i]=Math.cos(2*Math.PI*i/n);this.sin[i]=Math.sin(2*Math.PI*i/n)}
 }
 run(r,i,inverse=false){
  const n=this.n;
  for(let k=0;k<n;k++){const j=this.reverse[k];if(j>k){let t=r[k];r[k]=r[j];r[j]=t;t=i[k];i[k]=i[j];i[j]=t}}
  for(let len=2;len<=n;len*=2){const half=len>>1,step=n/len;
   for(let p=0;p<n;p+=len)for(let j=0;j<half;j++){
    const k=j*step,a=p+j,b=a+half,c=this.cos[k],s=this.sin[k]*(inverse?1:-1);
    const tr=r[b]*c-i[b]*s,ti=r[b]*s+i[b]*c;
    r[b]=r[a]-tr;i[b]=i[a]-ti;r[a]+=tr;i[a]+=ti;
   }
  }
  if(inverse)for(let j=0;j<n;j++){r[j]/=n;i[j]/=n}
 }
}
export class SpatialField {
 constructor(sampleRate=48000,Renderer=null){
  this.rate=sampleRate;this.n=FFT_SIZE;this.mask=this.n-1;this.fft=new FFT(this.n);this.half=this.n>>1;
  const n=this.n,k=this.half+1;
  this.direct=Renderer?new Renderer(sampleRate,this.fft):null;
  this.tracks=STEMS+(this.direct?2:0);
  this.rearR=new Float64Array(n);this.rearI=new Float64Array(n);
  this.window=Float64Array.from({length:n},(_,i)=>Math.sqrt(.5-.5*Math.cos(2*Math.PI*i/n)));
  this.bass=Float64Array.from({length:k},(_,i)=>1-smooth(65,165,i*sampleRate/n));
  this.history=Array.from({length:6},()=>new Float64Array(n));
  this.re=new Float64Array(n);this.im=new Float64Array(n);this.pairR=new Float64Array(n);this.pairI=new Float64Array(n);
  this.stemR=Array.from({length:this.tracks},()=>new Float64Array(n));this.stemI=Array.from({length:this.tracks},()=>new Float64Array(n));
  this.ola=Array.from({length:this.tracks},()=>new Float64Array(2*n));
  this.powerL=new Float64Array(k);this.powerR=new Float64Array(k);this.cross=new Float64Array(k);
  this.smoothCenter=new Float64Array(k);this.smoothAmb=new Float64Array(k);
  this.count=0;this.frame=0;this.channels=0;
  // 45 ms time constant: frequency-local statistics, not loudness gating.
  this.alpha=Math.exp(-HOP/(.045*sampleRate));
 }
 reset(channels){
  this.channels=channels;this.count=0;this.frame=0;
  for(const bank of [this.history,this.ola])for(const a of bank)a.fill(0);
  for(const a of [this.powerL,this.powerR,this.cross,this.smoothCenter,this.smoothAmb])a.fill(0);
 }
 setBin(stem,k,re,im){
  this.stemR[stem][k]=re;this.stemI[stem][k]=(k===0||k===this.half)?0:im;
  if(k>0&&k<this.half){this.stemR[stem][this.n-k]=re;this.stemI[stem][this.n-k]=-im}
 }
 analyze(end){
  const n=this.n,mask=this.mask,w=this.window;
  // Pack two real inputs into one complex FFT; recover their conjugate spectra.
  // Pair the real output IFFTs too: five transforms per hop instead of nine.
  const zr=this.re,zi=this.im,l=this.history[0],r=this.history[1];
  for(let j=0;j<n;j++){const p=(end-n+j)&mask;zr[j]=l[p]*w[j];zi[j]=r[p]*w[j]}
  this.fft.run(zr,zi);
  const alpha=this.alpha,first=this.frame===0,field=this.direct,native=this.channels===6;
  field?.begin(HOP);
  const sr=this.rearR,si=this.rearI;
  if(native){
   for(let j=0;j<n;j++){const p=(end-n+j)&mask;sr[j]=this.history[4][p]*w[j];si[j]=this.history[5][p]*w[j]}
   this.fft.run(sr,si);
  }
  for(let k=0;k<=this.half;k++){
   const q=(n-k)&mask,lR=(zr[k]+zr[q])*.5,lI=(zi[k]-zi[q])*.5,rR=(zi[k]+zi[q])*.5,rI=(zr[q]-zr[k])*.5;
   const el=lR*lR+lI*lI,er=rR*rR+rI*rI,cr=lR*rR+lI*rI;
   const oldL=this.powerL[k],oldR=this.powerR[k],a=first?0:alpha,b=1-a;
   const pl=this.powerL[k]=a*oldL+b*el,pr=this.powerR[k]=a*oldR+b*er,xc=this.cross[k]=a*this.cross[k]+b*cr;
   const root=Math.sqrt(pl*pr),rho=clamp(xc/(root+1e-24),-1,1),balance=clamp(2*root/(pl+pr+1e-24));
   // Positive common energy stays in the direct front; hard-panned energy stays
   // directional. Opposed/uncorrelated energy is preferentially diffuse.
   const center=.96*smooth(.16,.93,rho)*balance*balance;
   const transient=first?0:smooth(2.0,7.0,(el+er)/(oldL+oldR+1e-24));
   const diffuse=clamp(.035+.91*(1-smooth(.03,.83,rho))*Math.sqrt(balance),.035,.91)*(1-.48*transient);
   const c=this.smoothCenter[k]=first?center:.67*this.smoothCenter[k]+.33*center;
   const d=this.smoothAmb[k]=first?diffuse:.62*this.smoothAmb[k]+.38*diffuse;
   const low=this.bass[k],hi=1-low;
   if(native){
    // Render actual rear speakers separately. C/LFE stay sample-aligned and
    // bypass the transforms, including the crossover of the stereo estimator.
    field.pair(k,lR,lI,rR,rI,0,0,low,transient);
    const L=field.l,I=field.i,R=field.r,J=field.j;
    field.pair(k,(sr[k]+sr[q])*.5,(si[k]-si[q])*.5,(si[k]+si[q])*.5,(sr[q]-sr[k])*.5,0,1,low,0);
    this.setBin(7,k,L+INV_SQRT2*field.l,I+INV_SQRT2*field.i);
    this.setBin(8,k,R+INV_SQRT2*field.r,J+INV_SQRT2*field.j);
    continue;
   }
   if(field){
    field.pair(k,lR,lI,rR,rI,c,d,low,transient);
    this.setBin(7,k,field.l,field.i);this.setBin(8,k,field.r,field.j);
   }
   const mR=(lR+rR)*.5*c*hi,mI=(lI+rI)*.5*c*hi;
   const remLR=lR*hi-mR,remLI=lI*hi-mI,remRR=rR*hi-mR,remRI=rI*hi-mI;
   this.setBin(0,k,mR*SQRT2,mI*SQRT2);
   this.setBin(1,k,remLR*(1-d),remLI*(1-d));this.setBin(2,k,remRR*(1-d),remRI*(1-d));
   this.setBin(3,k,remLR*d,remLI*d);this.setBin(4,k,remRR*d,remRI*d);
   this.setBin(5,k,lR*low,lI*low);this.setBin(6,k,rR*low,rI*low);
  }
  // sqrt-Hann analysis/synthesis at 50% overlap sums to unity. Delay N samples.
  field?.finish(HOP);
  for(let s=native?7:0;s<this.tracks;s+=2){
   const ar=this.stemR[s],ai=this.stemI[s],br=this.stemR[s+1],bi=this.stemI[s+1],pr=this.pairR,pi=this.pairI;
   for(let j=0;j<n;j++){pr[j]=ar[j]-(bi?bi[j]:0);pi[j]=ai[j]+(br?br[j]:0)}
   this.fft.run(pr,pi,true);
   const a=this.ola[s],b=this.ola[s+1];
   for(let j=0;j<n;j++){const p=(end+j)&(2*n-1);a[p]+=pr[j]*w[j];if(b)b[p]+=pi[j]*w[j]}
  }
  this.frame++;
 }
 process(input,outputs){
  const size=outputs[0][0].length,channels=input.length||this.channels||1;
  if(channels!==this.channels)this.reset(channels);
  const native=channels===6,history=this.history,n=this.n,mask=this.mask,outMask=2*n-1;
  const o0=outputs[0][0],o1=outputs[1][0],o2=outputs[2][0],o3=outputs[3][0],o4=outputs[4][0],o5=outputs[5][0],o6=outputs[6][0],dl=outputs[7][0],dr=outputs[7][1];
  for(let j=0;j<size;j++){
   const pos=this.count,idx=pos&mask,ring=pos&outMask;
   let l=input[0]?.[j]||0,r=channels===1?l:(input[1]?.[j]||0);
   let center=0,sub=0;
   if(native){
    // Web Audio 5.1 speaker order: FL FR C LFE SL SR.
    const L=history[0][idx],R=history[1][idx],C=history[2][idx],B=history[3][idx],SL=history[4][idx],SR=history[5][idx];
    o0[j]=C;o1[j]=L;o2[j]=R;o3[j]=SL;o4[j]=SR;o5[j]=B*INV_SQRT2;o6[j]=B*INV_SQRT2;
    dl[j]=L+INV_SQRT2*(C+SL);dr[j]=R+INV_SQRT2*(C+SR);
    center=C*INV_SQRT2;sub=B*INV_SQRT2;
    for(let c=0;c<6;c++)history[c][idx]=input[c]?.[j]||0;
   }else{
    // Web Audio defines speaker mapping for 1, 2, 4 and 6 channels. Preserve
    // stereo; fold quad rear channels into their side, and unknown extra channels
    // conservatively instead of guessing an object layout.
    if(channels>2){for(let c=2;c<Math.min(channels,8);c++){const v=(input[c]?.[j]||0)*.5;if(c%2===0)l+=v;else r+=v}}
    dl[j]=history[0][idx];dr[j]=history[1][idx];history[0][idx]=l;history[1][idx]=r;
    o0[j]=this.ola[0][ring];o1[j]=this.ola[1][ring];o2[j]=this.ola[2][ring];o3[j]=this.ola[3][ring];o4[j]=this.ola[4][ring];o5[j]=this.ola[5][ring];o6[j]=this.ola[6][ring];
    for(let s=0;s<STEMS;s++)this.ola[s][ring]=0;
   }
   if(this.direct){
    const f=this.direct,b=sub*f.depth*(1+.34*(f.bass-.45));
    outputs[8][0][j]=this.ola[7][ring]+center+b;outputs[8][1][j]=this.ola[8][ring]+center+b;
    this.ola[7][ring]=this.ola[8][ring]=0;
    // Count discrete LFE toward the target level so the matcher won't
    // compensate for its presence by turning down every other channel.
    if(native){dl[j]+=b;dr[j]+=b}
   }
   this.count=pos+1;
   if((!native||this.direct)&&this.count%HOP===0)this.analyze(this.count);
  }
 }
}
