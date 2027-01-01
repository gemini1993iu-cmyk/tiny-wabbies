// The normal path uses a native File URL. On a repeat failure, feed MSE
// short fragments from the preceding keyframe, without uploading the film.
export function streamMP4(el,file,length,start,onFailure){
 const ms=new MediaSource();
 const worker=new Worker(new URL('./theatre-mp4-worker.js?v=343',import.meta.url),{type:'module'});
 const url=URL.createObjectURL(ms);
 let sb,closed=false,busy=false,done=false,epoch=0,at=start,clear=false,trimmedAt=-Infinity;
 const queue=[];
 function close(){
  if(closed)return;
  closed=true;worker.terminate();queue.length=0;
  el.removeEventListener('timeupdate',pump);
  el.removeEventListener('seeking',seek);
  URL.revokeObjectURL(url);
 }
 function fail(){
  if(closed)return;
  close();onFailure();
 }
 function pump(){
  if(closed||busy||!sb||sb.updating)return;
  try{
   const ranges=sb.buffered;
   if(clear){
    clear=false;
    if(ranges.length){sb.remove(0,Infinity);return}
   }
   if(queue.length){sb.appendBuffer(queue.shift());return}
   if(done){
    if(ms.readyState==='open')ms.endOfStream();
    return;
   }
   const t=el.readyState?el.currentTime:start;
   if(at===undefined&&ranges.length){
    // An unusually long GOP can leave the same range after removal.
    // Never keep evicting it in an updateend loop.
    if(t-ranges.start(0)>24&&t-trimmedAt>10){
     trimmedAt=t;sb.remove(0,t-10);return;
    }
    if(ranges.end(ranges.length-1)>t+14)return;
   }
   busy=true;worker.postMessage({at,epoch});at=undefined;
  }catch{fail()}
 }
 function seek(){
  if(closed||!sb)return;
  const t=el.currentTime,r=el.buffered;
  for(let i=0;i<r.length;i++)if(t>=r.start(i)&&t<r.end(i))return;
  epoch++;at=t;trimmedAt=-Infinity;done=false;clear=true;queue.length=0;
  pump();
 }
 worker.onerror=e=>{e.preventDefault();fail()};
 worker.onmessage=({data})=>{
  if(closed)return;
  try{
   if(data.failed)return fail();
   if(data.init){
    if(!MediaSource.isTypeSupported(data.mime))return fail();
    sb=ms.addSourceBuffer(data.mime);
    ms.duration=length;
    sb.addEventListener('error',fail);
    sb.addEventListener('updateend',pump);
    sb.appendBuffer(data.init);
    return;
   }
   busy=false;
   if(data.epoch===epoch){queue.push(...data.parts);done=data.done}
   pump();
  }catch{fail()}
 };
 ms.addEventListener('sourceopen',()=>{if(!closed)worker.postMessage({file})},{once:true});
 el.addEventListener('timeupdate',pump);
 el.addEventListener('seeking',seek);
 el.src=url;
 return {close};
}
