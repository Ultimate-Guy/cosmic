(() => {
  'use strict';
  if (window.__COSMIC_CHAT_APP__) return;
  window.__COSMIC_CHAT_APP__ = true;

  const API = 'https://cosmicv2.v75ultimate.workers.dev/api/chat';
  const ACCOUNT_KEY = 'cosmicCloudAccountV1';
  const TOUR_KEY = 'cosmicChatTourCompletedV1';
  const TOUR_AUTO_OPEN_KEY = 'cosmicChatTourAutoOpenCountV1:';
  const TOUR_AUTO_OPEN_LIMIT = 2;
  const MAX_CHAT_IMAGE_DATA_URL = 700 * 1024;
  const MAX_CHAT_IMAGE_BINARY_BYTES = 480 * 1024;
  const root = document.getElementById('cosmic-chat-app');
  if (!root) return;

  const $ = id => document.getElementById(id);
  const state = {
    account:null, boot:null, role:'member', channel:'general', peer:'',
    messages:[], fingerprint:'', replyTo:null, polling:null, rosterPolling:null,
    loading:false, preparingAttachment:false, pendingAttachment:null, attachmentCache:new Map(), attachmentObserver:null, initialized:false, banned:false, historyAvailable:false, historyLoaded:false, historyLoading:false, loadedChannelKey:'', bannerTimer:null, modal:null,
    lastStaffData:null, pins:[], mobileMembers:false, tourSteps:[], tourIndex:0, tourCard:null, tourTarget:null, tourKeyHandler:null,
    authGeneration:0
  };
  const ROLE_BADGES = {
    owner_crown:{name:'Owner',icon:'👑',kind:'owner'},
    admin_shield:{name:'Admin',icon:'🛡️',kind:'admin'},
    moderator_shield:{name:'Mod',icon:'🛡️',kind:'mod'},
    temp_mod_shield:{name:'Temp Mod',icon:'⏳🛡️',kind:'temp-mod'}
  };
  const QUICK_REACTIONS = ['👍','❤️','😂','🎉','🔥','👀','🤝'];
  const CHANNEL_COPY = {
    general:'The main Cosmic community chat.',
    announcements:'Official news and community updates.',
    gaming:'Games, discoveries, and what you are playing.',
    help:'Ask questions and help other members.',
    memes:'Keep it friendly; links are shown as text.',
    art:'Show off your projects and creations.',
    'mod-chat':'Private chat for Cosmic moderators.'
  };
  function readAccount() {
    try {
      const data=JSON.parse(localStorage.getItem(ACCOUNT_KEY)||'null');
      if(data&&data.username&&(data.account_token||data.accountToken))return {
        username:String(data.username),
        account_token:String(data.account_token||data.accountToken)
      };
    } catch (_) {}
    return null;
  }
  function setConnection(label,connected=false) {
    $('chat-connection-state').textContent=label;
    const dot=root.querySelector('.status-dot');
    if(dot)dot.style.background=connected?'var(--chat-green)':'var(--chat-muted)';
    $('chat-footer-status').textContent=connected?'Account verified · Connected to Cosmic Cloud':'Account required · Messages are stored on Cosmic Cloud';
  }
  function banner(message,isError=false,timeout=7000) {
    const node=$('chat-banner');
    node.textContent=String(message||'');
    node.classList.toggle('error',!!isError);
    node.hidden=!message;
    if(state.bannerTimer)clearTimeout(state.bannerTimer);
    if(timeout&&message)state.bannerTimer=setTimeout(()=>{node.hidden=true;},timeout);
  }
  function messageFor(error) {
    const code=error?.message||String(error||'');
    const map={
      unauthorized:'Please create or log in to your Cosmic account to use chat.',
      'account-service-unavailable':'Cosmic Cloud is temporarily unavailable. Try again in a moment.',
      'chat-banned':'Your account is banned from Cosmic Chat. Contact a moderator if you believe this is a mistake.',
      'chat-muted':'You are temporarily muted from sending messages.',
      'dm-blocked':'This direct message is blocked. Either member may have blocked the other.',
      'dm-user-not-found':'That Cosmic account could not be found.',
      'staff-channel-required':'That channel or action is for moderators only.',
      'channel-locked':'This channel is temporarily locked by the moderators.',
      'slowmode':'Slowmode is enabled. Wait a moment before sending again.',
      'rate-limited':'You are doing that too quickly. Please wait a moment.',
      'edit-window-expired':'Messages can only be edited for 15 minutes after sending.',
      'message-not-found':'That message is no longer available.',
      'forbidden':'You do not have permission to do that.',
      'empty-message':'Write a message before sending.',
      'invalid-image':'That file is not a supported image. Choose a JPEG, PNG, WebP, or small GIF.',
      'image-too-large':'That image is too large. Choose a smaller image and try again.',
      'image-attachment-not-found':'That image attachment is no longer available.',
      'invalid-reaction':'That reaction is not available.',
      'message-not-reportable':'That message cannot be reported.',
      'protected-message':'System messages cannot be removed.'
    };
    return map[code]||error?.payload?.message||code.replace(/-/g,' ')||'Something went wrong. Please try again.';
  }
  async function request(action,extra={}) {
    const account=readAccount();
    if(!account)throw Object.assign(new Error('unauthorized'),{payload:{error:'unauthorized'}});
    state.account=account;
    let response,data;
    try {
      response=await fetch(API,{
        method:'POST',
        headers:{'Content-Type':'application/json'},
        cache:'no-store',
        body:JSON.stringify({action,username:account.username,account_token:account.account_token,...extra})
      });
      data=await response.json();
    } catch (_) {
      throw Object.assign(new Error('account-service-unavailable'),{payload:{error:'account-service-unavailable'}});
    }
    if(!response.ok||data?.ok===false){
      const error=new Error(data?.error||'chat-request-failed');
      error.payload=data;
      error.status=response.status;
      throw error;
    }
    return data;
  }
  function element(tag,className,text) {
    const node=document.createElement(tag);
    if(className)node.className=className;
    if(text!==undefined&&text!==null)node.textContent=String(text);
    return node;
  }
  function button(text,className,handler,title='') {
    const node=element('button',className,text);
    node.type='button';
    if(title)node.title=title;
    node.addEventListener('click',handler);
    return node;
  }
  function fmtTime(value) {
    const date=new Date(Number(value)||Date.now());
    return date.toLocaleTimeString([], {hour:'numeric',minute:'2-digit'});
  }
  function fmtDate(value) {
    const date=new Date(Number(value)||Date.now());
    return date.toLocaleString();
  }
  function currentMember() {
    return state.boot?.members?.find(member=>member.username===state.boot.user)||null;
  }
  function badgeDefinition(id) {
    return ROLE_BADGES[id]||state.boot?.badge_catalog?.find(item=>item.id===id)||null;
  }
  function badgeNode(id) {
    const def=badgeDefinition(id);
    if(!def)return null;
    const node=element('span','role-badge '+(def.kind||'award-badge'),(def.icon||'✦')+' '+(def.name||id));
    node.title=def.description||def.name||id;
    if(def.kind==='owner')node.classList.add('owner');
    else if(def.kind==='mod')node.classList.add('mod');
    else if(def.kind==='temp-mod')node.classList.add('temp-mod');
    else node.className='award-badge';
    return node;
  }
  function shortBadgeNodes(ids,limit=3) {
    const wrap=element('span','badges');
    (ids||[]).slice(0,limit).forEach(id=>{
      const def=badgeDefinition(id);
      if(!def)return;
      const n=element('span','member-badge',def.icon||'✦');
      n.title=def.name||id;
      wrap.appendChild(n);
    });
    return wrap;
  }
  function memberRoleLabel(role) {
    return role==='owner'?'Owner':role==='admin'?'Admin':role==='mod'?'Mod':role==='temp_mod'?'Temp Mod':'Member';
  }
  function renderIdentity() {
    if(!state.boot)return;
    $('chat-current-user').textContent=state.boot.user||state.account?.username||'Cosmic member';
    const badgeWrap=$('chat-current-badges');
    badgeWrap.replaceChildren();
    const roleBadge=state.boot.role_badge;
    if(roleBadge)badgeWrap.appendChild(badgeNode(roleBadge.id)||element('span','role-badge',roleBadge.icon+' '+roleBadge.name));
    (state.boot.badges||[]).slice(0,2).forEach(item=>{
      const node=badgeNode(item.badge_id);
      if(node)badgeWrap.appendChild(node);
    });
    $('chat-staff-tools').hidden=!['owner','admin','mod','temp_mod'].includes(state.role);
  }
  function renderSidebar() {
    if(!state.boot)return;
    const nav=$('chat-channel-nav');
    nav.replaceChildren();
    let category='';
    for(const channel of state.boot.channels||[]){
      if(category!==channel.category){
        category=channel.category;
        nav.appendChild(element('div','channel-category',category));
      }
      const row=button('','channel-button'+(state.channel===channel.id&&!state.peer?' active':''),()=>{
        state.channel=channel.id;state.peer='';state.replyTo=null;renderSidebar();renderChannelHeader();loadMessages(true).catch(showRequestError);
      });
      row.setAttribute('aria-pressed',String(state.channel===channel.id&&!state.peer));
      row.append(element('span','channel-symbol',channel.id==='announcements'?'◈':channel.id==='mod-chat'?'♧':'#'));
      row.appendChild(element('span','channel-name',channel.name));
      if(channel.locked)row.appendChild(element('span','channel-meta','🔒'));
      nav.appendChild(row);
    }
    const list=$('chat-dm-list');
    list.replaceChildren();
    const conversations=state.boot.conversations||[];
    if(!conversations.length)list.appendChild(element('p','placeholder','Start a private conversation from Members.'));
    conversations.forEach(item=>{
      const node=button('', 'dm-button'+(state.channel==='dm'&&state.peer===item.peer?' active':''),()=>{
        openDM(item.peer).catch(showRequestError);
      });
      node.appendChild(element('span','dm-avatar',(item.peer||'?').slice(0,2).toUpperCase()));
      node.appendChild(element('span','dm-name',item.peer));
      list.appendChild(node);
    });
    const count=(state.boot.members||[]).length;
    $('chat-member-count').textContent=count+' Cosmic member'+(count===1?'':'s');
    $('chat-online-count').textContent=(state.boot.members||[]).filter(member=>member.online).length+' online';
    renderMembers();
    renderIdentity();
  }
  function renderMembers() {
    const list=$('chat-member-list');
    if(!state.boot){list.replaceChildren(element('p','placeholder','Loading members…'));return;}
    const query=$('chat-member-search').value.trim().toLowerCase();
    const members=(state.boot.members||[]).filter(member=>member.username.includes(query)).sort((a,b)=>{
      if(a.role!==b.role){
        const rank={owner:0,admin:1,mod:2,temp_mod:3,member:4};
        return rank[a.role]-rank[b.role];
      }
      return Number(b.online)-Number(a.online)||a.username.localeCompare(b.username);
    });
    list.replaceChildren();
    if(!members.length){list.appendChild(element('p','placeholder','No matching members.'));return;}
    members.forEach(member=>{
      const row=element('div','member-row');
      const avatar=element('span','member-pip',member.username.slice(0,2).toUpperCase());
      const pip=element('span','online-pip'+(member.online?' online':''));
      avatar.appendChild(pip);
      const data=element('div','member-data');
      data.appendChild(element('div','member-name',member.username));
      data.appendChild(element('div','member-sub',memberRoleLabel(member.role)+(member.warnings?' · '+member.warnings+' warning(s)':'')));
      data.appendChild(shortBadgeNodes(member.badges,4));
      row.append(avatar,data);
      if(member.username!==state.boot.user){
        row.appendChild(button('✉','member-dm',()=>openDM(member.username).catch(showRequestError),'Message '+member.username));
      }
      list.appendChild(row);
    });
  }
  function renderChannelHeader() {
    const title=$('chat-channel-title');
    const icon=$('chat-channel-icon');
    const compose=$('chat-message-input');
    let activeChannel=(state.boot?.channels||[]).find(channel=>channel.id===state.channel);
    if(state.peer){
      title.textContent=state.peer;
      icon.textContent='✉';
      $('chat-channel-topic').textContent='Private direct message · only you and '+state.peer+' can read this conversation.';
      compose.placeholder='Message @'+state.peer;
    } else {
      title.textContent=activeChannel?.name||state.channel;
      icon.textContent=state.channel==='announcements'?'◈':state.channel==='mod-chat'?'♧':'#';
      $('chat-channel-topic').textContent=activeChannel?.topic||activeChannel?.description||CHANNEL_COPY[state.channel]||'Cosmic community chat.';
      compose.placeholder='Message #'+(activeChannel?.name||state.channel);
    }
    const isStaff=['owner','mod','temp_mod'].includes(state.role);
    const restricted=!state.peer&&['announcements','mod-chat'].includes(state.channel)&&!isStaff;
    const active=activeChannel;
    const locked=!state.peer&&(active?.locked)&&!isStaff;
    const muted=!!state.boot?.mute&&Number(state.boot.mute.expires_at)>Date.now();
    const disabled=restricted||locked||muted||state.banned;
    compose.disabled=disabled;
    $('chat-send').disabled=disabled||(!compose.value.trim()&&!state.pendingAttachment)||state.loading||state.preparingAttachment;
    $('chat-image-button').disabled=disabled||state.loading||state.preparingAttachment;
    if(state.banned){
      $('chat-compose-note').textContent='This account is banned from Cosmic Chat.';
    }else if(muted){
      $('chat-compose-note').textContent='Muted: '+(state.boot.mute.reason||'moderator action')+' · until '+fmtDate(state.boot.mute.expires_at);
    }else if(restricted){
      $('chat-compose-note').textContent='Only Cosmic staff can post in this channel.';
    }else if(locked){
      $('chat-compose-note').textContent='This channel is locked by the moderators.';
    }else if(active?.slowmode&&!isStaff&&!state.peer){
      $('chat-compose-note').textContent='Slowmode: one message every '+active.slowmode+' seconds.';
    }else{
      $('chat-compose-note').textContent='Be kind. Profanity is filtered automatically. Never share private information.';
    }
    if(active?.locked&&!isStaff&&!state.peer)title.textContent=(active.name||state.channel)+' 🔒';
    renderReplyBar();
  }
  function renderReplyBar() {
    const bar=$('chat-reply-bar');
    bar.replaceChildren();
    if(!state.replyTo){bar.hidden=true;return;}
    bar.hidden=false;
    bar.appendChild(element('strong','', 'Replying to '+state.replyTo.username+':'));
    bar.appendChild(element('span','',state.replyTo.content));
    bar.appendChild(button('×','reply-cancel',()=>{state.replyTo=null;renderReplyBar();},'Cancel reply'));
  }
  function readFileAsDataURL(file) {
    return new Promise((resolve,reject)=>{
      const reader=new FileReader();
      reader.onload=()=>typeof reader.result==='string'?resolve(reader.result):reject(new Error('invalid-image'));
      reader.onerror=()=>reject(new Error('invalid-image'));
      reader.readAsDataURL(file);
    });
  }
  function canvasToBlob(canvas,quality) {
    return new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',quality));
  }
  async function prepareChatImage(file) {
    if(!file||!String(file.type||'').startsWith('image/'))throw new Error('invalid-image');
    if(file.size>18*1024*1024)throw new Error('image-too-large');
    if(file.type==='image/gif') {
      if(file.size>420*1024)throw new Error('image-too-large');
      const dataURL=await readFileAsDataURL(file);
      if(dataURL.length>MAX_CHAT_IMAGE_DATA_URL)throw new Error('image-too-large');
      return {data_url:dataURL,name:String(file.name||'image.gif').slice(0,160),mime_type:'image/gif',bytes:file.size};
    }
    if(!['image/jpeg','image/jpg','image/png','image/webp'].includes(file.type))throw new Error('invalid-image');
    if(typeof createImageBitmap!=='function')throw new Error('invalid-image');
    let bitmap;
    try{bitmap=await createImageBitmap(file)}catch(_){throw new Error('invalid-image')}
    try{
      if(bitmap.width*bitmap.height>36*1024*1024)throw new Error('image-too-large');
      let scale=Math.min(1,1440/bitmap.width,1440/bitmap.height);
      const canvas=document.createElement('canvas');
      const context=canvas.getContext('2d',{alpha:false});
      if(!context)throw new Error('invalid-image');
      for(let pass=0;pass<8;pass++){
        canvas.width=Math.max(1,Math.round(bitmap.width*scale));
        canvas.height=Math.max(1,Math.round(bitmap.height*scale));
        context.fillStyle='#fff';context.fillRect(0,0,canvas.width,canvas.height);
        context.drawImage(bitmap,0,0,canvas.width,canvas.height);
        for(const quality of [0.84,0.76,0.68,0.60,0.54]){
          const blob=await canvasToBlob(canvas,quality);
          if(!blob)continue;
          if(blob.size<=MAX_CHAT_IMAGE_BINARY_BYTES){
            const dataURL=await readFileAsDataURL(blob);
            if(dataURL.length<=MAX_CHAT_IMAGE_DATA_URL)return {data_url:dataURL,name:String(file.name||'image').slice(0,160),mime_type:'image/jpeg',bytes:blob.size};
          }
        }
        scale*=0.82;
      }
    }finally{bitmap.close?.()}
    throw new Error('image-too-large');
  }
  function renderAttachmentPreview() {
    const preview=$('chat-attachment-preview');
    preview.replaceChildren();
    if(state.preparingAttachment){
      preview.hidden=false;
      preview.appendChild(element('span','chat-attachment-name','Preparing image…'));
      return;
    }
    const attachment=state.pendingAttachment;
    if(!attachment){preview.hidden=true;return;}
    const thumb=element('img','chat-attachment-thumb');
    thumb.src=attachment.data_url;thumb.alt='Image selected to send';
    const name=element('span','chat-attachment-name',attachment.name+' · '+Math.max(1,Math.round(attachment.bytes/1024))+' KB');
    preview.append(thumb,name,button('Remove','chat-attachment-remove',()=>{
      state.pendingAttachment=null;renderAttachmentPreview();adjustInput();
    },'Remove the selected image'));
    preview.hidden=false;
  }
  async function loadMessageAttachment(wrapper) {
    if(!wrapper?.isConnected||wrapper.dataset.loadState==='loading'||wrapper.dataset.loadState==='loaded')return;
    const image=wrapper.querySelector('img[data-message-image]');
    const status=wrapper.querySelector('.message-image-status');
    const messageId=wrapper.dataset.messageId||'';
    const peer=wrapper.dataset.peer||'';
    const owner=String(readAccount()?.username||'');
    const cacheKey=owner+':'+messageId;
    if(!messageId||!image||!status)return;
    wrapper.dataset.loadState='loading';
    status.textContent='Loading image…';
    try{
      let dataURL=state.attachmentCache.get(cacheKey);
      if(!dataURL){
        const result=await request('attachment',{message_id:messageId,peer});
        dataURL=result.attachment;
        if(typeof dataURL!=='string'||!/^data:image\/(?:jpeg|png|webp|gif);base64,/.test(dataURL))throw new Error('invalid-image');
        state.attachmentCache.set(cacheKey,dataURL);
      }
      if(!wrapper.isConnected)return;
      image.onload=()=>{
        if(!wrapper.isConnected)return;
        image.hidden=false;wrapper.classList.add('image-loaded');wrapper.dataset.loadState='loaded';
      };
      image.onerror=()=>{
        wrapper.dataset.loadState='error';
        status.replaceChildren(element('span','','Could not display this image. '),button('Retry','image-retry',()=>loadMessageAttachment(wrapper).catch(()=>{}),'Retry loading the image'));
        status.hidden=false;
      };
      image.src=dataURL;
      if(image.complete&&image.naturalWidth){image.hidden=false;wrapper.classList.add('image-loaded');wrapper.dataset.loadState='loaded';}
    }catch(error){
      if(!wrapper.isConnected)return;
      wrapper.dataset.loadState='error';
      status.replaceChildren(element('span','',messageFor(error)+' '),button('Retry','image-retry',()=>loadMessageAttachment(wrapper).catch(()=>{}),'Retry loading the image'));
      status.hidden=false;
    }
  }
  function observeMessageAttachments(list) {
    const wrappers=list.querySelectorAll('.message-attachment[data-message-id]');
    if(!wrappers.length)return;
    if(typeof IntersectionObserver==='function'){
      if(!state.attachmentObserver){
        state.attachmentObserver=new IntersectionObserver(entries=>{
          entries.forEach(entry=>{
            if(!entry.isIntersecting)return;
            state.attachmentObserver?.unobserve(entry.target);
            loadMessageAttachment(entry.target).catch(()=>{});
          });
        },{root:list,rootMargin:'180px 0px'});
      }else state.attachmentObserver.disconnect();
      wrappers.forEach(wrapper=>state.attachmentObserver.observe(wrapper));
    }else wrappers.forEach(wrapper=>loadMessageAttachment(wrapper).catch(()=>{}));
  }
  function renderMessages(forceScroll=false) {
    const list=$('chat-messages');
    const fingerprint=state.messages.map(message=>message.id+':'+(message.edited_at||'')+':'+message.content+':'+(message.has_attachment?1:0)+':'+(message.pinned?1:0)+':'+(message.reactions||[]).map(r=>r.emoji+r.count+r.mine).join(',')).join('|');
    if(!forceScroll&&fingerprint===state.fingerprint)return;
    const nearBottom=list.scrollHeight-list.scrollTop-list.clientHeight<130;
    state.fingerprint=fingerprint;
    state.attachmentObserver?.disconnect();
    list.replaceChildren();
    if(state.historyAvailable){
      const historyButton=button(state.historyLoading?'Loading older messages…':'↑ Load older messages','history-load',()=>loadOlderMessages().catch(showRequestError),'Load earlier messages from this channel');
      historyButton.disabled=state.historyLoading;
      list.appendChild(historyButton);
    }
    if(!state.messages.length){
      const intro=element('div','welcome-card');
      intro.appendChild(element('span','welcome-icon',state.peer?'✉':'🌠'));
      intro.appendChild(element('h2','',state.peer?'Start a private conversation':'Welcome to #'+(state.boot?.channels?.find(c=>c.id===state.channel)?.name||state.channel)));
      intro.appendChild(element('p','',state.peer?'Direct messages are visible only to the two participating accounts.':'Keep it friendly, share discoveries, and help other members.'));
      list.appendChild(intro);
    } else {
      const byId=new Map(state.messages.map(message=>[message.id,message]));
      state.messages.forEach(message=>{
        const item=element('article','message'+(message.is_system?' is-system':''));
        if(message.is_system){
          item.appendChild(element('div','message-avatar','☄'));
        } else {
          item.appendChild(element('div','message-avatar',message.username.slice(0,2).toUpperCase()));
        }
        const body=element('div','message-body');
        const meta=element('div','message-meta');
        const name=element('span','message-name',message.is_system?'Cosmic System':message.username);
        meta.appendChild(name);
        for(const id of (message.badges||[]).slice(0,4)){
          const badge=badgeNode(id);
          if(badge)meta.appendChild(badge);
        }
        if(message.is_system)meta.appendChild(element('span','role-badge','SYSTEM'));
        meta.appendChild(element('time','message-time',fmtTime(message.created_at)));
        meta.lastChild.dateTime=new Date(message.created_at).toISOString();
        if(message.edited_at)meta.appendChild(element('span','edited-tag','(edited)'));
        if(message.pinned)meta.appendChild(element('span','edited-tag','📌 pinned'));
        body.appendChild(meta);
        if(message.reply_to){
          const original=byId.get(message.reply_to);
          body.appendChild(element('div','reply-preview',original?'↳ '+original.username+': '+(original.content?original.content.slice(0,160):(original.has_attachment?'📷 Image attachment':'replied to a message')):'↳ replied to a message'));
        }
        if(message.content)body.appendChild(element('div','message-content',message.content));
        if(message.has_attachment){
          const attachment=element('div','message-attachment');
          attachment.dataset.messageId=message.id;
          attachment.dataset.peer=state.peer||'';
          const image=element('img','');
          image.dataset.messageImage='1';
          image.alt='Image attachment from @'+message.username;
          image.loading='lazy';image.decoding='async';image.hidden=true;image.referrerPolicy='no-referrer';
          const status=element('span','message-image-status','Image attachment · loading when visible');
          attachment.append(image,status);
          body.appendChild(attachment);
        }
        const reactions=element('div','reactions');
        (message.reactions||[]).forEach(reaction=>{
          const node=button(reaction.emoji+' '+reaction.count,'reaction'+(reaction.mine?' mine':''),()=>{
            request('react',{message_id:message.id,emoji:reaction.emoji,peer:state.peer}).then(()=>loadMessages(false)).catch(showRequestError);
          });
          reactions.appendChild(node);
        });
        QUICK_REACTIONS.slice(0,4).forEach(emoji=>{
          const exists=(message.reactions||[]).some(reaction=>reaction.emoji===emoji);
          if(!exists){
            reactions.appendChild(button(emoji,'reaction-add',()=>{
              request('react',{message_id:message.id,emoji,peer:state.peer}).then(()=>loadMessages(false)).catch(showRequestError);
            }));
          }
        });
        if(reactions.childNodes.length)body.appendChild(reactions);
        if(!message.is_system){
          const actions=element('div','message-actions');
          actions.appendChild(button('↩ Reply','message-action',()=>{
            state.replyTo={id:message.id,username:message.username,content:message.content.slice(0,180)||(message.has_attachment?'📷 Image attachment':'')};
            renderReplyBar();$('chat-message-input').focus();
          }));
          if(message.username===state.boot.user&&Date.now()-message.created_at<15*60*1000){
            actions.appendChild(button('Edit','message-action',async()=>{
              const updated=prompt('Edit your message',message.content);
              if(updated===null)return;
              try{const result=await request('edit',{message_id:message.id,content:updated});state.messages=state.messages.map(item=>item.id===message.id?{...item,content:result.content,edited_at:result.edited_at}:item);state.fingerprint='';await loadMessages(false);banner(result.filtered?'Message updated; inappropriate language was filtered.':'Message updated.');}
              catch(error){showRequestError(error);}
            }));
          }
          if(message.username===state.boot.user||['owner','mod','temp_mod'].includes(state.role)){
            actions.appendChild(button('Delete','message-action',async()=>{
              if(!confirm('Delete this message?'))return;
              try{await request('delete',{message_id:message.id,peer:state.peer});state.messages=state.messages.filter(item=>item.id!==message.id);state.fingerprint='';await loadMessages(false);banner('Message deleted.');}
              catch(error){showRequestError(error);}
            }));
          } else {
            actions.appendChild(button('Report','message-action',async()=>{
              if(!confirm('Report this message to Cosmic moderators?'))return;
              try{await request('report',{message_id:message.id,peer:state.peer,reason:'Reported by member'});banner('Message report sent to moderators.');}
              catch(error){showRequestError(error);}
            }));
          }
          if(['owner','mod'].includes(state.role)){
            actions.appendChild(button(message.pinned?'Unpin':'Pin','message-action',async()=>{
              try{const result=await request('command',{content:'/'+(message.pinned?'unpin':'pin')+' '+message.id,channel:state.channel,peer:state.peer});banner(result.system_message);await loadMessages(false);}
              catch(error){showRequestError(error);}
            }));
          }
          body.appendChild(actions);
        }
        item.appendChild(body);
        list.appendChild(item);
      });
    }
    observeMessageAttachments(list);
    if(forceScroll||nearBottom)list.scrollTop=list.scrollHeight;
  }
  async function loadMessages(forceScroll=false) {
    if(!state.initialized||state.banned)return;
    const channelKey=state.peer?'dm:'+state.peer:state.channel;
    const sameChannel=state.loadedChannelKey===channelKey;
    const previous=state.messages;
    const response=await request('messages',{channel:state.channel,peer:state.peer});
    if(!response.ok)throw Object.assign(new Error(response.error||'chat-request-failed'),{payload:response});
    const incoming=response.messages||[];
    if(sameChannel&&state.historyLoaded&&incoming.length){
      const first=incoming[0];
      const older=previous.filter(message=>message.created_at<first.created_at||(message.created_at===first.created_at&&message.id<first.id));
      state.messages=[...older,...incoming];
      state.historyAvailable=older.length>0||incoming.length===80;
    }else{
      state.messages=incoming;
      state.historyAvailable=incoming.length===80;
      if(!sameChannel)state.historyLoaded=false;
    }
    state.loadedChannelKey=channelKey;
    const selected=response.channel||state.channel;
    state.activeSettings={slowmode:response.slowmode||0,locked:!!response.locked,topic:response.topic||''};
    if(!state.peer){
      const channel=state.boot.channels?.find(c=>c.id===selected);
      if(channel){channel.locked=state.activeSettings.locked;channel.slowmode=state.activeSettings.slowmode;channel.topic=state.activeSettings.topic;}
    }
    renderChannelHeader();
    renderMessages(forceScroll);
    setConnection('Connected',true);
  }
  async function loadOlderMessages() {
    if(!state.historyAvailable||state.historyLoading||!state.messages.length)return;
    const list=$('chat-messages');
    const oldHeight=list.scrollHeight,oldTop=list.scrollTop;
    const oldest=state.messages[0];
    state.historyLoading=true;
    const oldButton=list.querySelector('.history-load');
    if(oldButton){oldButton.disabled=true;oldButton.textContent='Loading older messages…';}
    try{
      const result=await request('history',{channel:state.channel,peer:state.peer,before:{created_at:oldest.created_at,id:oldest.id}});
      const incoming=result.messages||[];
      if(incoming.length){
        const existing=new Set(state.messages.map(message=>message.id));
        state.messages=[...incoming.filter(message=>!existing.has(message.id)),...state.messages];
        state.historyLoaded=true;
      }
      state.historyAvailable=!!result.has_more;
      state.fingerprint='';
      renderMessages(false);
      list.scrollTop=oldTop+(list.scrollHeight-oldHeight);
      if(!incoming.length)banner('You have reached the beginning of this conversation.');
    }finally{
      state.historyLoading=false;
      const nextButton=list.querySelector('.history-load');
      if(nextButton){nextButton.disabled=false;nextButton.textContent='↑ Load older messages';}
    }
  }
  async function openDM(peer) {
    const result=await request('dm-start',{peer});
    state.channel='dm';state.peer=result.peer;state.replyTo=null;state.messages=[];state.fingerprint='';state.historyAvailable=false;state.historyLoaded=false;
    if(state.boot){
      state.boot.conversations=state.boot.conversations||[];
      if(!state.boot.conversations.some(item=>item.peer===result.peer))state.boot.conversations.unshift({peer:result.peer,last_message:Date.now()});
    }
    renderSidebar();renderChannelHeader();
    await loadMessages(true);
    $('chat-message-input').focus();
    $('chat-member-toggle').textContent='☷ Members';
  }
  async function sendMessage(event) {
    event.preventDefault();
    const input=$('chat-message-input');
    const content=input.value.trim();
    const attachment=state.pendingAttachment;
    if((!content&&!attachment)||input.disabled||state.loading||state.preparingAttachment)return;
    if(!attachment&&(content.toLowerCase()==='/commands'||content.toLowerCase()==='/help')){
      input.value='';adjustInput();showHelp();return;
    }
    state.loading=true;$('chat-send').disabled=true;
    try{
      if(!attachment&&content.startsWith('/')){
        const result=await request('command',{content,channel:state.channel,peer:state.peer});
        banner(result.system_message||'Command complete.',false,9000);
        if(result.open_dm){await openDM(result.open_dm);}
        if(result.warnings)banner(result.system_message);
        input.value='';adjustInput();
        await refreshBootstrap(false);
        await loadMessages(false);
      } else {
        const result=await request('send',{content,channel:state.channel,peer:state.peer,reply_to:state.replyTo?.id||'',attachment:attachment?.data_url||''});
        input.value='';state.pendingAttachment=null;renderAttachmentPreview();adjustInput();state.replyTo=null;renderReplyBar();
        if(result.filtered)banner('Some language was filtered automatically.');
        if(state.peer&&state.boot&&!state.boot.conversations.some(item=>item.peer===state.peer)){
          state.boot.conversations.unshift({peer:state.peer,last_message:Date.now()});
          renderSidebar();
        }
        await loadMessages(true);
      }
    }catch(error){showRequestError(error);}
    finally{state.loading=false;renderChannelHeader();}
  }
  function adjustInput() {
    const input=$('chat-message-input');
    input.style.height='auto';
    input.style.height=Math.min(input.scrollHeight,150)+'px';
    $('chat-send').disabled=input.disabled||(!input.value.trim()&&!state.pendingAttachment)||state.loading||state.preparingAttachment;
    $('chat-image-button').disabled=input.disabled||state.loading||state.preparingAttachment;
  }
  function showRequestError(error) {
    if(error?.message==='chat-banned'||error?.payload?.error==='chat-banned'){
      state.banned=true;
      banner('This account is banned from Cosmic Chat. Reason: '+(error.payload?.reason||'not provided')+'. Contact a moderator if you believe this is a mistake.',true,0);
      renderChannelHeader();
    } else {
      banner(messageFor(error),true,10000);
    }
  }
  async function refreshBootstrap(keepBanner=true) {
    const response=await request('bootstrap');
    if(!response.ok)throw Object.assign(new Error(response.error||'chat-request-failed'),{payload:response});
    state.boot=response;state.role=response.role||'member';state.initialized=true;state.banned=false;
    renderSidebar();renderChannelHeader();
    if(keepBanner&&response.mute)banner('You are muted until '+fmtDate(response.mute.expires_at)+'. Reason: '+response.mute.reason,true,0);
    else if(keepBanner&&response.warning_count>=2)banner('You have '+response.warning_count+' recent recorded warning(s). Use /warnings to review them.',true,8000);
  }
  function setActiveChannel(id) {
    state.channel=id;state.peer='';state.replyTo=null;state.fingerprint='';state.messages=[];state.historyAvailable=false;state.historyLoaded=false;
    renderSidebar();renderChannelHeader();renderMessages(true);
    loadMessages(true).catch(showRequestError);
  }
  function openModal(title,description='') {
    closeModal();
    const wrap=element('div','chat-modal-wrap');
    wrap.addEventListener('click',event=>{if(event.target===wrap)closeModal();});
    const dialog=element('section','chat-modal');
    dialog.setAttribute('role','dialog');dialog.setAttribute('aria-modal','true');
    const head=element('header','modal-head');
    head.appendChild(element('h2','',title));
    head.appendChild(button('×','modal-close',closeModal,'Close'));
    dialog.appendChild(head);
    if(description)dialog.appendChild(element('p','modal-copy',description));
    const content=element('div','modal-content');
    dialog.appendChild(content);
    wrap.appendChild(dialog);document.body.appendChild(wrap);
    state.modal={wrap,dialog,content};
    document.addEventListener('keydown',onModalKey);
    return content;
  }
  function onModalKey(event){if(event.key==='Escape')closeModal();}
  function closeModal() {
    if(state.modal?.wrap)state.modal.wrap.remove();
    state.modal=null;document.removeEventListener('keydown',onModalKey);
  }
  function addCommandGroup(content,title,description){
    const block=element('section','console-row');
    block.appendChild(element('strong','',title));
    const copy=element('p','',description);
    copy.style.whiteSpace='pre-wrap';
    copy.style.lineHeight='1.65';
    block.appendChild(copy);
    content.appendChild(block);
  }
  function showHelp() {
    const content=openModal('/commands · Cosmic Chat command guide','Command permissions are verified by Cosmic Cloud. Commands are typed into the message box. Replace names, reasons, counts, and IDs with the values you want.');
    addCommandGroup(content,'Everyone','/commands or /help — show this guide\n/whois [@username] — view your profile; staff can inspect members\n/warnings [@username] — view your warning history, or staff can inspect a member\n/badges — list owner-awarded badge IDs\n/block @username — block direct messages\n/unblock @username — remove a DM block\n/dm @username — open a direct message');
    addCommandGroup(content,'Staff only — Temp Mod, Mod, and Owner','/warn @username reason — add a warning\n/mute @username [duration] reason — temporary chat mute (1m–30d)\n/unmute @username — remove a mute');
    addCommandGroup(content,'Mod and Owner only','/ban @username reason — ban from Cosmic Chat only\n/unban @username — remove a chat ban\n/purge [count] — remove up to 50 recent messages you have permission to moderate\n/pin message-id and /unpin message-id — manage pinned messages\n/slowmode 10s, /slowmode 1m, or /slowmode off — set channel slowmode\n/lock [channel] and /unlock [channel] — lock or unlock a channel\n/topic text — set this channel’s topic\n/announce text — post in #announcements\n/modlog [count] — review moderation actions\n/resolve report-id [note] — resolve a message report');
    addCommandGroup(content,'Owner only — roles and badges','/role @username mod — assign Mod\n/role @username temp_mod <duration> — assign Temp Mod for your chosen duration (1m–30d)\n/role @username member — remove the staff role\n/badge @username badge_id — award a cosmetic badge\n/unbadge @username badge_id — remove an awarded badge\n/clearwarnings @username — clear recorded warnings\n\nTemp Mod accepts 1 minute up to 30 days. Examples: 30m, 12h, 3d, or 14d. It expires automatically.');
    const note=element('p','modal-copy','Owner has a permanent crown. Mod and Temp Mod have distinct shield badges. Cosmetic badges are owner-awarded. A chat ban never disables the person’s Cosmic account.');
    content.appendChild(note);
  }

  const CHAT_TOUR_STEPS = [
    {target:'.chat-home-button',title:'Your way home',text:'The Home button beside the Cosmic logo takes you back to the main Cosmic Games page. Use it whenever you want to leave Chat and return to the game library.'},
    {target:'.server-rail',title:'Find Games, YouTube, and Apps',text:'See the row of space icons along the far left (down the left edge on desktop). Click 🎮 for Games, ▶ for Cosmic YouTube, ▦ for Apps, ✧ for Cosmic Studio, or ☄ to return to Chat. Hover an icon on desktop for its name. On a phone, this same icon rail sits just above the channel list.'},
    {target:'.chat-sidebar .server-card',title:'One shared server',text:'Everyone belongs to the same Cosmic Server. No giant list of unrelated servers—just one community.'},
    {target:'#chat-channel-nav',title:'Channels keep things organized',text:'Switch between General, Gaming, Help, Art, Memes, Announcements, and other channels. Staff channels are permission-protected.'},
    {target:'#chat-new-dm',title:'Start a private conversation',text:'Press + beside Direct Messages to search Cosmic accounts and open a one-to-one conversation.'},
    {target:'.channel-header',title:'Channel controls',text:'See the channel topic, open pinned messages, view help, and access member controls from here.'},
    {target:'#chat-messages',title:'The conversation timeline',text:'Messages show role and award badges, reactions, replies, edit controls, and report options. Load older messages when you want more history.'},
    {target:'#chat-compose',title:'Send a message or a command',text:'Write a message and press Enter to send. Use Shift+Enter for a new line. Try /commands to open the full command guide.'},
    {target:'#chat-member-list',title:'Members and badges',text:'See members, their online status, roles, and earned badges. Select the badge collection to learn what each badge means.'},
    {target:'#chat-view-badges',title:'Badges, titles, and levels',text:'Your display name, level, XP, and owner-awarded title or badge appear beside messages. Sending messages earns a small amount of XP. Only the owner can award custom badges and titles.'},
    {target:'#chat-open-staff',title:'Staff moderation tools',text:'The shield opens the moderation console for Owner, Admin, Mod, and Temp Mod. Admins can assign or remove Temp Mod; only the owner controls Admin and Mod roles and awards badges or custom titles.'},
    {target:'#chat-help',title:'You can replay this tour',text:'Use the Tour button in the top bar any time to replay this walkthrough. /commands lists actions your current role is allowed to use.'},
    {target:'#chat-tour-start',title:'Your tour, on your schedule',text:'Cosmic automatically starts this tour during your first two visits to Chat. After that, it stays out of your way. Click Tour in the top bar any time you want a refresher.'}
  ];
  function tourVisible(node){
    if(!node||!node.isConnected)return false;
    const style=getComputedStyle(node);
    return style.display!=='none'&&style.visibility!=='hidden'&&node.getClientRects().length>0;
  }
  function currentChatTourSteps(){
    return CHAT_TOUR_STEPS.filter(step=>{
      const node=document.querySelector(step.target);
      return tourVisible(node)&&(!['#chat-open-staff'].includes(step.target)||['owner','mod','temp_mod'].includes(state.role));
    });
  }
  function closeChatTour(markComplete=true){
    if(state.tourTarget)state.tourTarget.classList.remove('tour-highlight');
    state.tourTarget=null;
    if(state.tourCard)state.tourCard.remove();
    state.tourCard=null;
    if(state.tourKeyHandler)document.removeEventListener('keydown',state.tourKeyHandler);
    state.tourKeyHandler=null;
    if(markComplete){try{localStorage.setItem(TOUR_KEY,'1');}catch(_){}}
  }
  function showChatTourStep(){
    if(state.tourTarget)state.tourTarget.classList.remove('tour-highlight');
    if(state.tourCard)state.tourCard.remove();
    state.tourTarget=null;state.tourCard=null;
    const step=state.tourSteps[state.tourIndex];
    if(!step){closeChatTour(true);return;}
    const target=document.querySelector(step.target);
    if(!tourVisible(target)){
      state.tourSteps.splice(state.tourIndex,1);
      if(!state.tourSteps.length||state.tourIndex>=state.tourSteps.length){closeChatTour(true);return;}
      showChatTourStep();return;
    }
    state.tourTarget=target;
    target.classList.add('tour-highlight');
    target.scrollIntoView({block:'nearest',inline:'nearest',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
    const card=element('section','chat-tour-card');
    card.setAttribute('role','dialog');card.setAttribute('aria-label','Cosmic Chat tour');
    card.appendChild(element('div','tour-eyebrow','COSMIC CHAT · QUICK TOUR'));
    card.appendChild(element('h2','',step.title));
    card.appendChild(element('p','',step.text));
    const controls=element('div','chat-tour-controls');
    controls.appendChild(element('span','tour-step-count',(state.tourIndex+1)+' of '+state.tourSteps.length));
    controls.appendChild(button('Skip','',()=>closeChatTour(true)));
    const back=button('Back','',()=>{
      if(state.tourIndex>0){state.tourIndex--;showChatTourStep();}
    });
    back.disabled=state.tourIndex===0;
    controls.appendChild(back);
    controls.appendChild(button(state.tourIndex===state.tourSteps.length-1?'Finish':'Next','primary',()=>{
      if(state.tourIndex>=state.tourSteps.length-1)closeChatTour(true);
      else{state.tourIndex++;showChatTourStep();}
    }));
    card.appendChild(controls);document.body.appendChild(card);state.tourCard=card;
    const rect=target.getBoundingClientRect();
    if(rect.top>window.innerHeight*.56){card.style.top='54px';card.style.bottom='auto';}
    else{card.style.top='auto';card.style.bottom='14px';}
  }
  function startChatTour(){
    if(!state.initialized||!state.boot)return;
    closeChatTour(false);
    state.tourSteps=currentChatTourSteps();
    state.tourIndex=0;
    state.tourKeyHandler=event=>{if(event.key==='Escape')closeChatTour(true);};
    document.addEventListener('keydown',state.tourKeyHandler);
    showChatTourStep();
  }
  function maybeStartFirstVisitTour(){
    const username=String(state.boot?.user||state.account?.username||'').trim().normalize('NFC').toLowerCase();
    if(!username)return;
    const key=TOUR_AUTO_OPEN_KEY+encodeURIComponent(username);
    let opened=0;
    try{
      opened=Math.max(0,Math.floor(Number(localStorage.getItem(key))||0));
      if(opened>=TOUR_AUTO_OPEN_LIMIT)return;
      // Count authenticated Chat visits, not whether the visitor finished the tour.
      localStorage.setItem(key,String(opened+1));
    }catch(_){
      // Keep the first-use tour helpful when browser storage is restricted.
      if(opened>=TOUR_AUTO_OPEN_LIMIT)return;
    }
    window.setTimeout(()=>{
      const current=String(state.boot?.user||state.account?.username||'').trim().normalize('NFC').toLowerCase();
      if(!state.initialized||current!==username||!readAccount()||state.tourCard)return;
      startChatTour();
    },650);
  }function showBadges() {
    const content=openModal('Cosmic badge collection','Owner-awarded badges are special profile decorations. Only TheDevilAngel can award or remove them. Role badges are assigned automatically by the server.');
    const all=[
      {id:'owner_crown',name:'Owner',icon:'👑',description:'The Cosmic owner.'},
      {id:'moderator_shield',name:'Mod',icon:'🛡️',description:'A trusted chat moderator.'},
      {id:'temp_mod_shield',name:'Temp Mod',icon:'⏳🛡️',description:'A temporary moderator role with an expiry.'},
      ...(state.boot?.badge_catalog||[])
    ];
    const grid=element('div','badge-grid');
    all.forEach(badge=>{
      const card=element('div','badge-card');
      card.appendChild(element('div','badge-icon',badge.icon||'✦'));
      card.appendChild(element('strong','',badge.name||badge.id));
      card.appendChild(element('p','',badge.description||''));
      grid.appendChild(card);
    });
    content.appendChild(grid);
    const cmd=element('p','modal-copy','Award a badge: /badge @username cosmic_star. Remove it: /unbadge @username cosmic_star. Use /badges to see the badge IDs.');
    content.appendChild(cmd);
  }
  async function showNewDM() {
    const content=openModal('Start a direct message','Choose an account from this one Cosmic Server. Members can block DMs from other accounts.');
    const search=element('input','modal-input');
    search.type='search';search.placeholder='Search all Cosmic members…';search.autocomplete='off';
    content.appendChild(search);
    const list=element('div','console-table');
    content.appendChild(list);
    let timer=0,searchVersion=0;
    const draw=async()=>{
      const version=++searchVersion,query=search.value.trim().toLowerCase();
      list.replaceChildren(element('p','placeholder','Searching members…'));
      try{
        const response=await request('member-search',{query});
        if(version!==searchVersion||!state.modal)return;
        list.replaceChildren();
        (response.members||[]).filter(member=>member.username!==state.boot.user).forEach(member=>{
          const row=element('div','console-row');
          row.appendChild(element('strong','',member.username+' · '+memberRoleLabel(member.role)+(member.online?' · online':'')));
          row.appendChild(shortBadgeNodes(member.badges,5));
          row.appendChild(button('Message','modal-button',()=>{closeModal();openDM(member.username).catch(showRequestError);}));
          list.appendChild(row);
        });
        if(!list.childNodes.length)list.appendChild(element('p','placeholder','No matching Cosmic accounts.'));
      }catch(error){
        list.replaceChildren(element('p','placeholder',messageFor(error)));
      }
    };
    search.addEventListener('input',()=>{
      clearTimeout(timer);timer=setTimeout(()=>draw(),180);
    });
    await draw();search.focus();
  }
  async function showStaffConsole() {
    if(!['owner','mod','temp_mod'].includes(state.role))return;
    let data;
    try{data=await request('staff-dashboard');state.lastStaffData=data;}
    catch(error){showRequestError(error);return;}
    const content=openModal('Cosmic moderation console','Chat moderation affects Cosmic Chat only; a chat ban does not disable a person’s Cosmic account. The action log helps staff review moderation.');
    const overview=element('div','console-row');
    overview.appendChild(element('strong','','Open reports: '+(data.reports||[]).filter(r=>r.status==='open').length+' · Active bans: '+(data.bans||[]).length+' · Active mutes: '+(data.mutes||[]).filter(m=>Number(m.expires_at)>Date.now()).length));
    overview.appendChild(element('p','','Use /warn, /mute, /ban, /unban, /purge, and /modlog from the channel message box. Owner-only: role assignment and badge awards.'));
    content.appendChild(overview);
    const reports=element('h3','','Reported messages');reports.style.fontSize='13px';reports.style.margin='16px 0 6px';content.appendChild(reports);
    const reportList=element('div','console-table');
    (data.reports||[]).slice(0,60).forEach(report=>{
      const row=element('div','console-row');
      row.appendChild(element('strong','',report.status.toUpperCase()+' · '+report.channel));
      row.appendChild(element('p','',report.reason+' · @'+report.reporter+' reported @'+report.message_author));
      if(report.message_content)row.appendChild(element('p','', 'Reported content: '+report.message_content));
      row.appendChild(element('p','', 'Report ID: '+report.id+' · '+fmtDate(report.created_at)));
      if(report.status==='open'&&['owner','mod'].includes(state.role)){
        row.appendChild(button('Resolve report','modal-button',async()=>{
          try{
            const result=await request('command',{content:'/resolve '+report.id,channel:state.channel,peer:state.peer});
            banner(result.system_message);closeModal();await showStaffConsole();
          }catch(error){showRequestError(error);}
        }));
      }
      reportList.appendChild(row);
    });
    if(!reportList.childNodes.length)reportList.appendChild(element('p','placeholder','No reports submitted.'));
    content.appendChild(reportList);
    const bans=element('h3','','Active chat bans');bans.style.fontSize='13px';bans.style.margin='16px 0 6px';content.appendChild(bans);
    const banList=element('div','console-table');
    (data.bans||[]).forEach(item=>{
      const row=element('div','console-row');
      row.appendChild(element('strong','',item.username));
      row.appendChild(element('p','',item.reason+' · by '+item.banned_by));
      if(['owner','mod'].includes(state.role))row.appendChild(button('Unban','modal-button',async()=>{
        try{const result=await request('command',{content:'/unban @'+item.username,channel:state.channel,peer:state.peer});banner(result.system_message);closeModal();await showStaffConsole();}
        catch(error){showRequestError(error);}
      }));
      banList.appendChild(row);
    });
    if(!banList.childNodes.length)banList.appendChild(element('p','placeholder','No active chat bans.'));
    content.appendChild(banList);
    const logHead=element('h3','','Recent moderation actions');logHead.style.fontSize='13px';logHead.style.margin='16px 0 6px';content.appendChild(logHead);
    const logList=element('div','console-table');
    (data.logs||[]).slice(0,30).forEach(item=>{
      const row=element('div','console-row');
      row.textContent=fmtDate(item.created_at)+' · '+item.actor+' '+item.action+' '+item.target+(item.reason?' — '+item.reason:'');
      logList.appendChild(row);
    });
    if(!logList.childNodes.length)logList.appendChild(element('p','placeholder','No moderation actions recorded.'));
    content.appendChild(logList);
  }
  async function showPins() {
    try{
      const result=await request('pins',{channel:state.channel,peer:state.peer});
      state.pins=result.pins||[];
      const panel=$('chat-pins');panel.replaceChildren();panel.hidden=!state.pins.length;
      if(!state.pins.length){banner('No pinned messages in this conversation.');return;}
      state.pins.forEach(pin=>{
        const item=element('div','pin-entry');
        item.appendChild(element('strong','',pin.username+' · '+fmtTime(pin.created_at)));
        item.appendChild(element('div','',pin.content));
        panel.appendChild(item);
      });
      panel.hidden=false;
    }catch(error){showRequestError(error);}
  }
  async function insertEmoji() {
    const input=$('chat-message-input'),emoji=QUICK_REACTIONS[Math.floor(Math.random()*QUICK_REACTIONS.length)];
    const start=input.selectionStart??input.value.length,end=input.selectionEnd??input.value.length;
    input.value=input.value.slice(0,start)+emoji+input.value.slice(end);
    input.focus();input.setSelectionRange(start+emoji.length,start+emoji.length);adjustInput();
  }
  function clearSignedOutChat() {
    state.account=null;state.boot=null;state.role='member';state.peer='';
    state.messages=[];state.fingerprint='';state.replyTo=null;state.pins=[];
    state.historyAvailable=false;state.historyLoaded=false;state.historyLoading=false;state.loadedChannelKey='';
    state.loading=false;state.initialized=false;state.banned=false;
    $('chat-current-user').textContent='Signed out';
    $('chat-current-badges').replaceChildren();
    $('chat-staff-tools').hidden=true;
    $('chat-channel-nav').replaceChildren(element('p','placeholder','Sign in to load Cosmic Chat channels.'));
    $('chat-dm-list').replaceChildren(element('p','placeholder','Sign in to view private conversations.'));
    $('chat-member-list').replaceChildren(element('p','placeholder','Sign in to view the community.'));
    const card=element('div','welcome-card');
    card.append(element('span','welcome-icon','☄'),element('h2','','Sign in to continue'),element('p','','Your Cosmic account is signed out on this browser.'));
    $('chat-messages').replaceChildren(card);
    $('chat-message-input').value='';
    state.pendingAttachment=null;state.preparingAttachment=false;state.attachmentCache.clear();renderAttachmentPreview();
    $('chat-image-button').disabled=true;
    $('chat-message-input').disabled=true;
    $('chat-send').disabled=true;
    $('chat-compose-note').textContent='Sign in or create a Cosmic account to continue.';
    setConnection('Sign in required');
    banner('Your account is signed out. Log in or create an account to continue.',false,0);
  }
  async function init(force=false) {
    if(state.loading||state.initialized&&!force)return;
    const generation=state.authGeneration;
    const account=readAccount();
    if(!account){clearSignedOutChat();return;}
    state.loading=true;state.account=account;
    try{
      setConnection('Verifying account');
      await refreshBootstrap(false);
      if(generation!==state.authGeneration||!readAccount())return;
      banner('Welcome to Cosmic Chat, @'+state.boot.user+'. Use /help to see commands.',false,6500);
      renderSidebar();renderChannelHeader();
      await loadMessages(true);
      if(generation!==state.authGeneration||!readAccount())return;
      maybeStartFirstVisitTour();
      if(state.polling)clearInterval(state.polling);
      if(state.rosterPolling)clearInterval(state.rosterPolling);
      state.polling=setInterval(()=>loadMessages(false).catch(error=>{if(error?.status===403||error?.message==='chat-banned')showRequestError(error);}),5000);
      state.rosterPolling=setInterval(()=>refreshBootstrap(false).catch(showRequestError),30000);
    }catch(error){
      if(generation!==state.authGeneration)return;
      if(error?.payload?.error==='chat-banned'||error?.message==='chat-banned'){
        state.banned=true;state.initialized=true;setConnection('Chat access restricted');
        banner('You are banned from Cosmic Chat. Reason: '+(error.payload?.reason||'not provided')+'. The ban does not block the rest of your Cosmic account.',true,0);
      }else{
        setConnection(error?.message==='unauthorized'?'Sign in required':'Connection error');
        if(error?.message!=='unauthorized')banner(messageFor(error),true,0);
      }
    }finally{if(generation===state.authGeneration)state.loading=false;}
  }
  function activateAccount() {
    state.authGeneration+=1;
    state.initialized=false;state.banned=false;state.loading=false;
    if(state.polling){clearInterval(state.polling);state.polling=null;}
    if(state.rosterPolling){clearInterval(state.rosterPolling);state.rosterPolling=null;}
    if(!readAccount()){clearSignedOutChat();return;}
    init(true).catch(showRequestError);
  }


  async function showLeaderboard(){
    const content=openModal('Cosmic leaderboards','Community rankings update from chat activity. Select a row to view that member in the online list.');
    const data=await request('leaderboard');
    const tabs=element('div','console-tabs');
    const list=element('div','console-table');
    content.append(tabs,list);
    const views=[['levels','Highest level'],['messages','Most messages'],['streaks','Highest streak']];
    const draw=key=>{
      tabs.replaceChildren();
      views.forEach(([id,label])=>tabs.appendChild(button(label,'console-tab'+(id===key?' active':''),()=>draw(id))));
      list.replaceChildren();
      (data[key]||[]).forEach((row,index)=>{
        const item=element('button','console-row');
        item.type='button';
        const label=key==='levels'?row.display_name+' · Level '+row.level+' · '+row.xp+' XP':key==='messages'?row.display_name+' · '+row.messages_sent+' messages':row.display_name+' · '+row.streak_days+' 🔥';
        item.textContent=(index+1)+'. '+label;
        item.addEventListener('click',()=>{closeModal();const search=$('chat-member-search');search.value=row.username;renderMembers();});
        list.appendChild(item);
      });
      if(!(data[key]||[]).length)list.appendChild(element('p','placeholder','No rankings yet. Send a few chat messages to start earning XP.'));
    };
    draw('levels');
  }
  async function showFriendsPanel(){
    const content=openModal('Friends & requests','Send one-to-one friend requests. Group DMs are not supported.');
    const data=await request('friend-list');
    const search=element('input','modal-input');search.type='search';search.placeholder='Find a Cosmic username';content.appendChild(search);
    const list=element('div','console-table');content.appendChild(list);
    const draw=()=>{
      list.replaceChildren();
      const friends=new Set(data.friends||[]),incoming=new Set(data.incoming||[]),outgoing=new Set(data.outgoing||[]);
      const members=(state.boot?.members||[]).filter(m=>m.username!==state.boot?.user&&((m.username+' '+m.display_name).toLowerCase().includes(search.value.trim().toLowerCase())));
      members.forEach(member=>{
        const row=element('div','console-row');
        row.appendChild(element('span','',member.display_name||member.username));
        const action=friends.has(member.username)?'Unfriend':incoming.has(member.username)?'Accept request':outgoing.has(member.username)?'Request sent':'Add friend';
        row.appendChild(button(action,'quiet-button',async()=>{
          if(action==='Unfriend'){await request('friend-remove',{username:member.username});data.friends=data.friends.filter(x=>x!==member.username);}
          else if(action==='Accept request'){await request('friend-accept',{username:member.username});data.incoming=data.incoming.filter(x=>x!==member.username);data.friends.push(member.username);}
          else if(action==='Add friend'){await request('friend-request',{username:member.username});data.outgoing.push(member.username);}
          else return;
          draw();
        }));
        row.appendChild(button('DM','quiet-button',()=>{closeModal();showNewDM().catch(showRequestError);}));
        list.appendChild(row);
      });
      if(!members.length)list.appendChild(element('p','placeholder','No matching members.'));
      (data.incoming||[]).filter(name=>!members.some(m=>m.username===name)).forEach(name=>list.appendChild(element('p','placeholder','Friend request from @'+name)));
    };
    search.addEventListener('input',draw);draw();
  }
  function showChatSettings(){
    const content=openModal('Cosmic Chat settings','These display preferences apply to this browser. Account-level profile settings can be saved once your profile is set up.');
    const theme=element('select','modal-input');[['light','Light mode'],['dark','Dark mode']].forEach(([v,l])=>{const o=document.createElement('option');o.value=v;o.textContent=l;theme.appendChild(o);});
    theme.value=localStorage.getItem('cosmicChatThemeV1')||'light';
    const font=element('select','modal-input');[['system','System font'],['rounded','Rounded font'],['serif','Serif font'],['mono','Monospace font']].forEach(([v,l])=>{const o=document.createElement('option');o.value=v;o.textContent=l;font.appendChild(o);});
    font.value=localStorage.getItem('cosmicChatFontV1')||'system';
    const size=element('select','modal-input');[['small','Small messages'],['medium','Medium messages'],['large','Large messages']].forEach(([v,l])=>{const o=document.createElement('option');o.value=v;o.textContent=l;size.appendChild(o);});
    size.value=localStorage.getItem('cosmicChatMessageSizeV1')||'medium';
    content.append(element('label','modal-label','Appearance'),theme,element('label','modal-label','Font'),font,element('label','modal-label','Message size'),size);
    content.appendChild(button('Save display preferences','primary-button',()=>{
      document.body.dataset.chatTheme=theme.value;document.body.dataset.chatFont=font.value;document.body.dataset.chatSize=size.value;
      localStorage.setItem('cosmicChatThemeV1',theme.value);localStorage.setItem('cosmicChatFontV1',font.value);localStorage.setItem('cosmicChatMessageSizeV1',size.value);
      banner('Display preferences saved on this browser.',false,3000);closeModal();
    }));
  }
  function showMentions(){
    const content=openModal('Mentions','Mentions in the messages currently loaded in this channel. @everyone mentions are included when visible.');
    const own=(state.boot?.profile?.display_name||state.boot?.user||state.account?.username||'').toLowerCase();
    const matches=(state.messages||[]).filter(m=>m.username!==(state.boot?.user)&&((m.content||'').toLowerCase().includes('@everyone')||(m.content||'').toLowerCase().includes('@'+own)));
    if(!matches.length)content.appendChild(element('p','placeholder','No mentions in the currently loaded messages.'));
    matches.forEach(m=>content.appendChild(element('p','console-row','@'+m.username+' · '+m.content)));
  }
  $('chat-compose').addEventListener('submit',sendMessage);
  $('chat-image-button').addEventListener('click',()=>{if(!$('chat-image-button').disabled)$('chat-image-input').click();});
  $('chat-image-input').addEventListener('change',async()=>{
    const fileInput=$('chat-image-input'),file=fileInput.files?.[0];fileInput.value='';if(!file)return;
    if($('chat-message-input').disabled||state.banned)return;
    state.preparingAttachment=true;renderAttachmentPreview();renderChannelHeader();
    try{
      state.pendingAttachment=await prepareChatImage(file);
      banner('Image ready to send. You can add a caption or send it by itself.',false,5000);
    }catch(error){banner(messageFor(error),true,9000);}
    finally{state.preparingAttachment=false;renderAttachmentPreview();renderChannelHeader();adjustInput();}
  });
  $('chat-message-input').addEventListener('input',adjustInput);
  $('chat-message-input').addEventListener('keydown',event=>{
    if(event.key==='Enter'&&!event.shiftKey){event.preventDefault();$('chat-compose').requestSubmit();}
  });
  $('chat-member-search').addEventListener('input',renderMembers);
  $('chat-new-dm').addEventListener('click',()=>showNewDM().catch(showRequestError));
  $('chat-open-dms').addEventListener('click',()=>showNewDM().catch(showRequestError));
  $('chat-open-friends').addEventListener('click',()=>showFriendsPanel().catch(showRequestError));
  $('chat-open-leaderboard').addEventListener('click',()=>showLeaderboard().catch(showRequestError));
  $('chat-open-settings').addEventListener('click',showChatSettings);
  $('chat-toggle-online').addEventListener('click',()=>{
    const panel=$('chat-members-panel');if(!panel)return;
    const hidden=panel.dataset.userHidden==='1';panel.dataset.userHidden=hidden?'0':'1';
    panel.hidden=!hidden;root.classList.toggle('chat-hide-members',!hidden);
  });
  $('chat-toggle-mute').addEventListener('click',()=>{
    const muted=document.body.classList.toggle('chat-muted');
    $('chat-toggle-mute').textContent=muted?'🔇':'🔊';
    $('chat-toggle-mute').title=muted?'Unmute chat sounds':'Mute chat sounds';
    try{localStorage.setItem('cosmicChatMutedV1',muted?'1':'0');}catch(_){}
  });
  $('chat-fast-mode').addEventListener('click',()=>{
    const enabled=document.body.classList.toggle('chat-fast-mode');
    $('chat-fast-mode').setAttribute('aria-pressed',String(enabled));
    banner(enabled?'Fast mode enabled: animations and expensive effects are reduced.':'Fast mode disabled.',false,3000);
    try{localStorage.setItem('cosmicChatFastModeV1',enabled?'1':'0');}catch(_){}
  });
  $('chat-open-mentions').addEventListener('click',showMentions);
  $('chat-refresh').addEventListener('click',()=>activateAccount());
  $('chat-help').addEventListener('click',showHelp);
  $('chat-tour-start').addEventListener('click',startChatTour);
  $('chat-view-badges').addEventListener('click',showBadges);
  $('chat-open-staff').addEventListener('click',()=>showStaffConsole().catch(showRequestError));
  $('chat-pins-toggle').addEventListener('click',()=>{if(!$('chat-pins').hidden)$('chat-pins').hidden=true;else showPins();});
  $('chat-member-toggle').addEventListener('click',()=>{
    if(window.matchMedia('(max-width:1120px)').matches){
      state.mobileMembers=!state.mobileMembers;
      $('chat-members-panel').style.display=state.mobileMembers?'flex':'none';
      $('chat-members-panel').style.position=state.mobileMembers?'fixed':'';
      if(state.mobileMembers){$('chat-members-panel').style.inset='85px 10px 10px';$('chat-members-panel').style.zIndex='10000';}
    }else{
      $('chat-members-panel').scrollIntoView({behavior:'smooth',block:'nearest'});
    }
  });
  $('chat-emoji-button').addEventListener('click',insertEmoji);
  function handleAccountChanged(){
    const account=readAccount();
    if(!account||!state.account||account.username!==state.account.username||account.account_token!==state.account.account_token)activateAccount();
  }
  window.addEventListener('cosmic-account-authenticated',activateAccount);
  window.addEventListener('cosmic-account-changed',handleAccountChanged);
  window.addEventListener('cosmic-account-logged-out',activateAccount);
  window.addEventListener('storage',event=>{if(event.key===ACCOUNT_KEY||event.key==='cosmicCurrentUserV1'||event.key===null)activateAccount();});
  $('chat-sign-out').addEventListener('click',()=>{
    if(window.CosmicAccount?.logout)window.CosmicAccount.logout();
    else{
      try{localStorage.removeItem(ACCOUNT_KEY);localStorage.removeItem('cosmicCurrentUserV1');sessionStorage.removeItem('cosmicGamesUnlocked');sessionStorage.removeItem('cosmicReturnFromGame');}catch(_){}
      window.dispatchEvent(new Event('cosmic-account-logged-out'));
      window.dispatchEvent(new Event('cosmic-account-changed'));
    }
    location.href='pages/lessons/lessons.html';
  });
  window.addEventListener('beforeunload',()=>{if(state.polling)clearInterval(state.polling);if(state.rosterPolling)clearInterval(state.rosterPolling);});
  init();
})();
