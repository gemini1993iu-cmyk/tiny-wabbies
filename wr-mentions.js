// One mention grammar for the chat composer, photo captions and the upload queue.
(() => {
  const composer=$('message-input'),form=$('message-form');
  const fields='#message-input, .tw225-review .tw222-footer textarea';
  const canonical='@Wr Wabby';
  const full=/(^|\s)[@＠][^\S\r\n]*wr[^\S\r\n]*wabby(?![\p{L}\p{N}_@]|\.\w)/iu;
  function parse(text){
    // Replies can begin with a quote inserted by Tiny Wabbies. A mention in
    // the quoted text alone is not a new request to share the conversation.
    const offset=/^(?:↪ Wr Wabby: )?“[^\n]*”\r?\n/u.exec(text)?.[0].length||0;
    const match=full.exec(text.slice(offset));
    if(!match)return null;
    const start=offset+match.index+match[1].length,end=offset+match.index+match[0].length;
    const before=text.slice(0,start).trimEnd();
    let after=text.slice(end).trimStart();
    if(!before)after=after.replace(/^[,:，：]\s*/u,'');
    const prompt=before&&after&&!/^[,.!?;:]/.test(after)?before+' '+after:before+after;
    return {start,end,prompt:prompt.trim()};
  }
  window.twWrMention=parse;

  // Inspect only the mention at the caret. Never replace the rest of a draft.
  function fragment(field){
    const end=field.selectionStart;
    if(end!==field.selectionEnd)return null;
    const value=field.value;
    const match=/(^|\s)([@＠][^\S\r\n]*[a-z]*(?:[^\S\r\n]+[a-z]*)?)$/i.exec(value.slice(0,end));
    if(!match)return null;
    const prefix=match[2].slice(1).replace(/\s/g,'').toLowerCase();
    if(!'wrwabby'.startsWith(prefix)&&!'wabby'.startsWith(prefix))return null;
    if(prefix==='wrwabby'&&/\s$/.test(match[2]))return null;
    const start=end-match[2].length;
    const existing=full.exec(value.slice(start));
    return {start,end:existing?.index===0?start+existing[0].length:end};
  }

  // Mount outside the form. Its compact mobile icon rules must not size this button.
  const picker=document.createElement('div');
  picker.id='wr-mention-picker';
  picker.className='wr-mention-picker';
  picker.hidden=true;
  const option=document.createElement('button');
  option.type='button';
  option.setAttribute('aria-label','Mention Wr Wabby in this chat');
  option.innerHTML='<img src="wr-portrait.svg" alt=""><strong>Wr Wabby</strong><small>Ask in this chat</small>';
  picker.append(option);
  document.body.append(picker);

  let active=null;
  const resize=window.ResizeObserver?new ResizeObserver(position):null;
  function hide(){
    if(active)active.removeAttribute('aria-controls');
    resize?.disconnect();
    active=null;
    picker.hidden=true;
  }
  function position(){
    if(!active)return;
    if(!active.isConnected||!active.getClientRects().length)return hide();
    const rect=active.getBoundingClientRect(),view=window.visualViewport;
    const x=view?.offsetLeft||0,y=view?.offsetTop||0,width=view?.width||innerWidth;
    const w=Math.min(320,width-24);
    picker.style.width=w+'px';
    picker.style.left=Math.max(x+12,Math.min(rect.left,x+width-w-12))+'px';
    picker.style.top=Math.max(y+6,rect.top-picker.offsetHeight-14)+'px';
  }
  function show(field){
    if(!currentUser||field!==document.activeElement||field.disabled||!fragment(field))return hide();
    if(active!==field){
      hide();
      active=field;
      field.setAttribute('aria-controls',picker.id);
      resize?.observe(field);
    }
    picker.hidden=false;
    position();
  }
  function complete(field){
    const range=field&&fragment(field);
    if(!range)return hide();
    const tail=field.value.slice(range.end);
    const insert=canonical+(/^[\s,.!?;:]/.test(tail)?'':' ');
    if(field.maxLength>=0&&field.value.length-range.end+range.start+insert.length>field.maxLength){
      $('chat-error').textContent='Shorten the message to fit the mention.';
      return;
    }
    field.setRangeText(insert,range.start,range.end,'end');
    field.focus({preventScroll:true});
    field.dispatchEvent(new Event('input',{bubbles:true}));
    hide();
  }
  option.addEventListener('pointerdown',e=>e.preventDefault());
  option.addEventListener('click',()=>complete(active));
  for(const type of ['input','focusin','click','compositionend']){
    document.addEventListener(type,e=>{
      if(!e.target.matches?.(fields))return;
      if(e.isComposing)hide();else show(e.target);
    },true);
  }
  document.addEventListener('pointerdown',e=>{
    if(!picker.contains(e.target)&&e.target!==active)hide();
  },true);
  document.addEventListener('focusout',e=>{
    if(e.target===active&&!picker.contains(e.relatedTarget))hide();
  });
  document.addEventListener('keyup',e=>{
    if(e.target.matches?.(fields)&&['ArrowLeft','ArrowRight','Home','End'].includes(e.key))show(e.target);
  });
  window.addEventListener('resize',position);
  window.visualViewport?.addEventListener('resize',position);
  window.visualViewport?.addEventListener('scroll',position);
  document.addEventListener('keydown',e=>{
    if(e.target!==active||e.isComposing||e.keyCode===229||e.shiftKey||e.ctrlKey||e.metaKey||e.altKey)return;
    if(e.key==='Escape'){e.preventDefault();hide();return;}
    if(e.key!=='Tab'&&e.key!=='Enter')return;
    const mention=parse(active.value);
    // Enter sends a finished question, even when the name is at the end.
    if(e.key==='Enter'&&mention&&(mention.prompt||selectedFiles.length))return;
    e.preventDefault();
    e.stopImmediatePropagation();
    complete(active);
  },true);
  if(document.activeElement?.matches(fields))show(document.activeElement);

  // Enter already calls requestSubmit(). Let edits run first and route both ways
  // of sending through this single handler, ahead of the ordinary text outbox.
  form.addEventListener('submit',e=>{
    hide();
    const mention=parse(composer.value);
    if(!mention)return;
    if(selectedFiles.length&&window.twWrSendShared)return; // Upload queue owns the request.
    e.preventDefault();
    e.stopImmediatePropagation();
    if(!mention.prompt&&!selectedFiles.length){
      complete(composer);
      composer.focus();
      $('chat-error').textContent='Write a question after @Wr Wabby.';
      return;
    }
    if(!window.twWrSendShared){
      $('chat-error').textContent='Wr Wabby could not load. Reload Tiny Wabbies and try again.';
      return;
    }
    window.twWrSendShared(mention.prompt);
  },true);
})();
