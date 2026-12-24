(()=>{
const list=$('messages'),root=$('chat-screen'),dock=root.querySelector('.v9-dock'),form=$('message-form'),input=$('message-input');
const enabled=()=>document.body.dataset.motion!=='off'&&!matchMedia('(prefers-reduced-motion: reduce)').matches;
const play=(el,frames,ms)=>{if(enabled()&&el?.animate)return el.animate(frames,{duration:ms,easing:'cubic-bezier(.2,.8,.2,1)'});};
const spring=[{transform:'translateY(8px) scale(.92)',opacity:.3},{transform:'translateY(-2px) scale(1.025)',opacity:1,offset:.72},{transform:'none',opacity:1}];
// A single moving indicator, positioned in the dock's scroll coordinate space.
const indicator=document.createElement('span');indicator.className='m115-indicator';indicator.setAttribute('aria-hidden','true');dock.prepend(indicator);
function nav(){const b=dock.querySelector('button[aria-current=page]');if(!b)return;const r=b.getBoundingClientRect(),d=dock.getBoundingClientRect();indicator.style.width=r.width+'px';indicator.style.height=r.height+'px';indicator.style.transform=`translate(${r.left-d.left+dock.scrollLeft-dock.clientLeft}px,${r.top-d.top+dock.scrollTop-dock.clientTop}px)`;}
new MutationObserver(nav).observe(dock,{subtree:true,attributes:true,attributeFilter:['aria-current']});new ResizeObserver(nav).observe(dock);dock.addEventListener('scroll',nav,{passive:true});nav();
let known=new Set(),owner=null,progress=new Map();function update(){if(!currentUser){owner=null;return}const fresh=owner!==currentUser.id; if(fresh){owner=currentUser.id;known.clear();progress.clear();}for(const b of list.querySelectorAll('article[data-message-id],.tw-pending')){const id=b.dataset.messageId||'pending';const m=messageMap.get(id);if(!known.has(id)){if(!fresh&&m?.file_name&&/sticker|wabbie/i.test(m.file_name))play(b.querySelector('img')||b,spring,320);known.add(id)}const p=b.querySelector('.tw97-checklist progress');if(p){const value=p.value/p.max,old=progress.get(id);p.style.setProperty('--m115-fill',`${value*100}%`);if(old!==undefined&&old!==value&&enabled()){p.animate([{'--m115-fill':`${old*100}%`},{'--m115-fill':`${value*100}%`}],{duration:320,easing:'ease-out'});if(value===1)play(p,spring,320)}progress.set(id,value)}}if(!list.querySelector('.tw-pending'))known.delete('pending');}
try{CSS.registerProperty({name:'--m115-fill',syntax:'<percentage>',inherits:true,initialValue:'0%'})}catch{}
new MutationObserver(update).observe(list,{childList:true,subtree:true});update();
const selection=document.querySelector('.selection-bar');if(selection)new MutationObserver(()=>{if(!selection.hidden)play(selection,spring,240);root.classList.toggle('m115-selecting',!selection.hidden)}).observe(selection,{attributes:true,attributeFilter:['hidden']});
// Smooth search navigation only when the user has enabled motion.
const oldJump=w6Jump;w6Jump=async(...args)=>{list.classList.toggle('m115-smooth',enabled());try{return await oldJump(...args)}finally{setTimeout(()=>list.classList.remove('m115-smooth'),500)}};
new MutationObserver(records=>{for(const r of records)for(const n of r.addedNodes){if(n.nodeType!==1)continue;if(n.matches('.motion-skeleton'))continue;if(n.matches('article[data-message-id]')&&n.querySelector('img')){for(const img of n.querySelectorAll('img'))if(!img.complete)img.addEventListener('load',()=>play(img,[{opacity:.3},{opacity:1}],180),{once:true});}}}).observe(list,{childList:true,subtree:true});
})();
