// Recovery only. Keep the original timestamps and coded samples. Do all
// indexing and remuxing off the UI and audio threads, with one pull in flight.
import {createFile} from './theatre-mp4box.js?v=343';
let file,mp4,tracks;
const MB=1024*1024;
function check(ok){if(!ok)throw Error('Unsupported MP4 layout')}
async function metadata(){
 const boxes={};
 for(let p=0,n=0;p+8<=file.size&&n<256;n++){
  const h=new DataView(await file.slice(p,p+16).arrayBuffer());
  let size=h.getUint32(0);
  const name=String.fromCharCode(...new Uint8Array(h.buffer,4,4));
  if(size===1)size=Number(h.getBigUint64(8));
  check(Number.isSafeInteger(size)&&size>=8&&p+size<=file.size);
  if(name==='moov'||name==='ftyp'){
   check(size<=(name==='moov'?20*MB:65536));
   boxes[name]=file.slice(p,p+size);
   if(boxes.ftyp&&boxes.moov)break;
  }
  p+=size;
 }
 check(boxes.ftyp&&boxes.moov);
 const bytes=await new Blob([boxes.ftyp,boxes.moov]).arrayBuffer();
 // Even a small constant-size stsz can declare billions of samples.
 // Check counts before letting the parser expand any tables.
 const view=new DataView(bytes);
 let count=0;
 for(let i=4;i+16<=view.byteLength;i++){
  if(view.getUint8(i)!==115)continue;
  const tag=view.getUint32(i);
  if(tag===0x7374737a||tag===0x73747a32)count+=view.getUint32(i+12);
 }
 check(count>0&&count<=1000000);
 bytes.fileStart=0;
 return bytes;
}
async function open(input){
 file=input;mp4=createFile();
 let info;
 mp4.onReady=data=>{info=data};
 mp4.onError=()=>check(false);
 mp4.appendBuffer(await metadata());
 check(info&&!info.isFragmented&&info.videoTracks.length===1&&info.audioTracks.length<=1);
 const selected=[...info.videoTracks,...info.audioTracks];
 mp4.onSegment=()=>{};
 tracks=selected.map(({id,timescale})=>{
  const samples=mp4.getTrackSamplesInfo(id);
  check(timescale>0&&samples.length);
  mp4.setSegmentOptions(id,null,{nbSamples:48});
  return {id,timescale,samples,index:0};
 });
 const mime='video/mp4; codecs="'+selected.map(t=>t.codec).join(',')+'"';
 const init=mp4.initializeSegmentation('combined').buffer;
 postMessage({mime,init},[init]);
}
function seek(at){
 let time=Math.max(0,at-.5);
 for(const track of tracks){
  const {samples,timescale}=track;
  let lo=0,hi=samples.length;
  while(lo+1<hi){
   const mid=(lo+hi)>>1;
   if(samples[mid].dts<=time*timescale)lo=mid;else hi=mid;
  }
  while(lo&&!samples[lo].is_sync)lo--;
  check(samples[lo].is_sync);
  track.index=lo;
  time=samples[lo].dts/timescale;
 }
}
async function fragment(track){
 const {id,index:first,samples,timescale}=track;
 const start=samples[first].offset,limit=samples[first].dts+timescale;
 let end=start;
 while(track.index<samples.length&&track.index-first<144){
  const s=samples[track.index],next=s.offset+s.size;
  if(s.dts>=limit||next-start>8*MB)break;
  check(Number.isSafeInteger(next)&&s.offset>=end&&s.size>0&&next<=file.size);
  end=next;track.index++;
 }
 check(track.index>first);
 const data=new Uint8Array(await file.slice(start,end).arrayBuffer());
 check(data.length===end-start);
 const used=samples.slice(first,track.index);
 for(const s of used){
  s.data=data.slice(s.offset-start,s.offset-start+s.size);
  s.alreadyRead=s.size;
 }
 const result=mp4.createFragment(id,first,track.index-1).buffer;
 for(const s of used){s.data=null;s.alreadyRead=0}
 return result;
}
const nextTime=t=>t.samples[t.index]?.dts/t.timescale;
async function pull({at,epoch}){
 if(at!==undefined)seek(at);
 const active=tracks.filter(t=>t.index<t.samples.length);
 const first=Math.min(...active.map(nextTime));
 const parts=[];
 for(const t of active)if(nextTime(t)<first+.5)parts.push(await fragment(t));
 const done=tracks.every(t=>t.index===t.samples.length);
 postMessage({parts,done,epoch},parts);
}
self.onmessage=({data})=>{
 (data.file?open(data.file):pull(data)).catch(()=>postMessage({failed:true}));
};
