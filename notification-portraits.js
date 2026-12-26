// Build notification artwork in the signed-in page. Only small, local PNGs reach the worker.
window.twNotificationPortraits=(()=>{
  const size=192;
  function canvas(width,draw){
    const el=document.createElement('canvas');
    el.width=el.height=width;
    const ctx=el.getContext('2d');
    if(!ctx)return '';
    draw(ctx);
    return el.toDataURL('image/png');
  }

  function round(image,name,contain=false){
    return canvas(size,ctx=>{
      const r=size/2;
      ctx.beginPath();
      ctx.arc(r,r,r,0,2*Math.PI);
      ctx.clip();
      const bg=ctx.createLinearGradient(0,0,size,size);
      bg.addColorStop(0,'#eee1ff');bg.addColorStop(1,'#c3a4f2');
      ctx.fillStyle=bg;ctx.fillRect(0,0,size,size);
      if(image){
        const w=image.naturalWidth,h=image.naturalHeight;
        const k=contain?size*.94/Math.max(w,h):size/Math.min(w,h);
        ctx.imageSmoothingQuality='high';
        ctx.drawImage(image,(size-w*k)/2,(size-h*k)/2,w*k,h*k);
      }else{
        const letters=name.trim().split(/\s+/u).slice(0,2).map(word=>Array.from(word)[0]).join('');
        ctx.fillStyle='#402957';ctx.font='bold 77px system-ui, sans-serif';
        ctx.textAlign='center';ctx.textBaseline='middle';
        ctx.fillText(letters.toLocaleUpperCase(),r,r+2,154);
      }
    });
  }

  // Android masks the status-bar badge. Use the alpha channel for a bunny with a heart.
  function badge(){
    return canvas(96,ctx=>{
      ctx.fillStyle='#fff';
      for(const side of [-1,1]){
        ctx.beginPath();ctx.ellipse(48+side*16,30,11,27,side*.25,0,2*Math.PI);ctx.fill();
      }
      ctx.beginPath();ctx.ellipse(48,62,37,29,0,0,2*Math.PI);ctx.fill();
      ctx.globalCompositeOperation='destination-out';
      ctx.beginPath();ctx.moveTo(48,76);
      ctx.bezierCurveTo(44,72,30,64,32,56);
      ctx.bezierCurveTo(34,48,43,47,48,54);
      ctx.bezierCurveTo(53,47,62,48,64,56);
      ctx.bezierCurveTo(66,64,52,72,48,76);ctx.fill();
    });
  }

  async function decode(url){
    const img=new Image();
    img.crossOrigin='anonymous';
    img.decoding='async';
    await new Promise((resolve,reject)=>{
      img.onload=resolve;img.onerror=reject;img.src=url;
    });
    return img;
  }

  let artwork;
  async function brand(){
    if(!artwork)artwork=(async()=>{
      let wr='';
      try{
        // Rasterize the same bundled portrait as the chat. Some OS icon loaders reject SVG.
        const img=await decode(new URL('wr-portrait.svg',document.baseURI).href);
        wr=round(img,'Wr Wabby',true);
      }catch{}
      return {wr,badge:badge()};
    })();
    return artwork;
  }

  let latest=null,lastSent=null,posting=null;
  function reset(){latest=null;lastSent=null;posting=null;}
  function setContact(owner,member,signedURL,image){
    if(!owner||!member||member.id===owner||member.id!==friendId||currentUser?.id!==owner)return;
    const name=(member.display_name||'').trim()||'Contact';
    const old=latest;
    // An upload can replace a file in place. A new signed image refreshes the thumbnail.
    const same=old&&old.owner===owner&&old.sender===member.id&&old.path===member.avatar_path;
    if(!signedURL&&member.avatar_path&&same&&old.name===name)return;
    if(same&&old.name===name&&old.url===signedURL&&(!image||old.photo))return;
    latest={owner,sender:member.id,name,path:member.avatar_path,
      url:signedURL||(same?old.url:null),photo:same?old.photo:null};
    if(image){
      try{latest.photo=round(image,name);}catch{}
    }
  }
  async function publish(send,force=false){
    const contact=latest;
    if(!contact||contact.owner!==currentUser?.id||contact.sender!==friendId)return;
    if(!force&&contact===lastSent)return;
    if(!force&&contact===posting?.contact)return posting.task;
    const task=(async()=>{
      const assets=await brand();
      if(!contact.photo&&contact.url){
        try{contact.photo=round(await decode(contact.url),contact.name);}catch{}
      }
      if(contact!==latest||contact.owner!==currentUser?.id||contact.sender!==friendId)return;
      // A temporary load failure must not overwrite a previously saved photo with initials.
      const profile={type:'tw-push-profile',uid:contact.owner,sender:contact.sender,
        name:contact.name,photo:contact.photo||'',hasPhoto:!!contact.path,
        initials:round(null,contact.name),...assets};
      await send(profile);
      if(contact===latest&&(contact.photo||!contact.path))lastSent=contact;
    })().catch(()=>{}).finally(()=>{if(posting?.task===task)posting=null;});
    posting={contact,task};
    return task;
  }
  return {setContact,publish,reset};
})();
