import {DirectField,MatchLevel} from './theatre-binaural.js?v=340';
import {SpatialField} from './theatre-spatial-dsp.js?v=340';
class WabbySpatialField extends AudioWorkletProcessor {
 constructor(){super();this.field=new SpatialField(sampleRate,DirectField);this.direct=this.field.direct;this.channels=0;this.blocks=0;this.signal=0;this.side=0;this.port.onmessage=({data})=>{this.direct.options=data}}
 shapeReflections(out){
  const f=this.direct,discrete=this.channels===6;
  // These outputs only feed reflections. The binaural first arrival and
  // loudness reference on 8/7 must remain independent of room depth.
  const front=1-.66*f.attack,room=f.space*(1-.54*f.focus)*front;
  const center=room*(discrete?.45:1-.68*f.focus);
  for(let i=0;i<out[0][0].length;i++){
   out[0][0][i]*=center;
   out[1][0][i]*=front;out[2][0][i]*=front;
   out[3][0][i]*=room;out[4][0][i]*=room;
  }
 }
 process(inputs,outputs){
  const input=inputs[0]||[];
  if(input.length&&input.length!==this.channels){this.channels=input.length;this.port.postMessage({layout:this.channels});this.blocks=0;this.signal=0;this.side=0}
  if(!this.direct.options.passThrough){
   this.field.process(input,outputs);this.shapeReflections(outputs);
  }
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
class MatchedOutput extends AudioWorkletProcessor {
 constructor(){super();this.level=new MatchLevel(sampleRate)}
 process(inputs,outputs){this.level.process(inputs[0],inputs[1],outputs[0]);return true}
}
registerProcessor('wabby-match-level',MatchedOutput);
