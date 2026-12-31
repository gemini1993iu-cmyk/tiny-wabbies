import {SpatialField} from './theatre-spatial-dsp.js?v=338';
class WabbySpatialField extends AudioWorkletProcessor {
 constructor(){super();this.field=new SpatialField(sampleRate);this.channels=0;this.blocks=0;this.signal=0;this.side=0;this.port.onmessage=({data})=>{if(data==='layout')this.port.postMessage({layout:this.channels})}}
 process(inputs,outputs){
  const input=inputs[0]||[];
  if(input.length&&input.length!==this.channels){this.channels=input.length;this.port.postMessage({layout:this.channels});this.blocks=0;this.signal=0;this.side=0}
  this.field.process(input,outputs);
  // Coarse local diagnostic only; no recording/network. Used to verify stereo transport.
  const l=input[0],r=input[1];
  if(l)for(let i=0;i<l.length;i++){const a=l[i],b=r?.[i]??a;this.signal+=a*a+b*b;this.side+=(a-b)*(a-b)}
  if(++this.blocks>=Math.ceil(sampleRate/128*.5)){
   this.port.postMessage({layout:this.channels,stereoEnergy:this.signal>1e-14?Math.min(1,this.side/(2*this.signal)):0,signal:Math.sqrt(this.signal/(this.blocks*128*2))});
   this.blocks=0;this.signal=0;this.side=0;
  }
  return true;
 }
}
registerProcessor('wabby-spatial-field',WabbySpatialField);
