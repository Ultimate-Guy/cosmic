(() => {
  'use strict';
  if (window.__COSMIC_CHAT_APP__) return;
  window.__COSMIC_CHAT_APP__ = true;

  const API = location.hostname.endsWith('.github.io') ? 'https://cosmicv2.v75ultimate.workers.dev/api/chat' : '/api/chat';
  const API_FALLBACK = 'https://cosmicv2.v75ultimate.workers.dev/api/chat';
  const ACCOUNT_KEY = 'cosmicCloudAccountV1';
  const DEVICE_KEY='cosmicDeviceIdV1';
  const TOUR_KEY = 'cosmicChatTourCompletedV2';
  const TOUR_AUTO_OPEN_KEY = 'cosmicChatTourAutoOpenCountV2:';
  const TOUR_AUTO_OPEN_LIMIT = 2;
  const MAX_CHAT_IMAGE_DATA_URL = 700 * 1024;
  const MAX_CHAT_IMAGE_BINARY_BYTES = 480 * 1024;
  const root = document.getElementById('cosmic-chat-app');
  if (!root) return;

  const $ = id => document.getElementById(id);
  const safe = value => String(value ?? '').replace(/[&<>\"]/g, c => ({'&':'&','<':'<','>':'>','"':'"',"'":"\\'"}[c]));
  const state = {
    account:null, boot:null, role:'member', channel:'general', peer:'',
    messages:[], fingerprint:'', replyTo:null, polling:null, rosterPolling:null, socket:null, socketGeneration:0, socketRetry:null, lastRealtimeSync:0,
    loading:false, preparingAttachment:false, pendingAttachment:null, attachmentCache:new Map(), avatarCache:new Map(), attachmentObserver:null, initialized:false, banned:false, historyAvailable:false, historyLoaded:false, historyLoading:false, loadedChannelKey:'', bannerTimer:null, modal:null,
    lastStaffData:null, pins:[], mobileMembers:false, tourSteps:[], tourIndex:0, tourCard:null, tourTarget:null, tourKeyHandler:null,
    authGeneration:0, channelGeneration:0, messageLoadSequence:0, historyLoadSequence:0, memberSearchSequence:0,
    emojiPicker:null, emojiPickerOutsideHandler:null, emojiPickerKeyHandler:null,
    voice:{callId:'',peer:'',role:'',pc:null,stream:null,polling:null,offerSent:false,answerSent:false,processing:false},
    voiceListPoll:null,voiceListLoading:false,incomingVoicePrompt:''
  };
  const ROLE_BADGES = {
    owner_crown:{name:'Owner',icon:'👑',kind:'owner'},
    admin_shield:{name:'Admin',icon:'🛡️',kind:'admin'},
    moderator_shield:{name:'Mod',icon:'🛡️',kind:'mod'},
    temp_mod_shield:{name:'Temp Mod',icon:'⏳🛡️',kind:'temp-mod'}
  };
  const QUICK_REACTIONS = ['👍','❤️','😂','🎉','🔥','👀','🤝'];
  const EMOJI_PICKER_ITEMS = ['😀','😄','😂','🥹','😍','🤔','😎','😭','😡','😴','🥳','🤯','👍','👎','👏','🙌','🙏','❤️','💙','💜','🔥','✨','🎉','🚀','🌟','☄️','🎮','👀','🤝','💯','✅','❌'];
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
  async function ensureCloudProfileForPasswordRecovery(){
    if(window.CosmicCloudProfile?.sync)return window.CosmicCloudProfile;
    await new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      script.src='scripts/cosmic-cloud-profile.js?build=cosmic-cloud-sync-safe-v3';
      script.async=true;
      script.onload=resolve;
      script.onerror=()=>reject(new Error('save-sync-unavailable'));
      (document.head||document.documentElement).appendChild(script);
    });
    if(!window.CosmicCloudProfile?.sync)throw new Error('save-sync-unavailable');
    return window.CosmicCloudProfile;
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
      'dm-disabled':'This member does not accept direct messages from your account.',
      'dm-user-not-found':'That Cosmic account could not be found.',
      'friend-requests-disabled':'This member has disabled friend requests.',
      'friend-requests-limited':'This member only accepts friend requests from people they have messaged.',
      'friend-request-not-found':'That friend request is no longer pending.',
      'invalid-target':'Choose another valid Cosmic username.',
      'member-not-found':'That Cosmic member could not be found.',
      'unknown-channel':'That chat channel does not exist.',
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
    const headers=()=>{
      const h=new Headers({'Content-Type':'application/json'});
      const id=String(window.__COSMIC_DEVICE_ID__||localStorage.getItem(DEVICE_KEY)||'').trim();
      if(/^[a-f0-9]{32}$/i.test(id))h.set('X-Cosmic-Device',id);
      return h;
    };
    const endpoints=API===API_FALLBACK?[API]:[API,API_FALLBACK];
    let response=null,data=null,lastError=null;
    for(let index=0;index<endpoints.length;index++){
      try{
        response=await fetch(endpoints[index],{method:'POST',headers:headers(),credentials:'include',cache:'no-store',body:JSON.stringify({action,...extra,username:account.username,account_token:account.account_token})});
        data=await response.json();
        if(index===0&&endpoints.length>1&&(response.status===404||response.status===405||response.status>=500))continue;
        break;
      }catch(error){
        lastError=error;
        if(index===endpoints.length-1)break;
      }
    }
    if(!response||!data){
      throw Object.assign(new Error('account-service-unavailable'),{payload:{error:'account-service-unavailable',cause:String(lastError||'network-error')}});
    }
    if(!response.ok||data?.ok===false){
      if(data?.error==='site-banned'||data?.banned===true)window.__COSMIC_SHOW_SITE_BAN__?.(data);
      const error=new Error(data?.error||'chat-request-failed');
      error.payload=data;error.status=response.status;throw error;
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
    node.addEventListener('click',event=>{
      if(node.disabled)return;
      let result;
      try{result=handler?.(event);}
      catch(error){showRequestError(error);return;}
      if(result&&typeof result.then==='function'){
        node.disabled=true;
        Promise.resolve(result).catch(showRequestError).finally(()=>{if(node.isConnected)node.disabled=false;});
      }
    });
    return node;
  }

  const CHAT_ROLE_RANK={member:0,temp_mod:1,mod:2,admin:3,owner:4};
  function canDeleteMessage(message){
    if(message.username===state.boot?.user)return true;
    return (CHAT_ROLE_RANK[state.role]??0)>(CHAT_ROLE_RANK[message.role]??0);
  }
  function activeChannelKey(){return state.peer?'dm:'+state.peer:state.channel;}
  function fmtTime(value) {
    const timestamp=Number(value)||Date.now();
    const date=new Date(timestamp);
    return date.toLocaleString([], {dateStyle:'medium',timeStyle:'short'});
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
  function chatDisplayName(username,fallback='') {
    const key=String(username||'').normalize('NFC').trim().toLowerCase();
    return state.boot?.personal_nicknames?.[key]||fallback||username||'Cosmic member';
  }
  function applyChatTheme(){document.body.dataset.chatTheme=window.CosmicColorMode?.getMode()||(localStorage.getItem('cosmic-color-mode')==='light'?'light':'dark');}
  function renderIdentity() {
    if(!state.boot)return;
    $('chat-current-user').textContent=state.boot.profile?.display_name||state.boot.user||state.account?.username||'Cosmic member';
    $('chat-current-user').style.color=state.boot.profile?.name_color||'';
    const p=state.boot.profile||{};
    applyChatTheme();
    document.body.dataset.chatFont=p.font_family||localStorage.getItem('cosmicChatFontV1')||'system';
    document.body.dataset.chatSize=p.message_size||localStorage.getItem('cosmicChatMessageSizeV1')||'medium';
    const ownAvatar=$('chat-user')?.querySelector('.avatar');
    if(ownAvatar){ownAvatar.style.setProperty('--profile-name-color',p.name_color||'#c52ac5');if(p.has_avatar)loadProfileAvatar(state.boot.user,ownAvatar);}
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
        setActiveChannel(channel.id);
      });
      row.setAttribute('aria-pressed',String(state.channel===channel.id&&!state.peer));
      row.append(element('span','channel-symbol',channel.id==='announcements'?'◈':channel.id==='mod-chat'?'♧':'#'));
      row.appendChild(element('span','channel-name',channel.name));
      if(channel.locked)row.appendChild(element('span','channel-meta','🔒'));
      nav.appendChild(row);
    }
    const communityList=$('chat-community-list');
    communityList.replaceChildren();
    const communities=state.boot.communities||[];
    if(!communities.length)communityList.appendChild(element('p','placeholder','Create a private community or accept an invitation.'));
    communities.forEach(community=>{
      communityList.appendChild(element('div','channel-category',community.name));
      (community.channels||[]).forEach(channel=>{
        const active=state.channel==='community:'+community.id+':'+channel.channel_id;
        const node=button('','dm-button'+(active?' active':''),()=>setActiveChannel('community:'+community.id+':'+channel.channel_id));
        node.appendChild(element('span','dm-avatar','🔒'));
        node.appendChild(element('span','dm-name','#'+channel.name));
        communityList.appendChild(node);
      });
    });
    const pendingInvites=state.boot.community_invites||[];
    if(pendingInvites.length){
      communityList.appendChild(element('div','channel-category','COMMUNITY INVITES'));
      pendingInvites.forEach(invite=>{
        const row=element('div','friend-row');
        row.appendChild(element('span','friend-handle',invite.name+' · from @'+invite.invited_by));
        row.appendChild(button('Accept','modal-button primary',async()=>{
          await request('community-accept',{community_id:invite.community_id,invite_id:invite.id});
          await refreshBootstrap(false);banner('Joined '+invite.name+'.');renderSidebar();
        }));
        row.appendChild(button('Decline','modal-button',async()=>{
          await request('community-decline',{community_id:invite.community_id,invite_id:invite.id});
          await refreshBootstrap(false);renderSidebar();
        }));
        communityList.appendChild(row);
      });
    }
    const list=$('chat-dm-list');
    list.replaceChildren();
    const groups=state.boot.groups||[];
    const acceptedGroups=groups.filter(group=>group.status==='accepted');
    if(acceptedGroups.length){
      list.appendChild(element('div','channel-category','GROUP CONVERSATIONS'));
      acceptedGroups.forEach(group=>{
        const active=state.channel==='group:'+group.id;
        const node=button('', 'dm-button'+(active?' active':''),()=>openGroup(group).catch(showRequestError));
        node.appendChild(element('span','dm-avatar','👥'));
        node.appendChild(element('span','dm-name',group.name||'Group conversation'));
        list.appendChild(node);
      });
    }
    const conversations=state.boot.conversations||[];
    if(!conversations.length&&!acceptedGroups.length)list.appendChild(element('p','placeholder','Start a private or group conversation from this panel.'));
    if(conversations.length)list.appendChild(element('div','channel-category','DIRECT MESSAGES'));
    conversations.forEach(item=>{
      const node=button('', 'dm-button'+(state.channel==='dm'&&state.peer===item.peer?' active':''),()=>{
        openDM(item.peer).catch(showRequestError);
      });
      const peerName=chatDisplayName(item.peer,item.peer);
      node.appendChild(element('span','dm-avatar',peerName.slice(0,2).toUpperCase()));
      node.appendChild(element('span','dm-name',peerName));
      list.appendChild(node);
    });
    const count=(state.boot.members||[]).length;
    $('chat-member-count').textContent=count+' Cosmic member'+(count===1?'':'s');
    $('chat-online-count').textContent=(state.boot.members||[]).filter(member=>member.online).length+' online';
    renderMembers();
    renderIdentity();
    renderLivePresence();
    renderCommunityPolls();
  }

  function renderLivePresence() {
    const list = $('chat-presence-list');
    if (!list) return;
    
    const presence = state.boot?.friend_presence || [];
    const friends = state.boot?.friends || [];
    
    if (!presence.length) {
      list.replaceChildren(element('p', 'placeholder', 'Friends who are playing will appear here.'));
      return;
    }
    
    list.replaceChildren(...presence.map(p => {
      const friend = friends.find(f => f.username === p.username);
      const displayName = friend ? chatDisplayName(f.username, f.username) : p.username;
      const gameName = p.game_name || 'Unknown Game';
      const roomCode = p.room_code;
      const lastHeartbeat = p.last_heartbeat ? new Date(p.last_heartbeat).toLocaleTimeString() : 'Just now';
      
      const row = element('div', 'friend-row');
      row.appendChild(element('span', 'friend-handle', displayName));
      
      const statusDiv = element('div', '', '');
      statusDiv.style.cssText = 'font-size:0.75rem;color:var(--chat-green);margin-top:2px;';
      
      const playingLabel = element('strong', '', 'Playing');
      statusDiv.appendChild(document.createTextNode('🎮 '));
      statusDiv.appendChild(playingLabel);
      statusDiv.appendChild(document.createTextNode(' ' + gameName));
      
      if (roomCode) {
        const joinBtn = button('Join Room', 'tiny-action', async () => {
          try {
            await request('room_join', { code: roomCode });
            banner('Joined room ' + roomCode + '.');
          } catch (e) {
            showRequestError(e);
          }
        });
        joinBtn.dataset.presenceJoin = p.username;
        joinBtn.dataset.roomCode = roomCode;
        statusDiv.appendChild(document.createTextNode(' '));
        statusDiv.appendChild(joinBtn);
      }
      
      statusDiv.appendChild(document.createTextNode(' '));
      const timeSmall = element('small', '', '(' + lastHeartbeat + ')');
      timeSmall.style.cssText = 'color:var(--chat-muted);margin-left:8px;';
      statusDiv.appendChild(timeSmall);
      
      row.appendChild(statusDiv);
      
      return row;
    }));
  }

  function renderCommunityPolls() {
    const list=$('chat-polls-list');
    if(!list)return;
    const polls=state.boot?.community_polls||[];
    const communities=state.boot?.communities||[];
    if(!polls.length){
      list.replaceChildren(element('p','placeholder','Active polls in your communities will appear here.'));
      return;
    }
    list.replaceChildren(...polls.map(poll=>{
      const community=communities.find(item=>item.id===poll.community_id);
      const communityName=community?.name||'Unknown Community';
      const isClosed=poll.is_closed===true||(poll.closes_at&&Number(poll.closes_at)<=Date.now());
      const counts=Array.isArray(poll.vote_counts)?poll.vote_counts:[];
      const totalVotes=counts.reduce((sum,value)=>sum+(Number(value)||0),0);
      const hasVoted=poll.user_vote!==null&&poll.user_vote!==undefined;
      const article=element('article','item');
      article.style.cssText='margin-bottom:12px;';
      article.appendChild(element('strong','',poll.question||'Community poll'));
      const meta=element('div','','');
      meta.style.cssText='color:var(--chat-muted);font-size:0.8rem;margin:4px 0;';
      meta.appendChild(document.createTextNode('📍 '+communityName+' · '));
      const stateLabel=element('span','',isClosed?'Closed':'Open');
      stateLabel.style.color=isClosed?'#ff6b6b':'var(--chat-green)';
      meta.appendChild(stateLabel);
      article.appendChild(meta);
      (poll.options||[]).forEach((option,index)=>{
        const count=Number(counts[index])||0;
        const percent=totalVotes?Math.round(count*100/totalVotes):0;
        const isUserVote=poll.user_vote===index;
        const row=element('div','','');
        row.style.cssText='margin:6px 0;display:flex;align-items:center;gap:8px;';
        const optionCopy=element('div','',String(option));
        optionCopy.style.cssText='flex:1;background:'+(isUserVote?'rgba(45,204,255,.2)':'rgba(0,0,0,.2)')+';border:1px solid '+(isUserVote?'var(--chat-accent)':'var(--chat-border)')+';border-radius:8px;padding:8px 12px;';
        if(totalVotes){
          const tally=element('span','',count+' vote'+(count!==1?'s':'')+' ('+percent+'%)');
          tally.style.cssText='float:right;font-size:0.75rem;color:var(--chat-muted);';
          optionCopy.appendChild(tally);
        }
        row.appendChild(optionCopy);
        if(!isClosed&&!hasVoted){
          const vote=button('Vote','tiny-action primary',null);
          vote.dataset.pollVote=poll.id;
          vote.dataset.pollCommunity=poll.community_id;
          vote.dataset.optionIndex=String(index);
          row.appendChild(vote);
        }else if(hasVoted){
          row.appendChild(element('span','',isUserVote?'✓ Your vote':'✓ You voted'));
        }
        article.appendChild(row);
      });
      if(isClosed&&poll.closes_at){
        article.appendChild(element('p','','Poll closed '+new Date(Number(poll.closes_at)).toLocaleString()));
      }
      return article;
    }));
    list.querySelectorAll('[data-poll-vote]').forEach(vote=>{
      vote.onclick=async()=>{
        vote.disabled=true;
        try{
          await request('community-poll-vote',{
            community_id:vote.dataset.pollCommunity,
            poll_id:vote.dataset.pollVote,
            option_index:Number(vote.dataset.optionIndex)
          });
          await refreshBootstrap(false);
          renderCommunityPolls();
          banner('Vote recorded.');
        }catch(error){
          vote.disabled=false;
          showRequestError(error);
        }
      };
    });
  }

  function renderMembers() {
    const list=$('chat-member-list');
    if(!state.boot){list.replaceChildren(element('p','placeholder','Loading members…'));return;}
    const query=$('chat-member-search').value.trim().toLowerCase();
    const generation=++state.memberSearchSequence;
    const rank={owner:0,admin:1,mod:2,temp_mod:3,member:4};
    const draw=members=>{
      if(generation!==state.memberSearchSequence||!list.isConnected)return;
      list.replaceChildren();
      const sorted=[...members].sort((a,b)=>(rank[a.role]??4)-(rank[b.role]??4)||Number(b.online)-Number(a.online)||a.username.localeCompare(b.username));
      if(!sorted.length){list.appendChild(element('p','placeholder','No matching members.'));return;}
      sorted.forEach(member=>{
        const row=element('div','member-row');
        const displayName=chatDisplayName(member.username,member.display_name||member.username);
        const avatar=button(displayName.slice(0,2).toUpperCase(),'member-pip',()=>showProfile(member.username),'View @'+member.username+' profile');
        avatar.style.setProperty('--profile-name-color',member.name_color||'#c52ac5');
        if(member.has_avatar)loadProfileAvatar(member.username,avatar);
        const pip=element('span','online-pip'+(member.online?' online':''));avatar.appendChild(pip);
        const data=element('div','member-data');
        data.appendChild(button(displayName,'member-name chat-profile-link',()=>showProfile(member.username),'View profile'));
        const sub=element('div','member-sub',memberRoleLabel(member.role)+' · Level '+(member.level||1)+(member.title?' · '+member.title:'')+(member.warnings?' · '+member.warnings+' warning(s)':''));
        if(member.name_color)sub.style.color=member.name_color;
        data.appendChild(sub);data.appendChild(shortBadgeNodes(member.badges,4));row.append(avatar,data);
        if(member.username!==state.boot.user)row.appendChild(button('✉','member-dm',()=>openDM(member.username).catch(showRequestError),'Message '+member.username));
        list.appendChild(row);
      });
    };
    if(query){
      list.replaceChildren(element('p','placeholder','Searching all Cosmic members…'));
      request('member-search',{query}).then(result=>{
        if(generation!==state.memberSearchSequence)return;
        draw(result.members||[]);
      }).catch(error=>{
        if(generation!==state.memberSearchSequence)return;
        list.replaceChildren(element('p','placeholder',messageFor(error)));
      });
      return;
    }
    draw(state.boot.members||[]);
  }
  function renderChannelHeader() {
    const title=$('chat-channel-title');
    const icon=$('chat-channel-icon');
    const compose=$('chat-message-input');
    let activeChannel=(state.boot?.channels||[]).find(channel=>channel.id===state.channel);
    const activeGroup=state.channel.startsWith('group:')?(state.boot?.groups||[]).find(group=>group.id===state.channel.slice(6)&&group.status==='accepted'):null;
    const communityParts=state.channel.startsWith('community:')?state.channel.split(':'):[];
    const activeCommunity=communityParts.length===3?(state.boot?.communities||[]).find(item=>item.id===communityParts[1]):null;
    const activeCommunityChannel=activeCommunity?(activeCommunity.channels||[]).find(item=>item.channel_id===communityParts[2]):null;
    if(state.peer){
      title.textContent=state.peer;
      icon.textContent='✉';
      $('chat-channel-topic').textContent='Private direct message · only you and '+state.peer+' can read this conversation.';
      compose.placeholder='Message @'+state.peer;
    } else if(activeGroup){
      title.textContent=activeGroup.name||'Group conversation';
      icon.textContent='👥';
      $('chat-channel-topic').textContent='Private group conversation · only accepted members can read and send messages.';
      compose.placeholder='Message '+(activeGroup.name||'this group')+'…';
    } else if(activeCommunity&&activeCommunityChannel){
      title.textContent='#'+activeCommunityChannel.name;
      icon.textContent='🔒';
      $('chat-channel-topic').textContent=activeCommunity.name+' · '+(activeCommunityChannel.topic||'Private community channel · accepted members only.');
      compose.placeholder='Message #'+activeCommunityChannel.name+'…';
    } else {
      title.textContent=activeChannel?.name||state.channel;
      icon.textContent=state.channel==='announcements'?'◈':state.channel==='mod-chat'?'♧':'#';
      $('chat-channel-topic').textContent=activeChannel?.topic||activeChannel?.description||CHANNEL_COPY[state.channel]||'Cosmic community chat.';
      compose.placeholder='Message #'+(activeChannel?.name||state.channel);
    }
    const isStaff=['owner','admin','mod','temp_mod'].includes(state.role);
    const communityAnnouncementsBlocked=!!(activeCommunityChannel?.name==='announcements'&&!['owner','admin','mod'].includes(activeCommunity?.role));
    const restricted=!state.peer&&!activeGroup&&((state.channel==='announcements'&&!['owner','admin'].includes(state.role))||(state.channel==='mod-chat'&&!isStaff)||communityAnnouncementsBlocked);
    const active=activeChannel;
    const locked=!state.peer&&!activeGroup&&!activeCommunity&&(active?.locked)&&!isStaff;
    $('chat-voice-call').hidden=!state.peer||!!state.voice.callId;
    $('chat-voice-end').hidden=!state.voice.callId;
    $('chat-voice-mute').hidden=!state.voice.callId;
    $('chat-voice-mute').textContent=state.voice.muted?'Unmute mic':'Mute mic';
    $('chat-voice-mute').setAttribute('aria-pressed',String(!!state.voice.muted));
    $('chat-voice-status').textContent=state.voice.callId?(state.voice.status||('Audio call · '+state.voice.peer)):'';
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
      $('chat-compose-note').textContent=communityAnnouncementsBlocked?'Only community moderators and administrators can post in this announcements channel.':'Only Cosmic staff can post in this channel.';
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
        image.hidden=false;image.style.visibility='';wrapper.classList.add('image-loaded');wrapper.dataset.loadState='loaded';
      };
      image.onerror=()=>{
        image.hidden=true;image.style.visibility='';
        wrapper.dataset.loadState='error';
        status.replaceChildren(element('span','','Could not display this image. '),button('Retry','image-retry',()=>loadMessageAttachment(wrapper).catch(()=>{}),'Retry loading the image'));
        status.hidden=false;
      };
      image.src=dataURL;
      if(image.complete&&image.naturalWidth){image.hidden=false;image.style.visibility='';wrapper.classList.add('image-loaded');wrapper.dataset.loadState='loaded';}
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
  async function loadProfileAvatar(username,node){
    if(!username||!node)return;
    try{
      let pending=state.avatarCache.get(username);
      if(!pending){pending=request('avatar',{target:username}).then(result=>result.avatar_data||'').catch(()=>'' );state.avatarCache.set(username,pending);}
      const src=await pending;
      if(!src||!node.isConnected||!/^data:image\/(?:png|jpeg|webp);base64,/.test(src))return;
      const img=element('img','chat-avatar-image');img.alt='';img.loading='lazy';img.decoding='async';img.src=src;node.replaceChildren(img);
    }catch(_){}
  }
  function renderMessages(forceScroll=false) {
    const list=$('chat-messages');
    const fingerprint=state.messages.map(message=>message.id+':'+(message.edited_at||'')+':'+message.content+':'+(message.has_attachment?1:0)+':'+(message.pinned?1:0)+':'+(message.display_name||'')+':'+(message.level||1)+':'+(message.title||'')+':'+(message.has_avatar?1:0)+':'+(message.reactions||[]).map(r=>r.emoji+r.count+r.mine).join(',')).join('|');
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
        let avatarNode;
        if(message.is_system){
          avatarNode=element('div','message-avatar','☄');
        } else {
          const displayName=chatDisplayName(message.username,message.display_name||message.username);
          avatarNode=button(displayName.slice(0,2).toUpperCase(),'message-avatar',()=>showProfile(message.username),'View @'+message.username+' profile');
          avatarNode.style.setProperty('--profile-name-color',message.name_color||'#c52ac5');
          if(message.has_avatar)loadProfileAvatar(message.username,avatarNode);
        }
        item.appendChild(avatarNode);
        const body=element('div','message-body');
        const meta=element('div','message-meta');
        const name=message.is_system?element('span','message-name','Cosmic System'):button(chatDisplayName(message.username,message.display_name||message.username),'message-name chat-profile-link',()=>showProfile(message.username),'View profile');
        if(!message.is_system)name.style.color=message.name_color||'';
        meta.appendChild(name);
        if(!message.is_system)meta.appendChild(element('span','level-chip','Level '+(message.level||1)));
        if(message.title&&!message.is_system)meta.appendChild(element('span','custom-title-chip',message.title));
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
          body.appendChild(element('div','reply-preview',original?'↳ '+chatDisplayName(original.username,original.username)+': '+(original.content?original.content.slice(0,160):(original.has_attachment?'📷 Image attachment':'replied to a message')):'↳ replied to a message'));
        }
        if(message.content)body.appendChild(element('div','message-content',message.content));
        if(message.has_attachment){
          const attachment=element('div','message-attachment');
          attachment.dataset.messageId=message.id;
          attachment.dataset.peer=state.peer||'';
          const image=element('img','');
          image.dataset.messageImage='1';
          image.alt='Image attachment from @'+message.username;
          image.loading='eager';image.decoding='async';image.hidden=false;image.style.visibility='hidden';image.referrerPolicy='no-referrer';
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
              try{const result=await request('edit',{message_id:message.id,content:updated,peer:state.peer});state.messages=state.messages.map(item=>item.id===message.id?{...item,content:result.content,edited_at:result.edited_at}:item);state.fingerprint='';await loadMessages(false);banner(result.filtered?'Message updated; inappropriate language was filtered.':'Message updated.');}
              catch(error){showRequestError(error);}
            }));
          }
          if(canDeleteMessage(message)){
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
          if(['owner','admin','mod'].includes(state.role)){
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
  async function connectRealtime(){
    const generation=++state.socketGeneration;
    if(state.socketRetry){clearTimeout(state.socketRetry);state.socketRetry=null;}
    try{state.socket?.close(1000,'channel-changed')}catch(_){}
    state.socket=null;
    const result=await request('realtime-ticket');
    if(generation!==state.socketGeneration||!state.initialized)return;
    const url=new URL(API.replace(/\/api\/chat$/,'/api/chat/realtime'));
    url.protocol=url.protocol==='https:'?'wss:':'ws:';url.searchParams.set('ticket',result.ticket);
    const socket=new WebSocket(url.href);state.socket=socket;
    socket.addEventListener('open',()=>{if(generation!==state.socketGeneration){socket.close();return;}socket.send(JSON.stringify({type:'subscribe',channel:state.channel,peer:state.peer}));});
    socket.addEventListener('message',event=>{
      if(generation!==state.socketGeneration)return;let data;try{data=JSON.parse(event.data)}catch(_){return;}
      if(data.type==='ready'){state.lastRealtimeSync=Date.now();setConnection('Live · WebSocket connected',true);loadMessages(false).catch(showRequestError);}
      else if(['message','message-updated','message-deleted','reaction-updated'].includes(data.type)){state.lastRealtimeSync=Date.now();loadMessages(false).catch(showRequestError);}
      else if(data.type==='typing'&&data.username!==state.boot?.user){const label=chatDisplayName(data.username,data.username);$('chat-compose-note').textContent=data.active?'@'+label+' is typing…':'';if(state.typingTimer)clearTimeout(state.typingTimer);state.typingTimer=setTimeout(()=>{if($('chat-compose-note').textContent==='@'+label+' is typing…')renderChannelHeader()},2400);}
    });
    socket.addEventListener('close',event=>{
      if(generation!==state.socketGeneration||!state.initialized||state.banned)return;
      state.socket=null;
      if(event.code===1008){
        state.socketGeneration++;
        state.initialized=false;
        setConnection('Session ended · sign in again');
        banner('Cosmic Chat closed this live session because the account or session is no longer authorized. Sign out and sign in again to reconnect.',true,0);
        return;
      }
      setConnection('Reconnecting · polling fallback active',false);
      state.socketRetry=setTimeout(()=>connectRealtime().catch(()=>{}),1800);
    });
    socket.addEventListener('error',()=>{try{socket.close()}catch(_){}});
  }
  function sendRealtimeTyping(active=true){const socket=state.socket;if(socket?.readyState===WebSocket.OPEN)try{socket.send(JSON.stringify({type:'typing',active:!!active}))}catch(_){}}
  async function loadMessages(forceScroll=false) {
    if(!state.initialized||state.banned)return;
    const channelGeneration=state.channelGeneration;
    const sequence=++state.messageLoadSequence;
    const channelKey=activeChannelKey();
    const sameChannel=state.loadedChannelKey===channelKey;
    const previous=state.messages;
    const response=await request('messages',{channel:state.channel,peer:state.peer});
    if(channelGeneration!==state.channelGeneration||sequence!==state.messageLoadSequence||channelKey!==activeChannelKey())return;
    if(!response.ok)throw Object.assign(new Error(response.error||'chat-request-failed'),{payload:response});
    const incoming=response.messages||[];
    const deletedIds=new Set(response.deleted_ids||[]);
    const retained=previous.filter(message=>!deletedIds.has(message.id));
    if(sameChannel&&state.historyLoaded){
      const first=incoming[0];
      const older=first?retained.filter(message=>message.created_at<first.created_at||(message.created_at===first.created_at&&message.id<first.id)):retained;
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
    const channelGeneration=state.channelGeneration;
    const channelKey=activeChannelKey();
    const historySequence=++state.historyLoadSequence;
    const list=$('chat-messages');
    const oldHeight=list.scrollHeight,oldTop=list.scrollTop;
    const oldest=state.messages[0];
    state.historyLoading=true;
    const oldButton=list.querySelector('.history-load');
    if(oldButton){oldButton.disabled=true;oldButton.textContent='Loading older messages…';}
    try{
      const result=await request('history',{channel:state.channel,peer:state.peer,before:{created_at:oldest.created_at,id:oldest.id}});
      if(channelGeneration!==state.channelGeneration||historySequence!==state.historyLoadSequence||channelKey!==activeChannelKey())return;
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
      if(channelGeneration===state.channelGeneration&&channelKey===activeChannelKey()){
        state.historyLoading=false;
        const nextButton=list.querySelector('.history-load');
        if(nextButton){nextButton.disabled=false;nextButton.textContent='↑ Load older messages';}
      }
    }
  }
  async function openDM(peer) {
    const requestGeneration=++state.channelGeneration;
    state.messageLoadSequence+=1;state.historyLoadSequence+=1;state.historyLoading=false;
    const result=await request('dm-start',{peer});
    if(requestGeneration!==state.channelGeneration)return;
    state.channel='dm';state.peer=result.peer;state.replyTo=null;state.messages=[];state.fingerprint='';state.historyAvailable=false;state.historyLoaded=false;
    if(state.boot){
      state.boot.conversations=state.boot.conversations||[];
      if(!state.boot.conversations.some(item=>item.peer===result.peer))state.boot.conversations.unshift({peer:result.peer,last_message:Date.now()});
    }
    renderSidebar();renderChannelHeader();
    await loadMessages(true);
    connectRealtime().catch(()=>{});
    $('chat-message-input').focus();
    $('chat-member-toggle').textContent='☷ Members';
  }
  async function sendMessage(event) {
    event.preventDefault();
    sendRealtimeTyping(false);
    removeEmojiPicker();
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
    if(['chat-banned','site-banned'].includes(error?.message)||['chat-banned','site-banned'].includes(error?.payload?.error)){
      state.banned=true;
      if(state.polling){clearInterval(state.polling);state.polling=null;}
      if(state.rosterPolling){clearInterval(state.rosterPolling);state.rosterPolling=null;}
      setConnection('Cosmic access restricted');
      const site=error?.payload?.error==='site-banned'||error?.message==='site-banned';
      banner((site?'This account or known network has been permanently blocked from Cosmic. ':'This account is banned from Cosmic Chat. ')+'Reason: '+(error.payload?.reason||'not provided')+'.',true,0);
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
    state.channelGeneration+=1;state.messageLoadSequence+=1;state.historyLoadSequence+=1;state.historyLoading=false;
    state.channel=id;state.peer='';state.replyTo=null;state.fingerprint='';state.messages=[];state.historyAvailable=false;state.historyLoaded=false;
    renderSidebar();renderChannelHeader();renderMessages(true);
    connectRealtime().catch(()=>{});loadMessages(true).catch(showRequestError);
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
    const content=openModal('/commands · Cosmic Chat command guide','Cosmic Cloud enforces permissions on the server. Commands are entered into the message box.');
    addCommandGroup(content,'Everyone','/commands or /help — open this guide\n/whois [@username] — inspect a profile\n/warnings [@username] — view your warnings; staff can inspect members\n/badges — view the badge collection\n/block @username and /unblock @username — block/unblock direct messages\n/dm @username — open a one-to-one DM');
    addCommandGroup(content,'Temp Mod, Mod, Admin, Owner','/warn @username reason — record a warning, notify the member, and announce it in #general\n/mute @username [duration] reason — temporary chat mute\n/unmute @username — remove a mute');
    addCommandGroup(content,'Mod, Admin, Owner','/ban @username reason — permanently ban the account from Cosmic where API access checks apply\n/unban @username — remove stored site/chat ban entries\n/purge [count], /pin message-id, /unpin message-id — manage messages\n/slowmode 10s, /slowmode 1m, /slowmode off — set slowmode\n/lock [channel], /unlock [channel] — lock/unlock channels\n/topic text — change the current channel topic\n/announce text — post in #announcements (only Owner/Admin may post there)\n/modlog [count], /resolve report-id [note] — review/resolve reports');
    addCommandGroup(content,'Owner/Admin — temporary staff control','/suspendmod @username 2h reason — temporarily suspend a Mod (only Owner can suspend Admin)\n/unsuspendmod @username — restore staff permissions. Admin can assign/remove Temp Mod but cannot assign/remove permanent Mod/Admin roles.');
    addCommandGroup(content,'Owner only — roles, badges, titles, XP','/role @username admin — assign Admin\n/role @username mod — assign Mod\n/role @username temp_mod duration — assign Temp Mod for 1m–30d\n/role @username member — remove staff role\n/badge @username badge_id, /unbadge @username badge_id — award/remove custom badge\n/title @username custom title — award a title; use clear to remove\n/clearwarnings @username — clear warnings\n/removexp @username amount [reason] — remove a specified amount of total XP; owner only. XP cannot go below zero.');
  }
  const CHAT_TOUR_STEPS = [
    {target:'.chat-home-button',title:'Your way home',text:'The Home button beside the Cosmic logo takes you back to the main Cosmic Games page. Use it whenever you want to leave Chat and return to the game library.'},
    {target:'.server-rail',title:'Find Games, YouTube, and Apps',text:'See the row of space icons along the far left (down the left edge on desktop). Click 🎮 for Games, ▶ for Cosmic YouTube, ▦ for Apps, ✧ for Cosmic Studio, or ☄ to return to Chat. Hover an icon on desktop for its name. On a phone, this same icon rail sits just above the channel list.'},
    {target:'.chat-sidebar .server-card',title:'Cosmic global community',text:'The global Cosmic channels remain available alongside your private Cosmic Communities. Community channels are membership-gated; only people who have joined can read them.'},
    {target:'#chat-new-community',title:'Create and manage Cosmic Communities',text:'Use the plus button beside YOUR COMMUNITIES to create a private text community. Invite accepted friends; each invitee must accept before joining. Owners and admins can manage channels and membership.'},
    {target:'#chat-channel-nav',title:'Channels keep things organized',text:'Switch between General, Gaming, Help, Art, Memes, Announcements, and other channels. Staff channels are permission-protected.'},
    {target:'#chat-new-dm',title:'Start a private conversation',text:'Press + beside Direct Messages to search Cosmic accounts and open a one-to-one conversation.'},
    {target:'.channel-header',title:'Channel controls',text:'See the channel topic, open pinned messages, view help, and access member controls from here.'},
    {target:'.channel-header',title:'Audio calls with accepted friends',text:'Open a one-to-one DM with an accepted friend. The Audio call button appears in this header for that DM. The other person must accept before microphone capture starts. Calls are audio-only and are not recorded by Cosmic; STUN is configured without a TURN relay, so some networks may not connect.'},
    {target:'#chat-messages',title:'The conversation timeline',text:'Messages show role and award badges, reactions, replies, edit controls, and report options. Load older messages when you want more history.'},
    {target:'#chat-compose',title:'Send a message or a command',text:'Write a message and press Enter to send. Use Shift+Enter for a new line. Try /commands to open the full command guide.'},
    {target:'#chat-member-list',title:'Members and badges',text:'See members, their online status, roles, and earned badges. Select the badge collection to learn what each badge means.'},
    {target:'#chat-view-badges',title:'Badges, titles, and levels',text:'Your display name, level, XP, and owner-awarded title or badge appear beside messages. Sending messages earns a small amount of XP. Only the owner can award custom badges and titles.'},
    {target:'#chat-open-staff',title:'Staff moderation tools',text:'The shield opens the moderation console for Owner, Admin, Mod, and Temp Mod. Admins can assign or remove Temp Mod and temporarily suspend Mods; only the owner controls Admin/Mod roles and awards badges or custom titles.'},
    {target:'#chat-open-dms',title:'Your direct message inbox',text:'Open your private conversations here, or search for a member to start a one-to-one DM. You can also create group conversations with two to fourteen other people; everyone invited must accept before they can read or send group messages.'},
    {target:'#chat-open-friends',title:'Friends and requests',text:'Add people, accept or decline incoming requests, cancel requests you sent, open someone’s profile, DM them, or unfriend them. Your privacy settings control who can request you.'},
    {target:'#chat-open-leaderboard',title:'Community leaderboards',text:'Compare highest level, most messages, and highest streak. Select a person in the ranking to open their profile. Sending chat messages adds a small amount of XP.'},
    {target:'#chat-open-streak',title:'Your daily streak',text:'Open the fire button to see your current streak and claim today. You can claim once per day; chat activity also keeps your streak active.'},
    {target:'#chat-open-settings',title:'Profile and chat settings',text:'Change your display name, description, profile picture, name color, theme, font, message size, DM/friend-request privacy, password, backup codes, blocked members, or delete your account. Save changes to keep them on your Cosmic account.'},
    {target:'#chat-open-mentions',title:'Mentions',text:'Find messages that mention your display name/username or use @everyone. You can jump directly to the matching channel.'},
    {target:'#chat-open-notifications',title:'Notifications',text:'Review account notifications such as warnings and friend requests, mark them as read, and open linked sections.'},
    {target:'#chat-image-button',title:'Share images',text:'Use the image button beside the message composer to attach a PNG, JPEG, WebP, or GIF image. Large images are limited for reliability.'},
    {target:'#chat-user',title:'Your identity and profile cards',text:'Click your own profile area to edit it. Click any member’s avatar or display name to see their bio, level/XP progress, message count, views, likes, join date, and friend/DM/block actions.'},
    {target:'#chat-help',title:'You can replay this tour',text:'Use the Tour button in the top bar any time to replay this walkthrough. /commands lists actions your current role is allowed to use.'},
    {target:'#chat-tour-start',title:'Your tour, on your schedule',text:'Cosmic automatically starts this tour until you finish or skip it. After that, it stays out of your way. Click Tour in the top bar any time you want a refresher.'}
  ];
  function tourVisible(node){
    if(!node||!node.isConnected)return false;
    const style=getComputedStyle(node);
    return style.display!=='none'&&style.visibility!=='hidden'&&node.getClientRects().length>0;
  }
  function currentChatTourSteps(){
    return CHAT_TOUR_STEPS.filter(step=>{
      const node=document.querySelector(step.target);
      return tourVisible(node)&&(!['#chat-open-staff'].includes(step.target)||['owner','admin','mod','temp_mod'].includes(state.role));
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
      if(localStorage.getItem(TOUR_KEY)==='1')return;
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
    const content=openModal('Cosmic badge collection','Owner-awarded badges are special profile decorations. Only the owner can award or remove custom badges. Role badges are assigned automatically by the server.');
    const all=[
      {id:'owner_crown',name:'Owner',icon:'👑',description:'The Cosmic owner.'},
      {id:'admin_shield',name:'Admin',icon:'🛡️',description:'Administrator with moderator permissions and Temp Mod management.'},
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
    const cmd=element('p','modal-copy','Only the owner can award or remove custom badges and titles. Award a badge: /badge @username cosmic_star. Remove it: /unbadge @username cosmic_star. Use /badges to see the badge IDs.');
    content.appendChild(cmd);
  }
  async function openGroup(group){
    if(!group?.id)throw new Error('Choose a valid group conversation.');
    state.channelGeneration+=1;state.messageLoadSequence+=1;state.historyLoadSequence+=1;state.historyLoading=false;
    state.channel='group:'+group.id;state.peer='';state.replyTo=null;state.messages=[];state.fingerprint='';state.historyAvailable=false;state.historyLoaded=false;
    renderSidebar();renderChannelHeader();renderMessages(true);
    await loadMessages(true);
    connectRealtime().catch(()=>{});
    $('chat-message-input').focus();
  }
  function voiceStatus(message){
    const value=String(message||'');
    if(state.voice)state.voice.status=value;
    const node=$('chat-voice-status');if(node)node.textContent=value;
  }
  function emptyVoiceState(){return {callId:'',peer:'',role:'',pc:null,stream:null,polling:null,offerSent:false,answerSent:false,processing:false,muted:false,relayAvailable:false,pendingIceCandidates:[],status:''};}
  function cleanupVoiceCall(notifyPeer=false){
    const current=state.voice||emptyVoiceState(),callId=current.callId;
    if(current.polling)clearInterval(current.polling);
    try{current.pc?.close()}catch(_){}
    current.stream?.getTracks?.().forEach(track=>{try{track.stop()}catch(_){}});
    const remote=$('chat-voice-remote');if(remote)remote.srcObject=null;
    state.voice=emptyVoiceState();
    renderChannelHeader();
    if(notifyPeer&&callId)request('voice-call-end',{call_id:callId}).catch(()=>{});
  }
  async function prepareVoicePeer(){
    if(!navigator.mediaDevices?.getUserMedia||typeof RTCPeerConnection==='undefined')throw new Error('This browser does not support secure audio calls.');
    if(!window.isSecureContext)throw new Error('Audio calls require a secure HTTPS page.');
    const callId=state.voice.callId;
    if(!callId)throw new Error('The audio call is no longer active.');
    voiceStatus('Preparing a secure audio connection…');
    const iceConfig=await request('voice-call-ice-servers',{call_id:callId});
    if(state.voice.callId!==callId)throw new Error('The audio call ended while the connection was being prepared.');
    const stream=await navigator.mediaDevices.getUserMedia({audio:true,video:false});
    if(state.voice.callId!==callId){
      stream.getTracks().forEach(track=>{try{track.stop()}catch(_){}});
      throw new Error('The audio call ended while microphone access was being prepared.');
    }
    const iceServers=Array.isArray(iceConfig.iceServers)&&iceConfig.iceServers.length
      ?iceConfig.iceServers
      :[{urls:'stun:stun.cloudflare.com:3478'},{urls:'stun:stun.l.google.com:19302'}];
    state.voice.stream=stream;
    state.voice.relayAvailable=iceConfig.relayAvailable===true;
    const pc=new RTCPeerConnection({iceServers,iceCandidatePoolSize:4});
    state.voice.pc=pc;
    stream.getAudioTracks().forEach(track=>pc.addTrack(track,stream));
    pc.onicecandidate=event=>{
      if(!event.candidate)return;
      const candidate=event.candidate.toJSON?event.candidate.toJSON():event.candidate;
      sendVoiceSignal('ice-candidate',candidate,callId).catch(()=>{
        if(state.voice.callId===callId)voiceStatus('A network candidate could not be delivered. Trying again may help.');
      });
    };
    pc.ontrack=event=>{
      const remote=$('chat-voice-remote');
      if(remote){
        remote.srcObject=event.streams?.[0]||new MediaStream([event.track]);
        remote.play().catch(()=>voiceStatus('Audio is ready. Tap the page if your browser asks to enable sound.'));
      }
    };
    pc.onconnectionstatechange=()=>{
      if(state.voice.callId!==callId)return;
      const connection=pc.connectionState;
      if(connection==='connected')voiceStatus('Connected · audio only');
      else if(connection==='connecting')voiceStatus('Connecting audio…');
      else if(connection==='disconnected')voiceStatus('Connection interrupted. Trying to recover…');
      else if(connection==='failed'){
        voiceStatus(state.voice.relayAvailable
          ?'Could not establish an audio route. End the call and try again.'
          :'Could not connect: this network may block direct audio. TURN relay is not configured for Cosmic yet.');
      }
    };
    return pc;
  }
  function rtcDescription(pc){
    const value=pc.localDescription;
    return value?.toJSON?value.toJSON():{type:value?.type,sdp:value?.sdp};
  }
  async function sendVoiceSignal(kind,payload,callId=state.voice.callId){
    if(!callId||state.voice.callId!==callId)return;
    await request('voice-call-signal',{call_id:callId,kind,payload});
  }
  async function addRemoteVoiceCandidate(voice,pc,candidate){
    if(!candidate)return;
    if(!pc.remoteDescription){
      voice.pendingIceCandidates.push(candidate);
      return;
    }
    try{await pc.addIceCandidate(candidate);}
    catch(_){voiceStatus('A network route was rejected. Trying the remaining routes…');}
  }
  async function flushRemoteVoiceCandidates(voice,pc){
    const pending=voice.pendingIceCandidates.splice(0);
    for(const candidate of pending)await addRemoteVoiceCandidate(voice,pc,candidate);
  }
  async function beginOutgoingVoice(){
    const voice=state.voice,callId=voice.callId;
    if(!callId||voice.role!=='caller'||voice.offerSent)return;
    try{
      const pc=voice.pc||await prepareVoicePeer();
      if(state.voice.callId!==callId)return;
      const offer=await pc.createOffer({offerToReceiveAudio:true});
      await pc.setLocalDescription(offer);
      await sendVoiceSignal('offer',rtcDescription(pc),callId);
      if(state.voice.callId===callId){
        voice.offerSent=true;
        voiceStatus(voice.relayAvailable?'Calling @'+voice.peer+' · relay available':'Calling @'+voice.peer+' · direct connection only');
      }
    }catch(error){
      banner(error?.message||'Could not start the audio call.',true,7000);
      if(state.voice.callId===callId)cleanupVoiceCall(true);
    }
  }
  async function processVoiceSignals(signals){
    const voice=state.voice,pc=voice.pc,callId=voice.callId;
    if(!pc||!callId)return;
    for(const signal of signals||[]){
      if(state.voice.callId!==callId)return;
      if(signal.kind==='offer'&&voice.role==='callee'&&!pc.remoteDescription){
        await pc.setRemoteDescription(signal.payload);
        if(state.voice.callId!==callId)return;
        await flushRemoteVoiceCandidates(voice,pc);
        const answer=await pc.createAnswer();
        await pc.setLocalDescription(answer);
        await sendVoiceSignal('answer',rtcDescription(pc),callId);
        voice.answerSent=true;
        voiceStatus('Answer sent · connecting audio…');
      }else if(signal.kind==='answer'&&voice.role==='caller'&&!pc.remoteDescription){
        await pc.setRemoteDescription(signal.payload);
        if(state.voice.callId!==callId)return;
        await flushRemoteVoiceCandidates(voice,pc);
        voiceStatus('Answer received · connecting audio…');
      }else if(signal.kind==='ice-candidate'&&signal.payload){
        await addRemoteVoiceCandidate(voice,pc,signal.payload);
      }
    }
  }
  async function pollVoiceCall(){
    const current=state.voice,id=current.callId;if(!id||current.processing)return;
    current.processing=true;
    try{
      const data=await request('voice-call-poll',{call_id:id});
      if(state.voice.callId!==id)return;
      const status=data.call?.status||'ended';
      if(['declined','ended','expired'].includes(status)){
        banner(status==='declined'?'The audio call was declined.':status==='expired'?'The audio call invitation expired.':'The audio call ended.',false,4500);
        cleanupVoiceCall(false);return;
      }
      if(status==='accepted'&&state.voice.role==='caller'&&!state.voice.offerSent)await beginOutgoingVoice();
      if(data.signals?.length)await processVoiceSignals(data.signals);
    }catch(error){
      if(error?.message==='voice-call-access-revoked'||error?.message==='voice-call-not-found'){banner('The audio call is no longer available.',true,5000);cleanupVoiceCall(false);}
      else voiceStatus('Audio call signaling is temporarily unavailable.');
    }finally{
      if(state.voice.callId===id)state.voice.processing=false;
    }
  }
  function startVoicePolling(){
    if(state.voice.polling)clearInterval(state.voice.polling);
    // Keep setup responsive, then slow down status checks once WebRTC is
    // connected. The audio itself is peer-to-peer and does not need polling.
    state.voice.polling=setInterval(()=>{
      if(document.visibilityState!=='visible')return;
      const voice=state.voice;
      const now=Date.now();
      if(voice.pc?.connectionState==='connected'&&now-(voice.lastConnectedPollAt||0)<15000)return;
      voice.lastConnectedPollAt=now;
      void pollVoiceCall();
    },1200);
    pollVoiceCall();
  }
  function toggleVoiceMute(){
    const voice=state.voice;
    if(!voice.callId||!voice.stream)return;
    voice.muted=!voice.muted;
    voice.stream.getAudioTracks().forEach(track=>{track.enabled=!voice.muted;});
    renderChannelHeader();
    voiceStatus(voice.muted?'Microphone muted':'Microphone unmuted');
  }
  async function startVoiceCall(){
    if(!state.peer)throw new Error('Open a one-to-one DM with an accepted friend first.');
    if(state.voice.callId)throw new Error('An audio call is already active.');
    const peer=state.peer;
    const result=await request('voice-call-invite',{peer});
    state.voice={...emptyVoiceState(),callId:result.call.id,peer,role:'caller'};
    voiceStatus('Ringing @'+peer+' · waiting for acceptance');
    renderChannelHeader();startVoicePolling();
  }
  async function acceptVoiceCall(call){
    if(state.voice.callId)throw new Error('End your current audio call before accepting another.');
    closeModal();
    state.voice={...emptyVoiceState(),callId:call.id,peer:call.caller,role:'callee'};
    try{
      await request('voice-call-respond',{call_id:call.id,accept:true});
      voiceStatus('Connecting to @'+call.caller+' · requesting microphone access');
      await prepareVoicePeer();
      startVoicePolling();renderChannelHeader();
    }catch(error){
      cleanupVoiceCall(true);
      banner(error?.message||'Could not accept the audio call.',true,7000);
    }
  }
  async function declineVoiceCall(call){
    closeModal();
    await request('voice-call-respond',{call_id:call.id,accept:false});
    state.incomingVoicePrompt='';
    banner('Audio call declined.',false,3500);
  }
  async function loadVoiceCalls(){
    if(state.voiceListLoading)return;
    state.voiceListLoading=true;
    let data;
    try{data=await request('voice-call-list');}
    finally{state.voiceListLoading=false;}
    const calls=data.calls||[];
    if(state.voice.callId){
      const active=calls.find(call=>call.id===state.voice.callId&&call.status==='accepted');
      if(active)return;
    }
    const active=calls.find(call=>call.status==='accepted');
    if(active&&!state.voice.callId){
      state.voice={...emptyVoiceState(),callId:active.id,peer:active.incoming?active.caller:active.callee,role:active.incoming?'callee':'caller'};
      voiceStatus('An audio call was active before this page loaded. You can end it here; reconnecting the audio stream is not supported.');
      renderChannelHeader();return;
    }
    const incoming=calls.find(call=>call.incoming&&call.status==='pending');
    if(!incoming||incoming.id===state.incomingVoicePrompt||state.voice.callId||state.modal)return;
    state.incomingVoicePrompt=incoming.id;
    const content=openModal('Incoming Cosmic audio call','@'+incoming.caller+' is calling you. This is audio-only, is never recorded by Cosmic, and only starts your microphone after you accept. Some networks may not connect without a relay service.');
    content.appendChild(button('Accept audio call','modal-button primary',()=>acceptVoiceCall(incoming)));
    content.appendChild(button('Decline','modal-button',()=>declineVoiceCall(incoming).catch(showRequestError)));
  }

  async function showCommunityManager() {
    const content=openModal('Cosmic Communities','Private, persistent text communities. Invitations are limited to accepted friends and must be accepted before access is granted.');
    const createSection=element('section','friends-section');
    createSection.appendChild(element('h3','settings-section-title','Create a community'));
    const name=element('input','modal-input');name.placeholder='Community name';name.maxLength=60;
    const description=element('textarea','modal-input');description.placeholder='Short description';description.maxLength=300;
    const create=button('Create private community','modal-button primary',async()=>{
      if(name.value.trim().length<2)throw new Error('Community names need at least two characters.');
      create.disabled=true;
      try{
        const result=await request('community-create',{name:name.value.trim(),description:description.value.trim()});
        await refreshBootstrap(false);renderSidebar();banner('Private community created.');
        closeModal();setActiveChannel('community:'+result.community.id+':general');
      }finally{create.disabled=false;}
    });
    createSection.append(name,description,create);content.appendChild(createSection);

    const data=await request('community-list');
    const inviteSection=element('section','friends-section');inviteSection.appendChild(element('h3','settings-section-title','Invitations'));
    if(!(data.invites||[]).length)inviteSection.appendChild(element('p','placeholder','No pending community invitations.'));
    (data.invites||[]).forEach(invite=>{
      const row=element('div','friend-row');row.appendChild(element('span','friend-handle',invite.name+' · invited by @'+invite.invited_by));
      row.appendChild(button('Accept','modal-button primary',async()=>{
        await request('community-accept',{community_id:invite.community_id,invite_id:invite.id});
        await refreshBootstrap(false);renderSidebar();closeModal();setActiveChannel('community:'+invite.community_id+':general');
      }));
      row.appendChild(button('Decline','modal-button',async()=>{
        await request('community-decline',{community_id:invite.community_id,invite_id:invite.id});
        await showCommunityManager();
      }));
      inviteSection.appendChild(row);
    });
    content.appendChild(inviteSection);

    const listSection=element('section','friends-section');listSection.appendChild(element('h3','settings-section-title','Your communities'));
    if(!(data.communities||[]).length)listSection.appendChild(element('p','placeholder','No communities yet.'));
    (data.communities||[]).forEach(community=>{
      const block=element('div','console-row');
      const heading=element('strong','',community.name+' · '+community.role);
      const about=element('p','',community.description||'Private community');
      block.append(heading,about);
      const actions=element('div','console-row');
      actions.appendChild(button('Open #general','modal-button primary',()=>{closeModal();setActiveChannel('community:'+community.id+':general');}));
      const canManage=['owner','admin'].includes(community.role);
      if(canManage){
        actions.appendChild(button('Invite friend','modal-button',async()=>{
          const member=prompt('Invite an accepted Cosmic friend by username:','');if(!member?.trim())return;
          const result=await request('community-invite',{community_id:community.id,member:member.trim()});
          banner('Invitation sent to @'+result.invited+'.');await showCommunityManager();
        }));
        actions.appendChild(button('Add channel','modal-button',async()=>{
          const channelName=prompt('New channel name (letters, numbers and hyphens):','projects');if(!channelName?.trim())return;
          await request('community-channel-create',{community_id:community.id,name:channelName.trim()});
          await refreshBootstrap(false);renderSidebar();banner('Community channel added.');await showCommunityManager();
        }));
        actions.appendChild(button('Rename','modal-button',async()=>{
          const newName=prompt('Community name:',community.name);if(!newName?.trim())return;
          await request('community-rename',{community_id:community.id,name:newName.trim(),description:community.description||''});
          await refreshBootstrap(false);renderSidebar();await showCommunityManager();
        }));
        actions.appendChild(button('Change member role','modal-button',async()=>{
          const member=prompt('Member username:', '');if(!member?.trim())return;
          const role=prompt('Set role to admin, mod, or member:','mod');if(!role)return;
          await request('community-role-set',{community_id:community.id,member:member.trim(),role:role.trim().toLowerCase()});
          banner('Community role updated.');await showCommunityManager();
        }));
        actions.appendChild(button('Remove member','modal-button',async()=>{
          const member=prompt('Remove member username:', '');if(!member?.trim())return;
          if(!confirm('Remove @'+member.trim()+' from this community?'))return;
          await request('community-member-remove',{community_id:community.id,member:member.trim()});
          banner('Community member removed.');await showCommunityManager();
        }));
      } else {
        actions.appendChild(button('Leave community','modal-button',async()=>{
          if(!confirm('Leave '+community.name+'?'))return;
          await request('community-leave',{community_id:community.id});
          await refreshBootstrap(false);renderSidebar();await showCommunityManager();
        }));
      }
      block.appendChild(actions);
      const memberNames=(community.members||[]).map(member=>'@'+member.username+' · '+member.role).join('  •  ');
      block.appendChild(element('small','',memberNames||'No member list available.'));
      const channelNames=(community.channels||[]).map(channel=>'#'+channel.name).join('  ');
      block.appendChild(element('small','',channelNames));
      listSection.appendChild(block);
    });
    content.appendChild(listSection);
  }

  async function showNewDM() {
    const content=openModal('Private conversations','Start a one-to-one DM or create a private group conversation. Everyone invited must accept before they can read or send group messages.');
    const groupsSection=element('section','friends-section');
    groupsSection.appendChild(element('h3','settings-section-title','Group conversations'));
    const groupsList=element('div','console-table');
    groupsSection.appendChild(groupsList);
    const invitations=element('div','console-table');
    groupsSection.appendChild(invitations);
    const groupName=element('input','modal-input');groupName.placeholder='Group name';groupName.maxLength=60;
    const groupMembers=element('input','modal-input');groupMembers.placeholder='Invite usernames separated by commas (2–14 people)';groupMembers.maxLength=500;
    const createGroup=button('Create group','modal-button primary',async()=>{
      const members=[...new Set(groupMembers.value.split(',').map(value=>value.trim().replace(/^@/, '').toLowerCase()).filter(Boolean))];
      if(!groupName.value.trim()||members.length<2||members.length>14)throw new Error('Enter a group name and between two and fourteen other usernames.');
      createGroup.disabled=true;
      try{
        const result=await request('group-create',{name:groupName.value.trim(),members});
        await refreshBootstrap(false);
        renderGroupSections();
        groupName.value='';groupMembers.value='';
        banner('Group created. Invitations sent to '+(result.invited||[]).length+' member(s).',false,6500);
        if(result.group?.id)await openGroup(result.group);
      }finally{createGroup.disabled=false;}
    });
    const addGroupInviteFields=element('div','console-row');
    addGroupInviteFields.append(element('strong','','Create a group'));
    addGroupInviteFields.appendChild(groupName);addGroupInviteFields.appendChild(groupMembers);addGroupInviteFields.appendChild(createGroup);
    groupsSection.appendChild(addGroupInviteFields);
    content.appendChild(groupsSection);

    const recent=element('section','friends-section');
    recent.appendChild(element('h3','settings-section-title','Recent direct messages'));
    const conversations=(state.boot?.conversations||[]).slice().sort((a,b)=>(Number(b.last_message)||0)-(Number(a.last_message)||0));
    if(!conversations.length)recent.appendChild(element('p','placeholder','No direct messages yet. Search for a member below to start one.'));
    conversations.forEach(item=>{
      const row=element('div','friend-row');
      const name=button(item.peer,'friend-identity',()=>{closeModal();openDM(item.peer).catch(showRequestError);});
      row.appendChild(name);
      row.appendChild(element('span','friend-handle',item.last_message?fmtDate(item.last_message):'Conversation'));
      row.appendChild(button('Open DM','modal-button primary',()=>{closeModal();openDM(item.peer).catch(showRequestError);}));
      row.appendChild(button('Profile','modal-button',()=>showProfile(item.peer)));
      recent.appendChild(row);
    });
    content.appendChild(recent);
    const heading=element('h3','settings-section-title','Start a new one-to-one conversation');content.appendChild(heading);
    const search=element('input','modal-input');search.type='search';search.placeholder='Search Cosmic members…';search.autocomplete='off';content.appendChild(search);
    const list=element('div','console-table');content.appendChild(list);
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
          row.appendChild(button((member.display_name||member.username)+' · '+memberRoleLabel(member.role)+(member.online?' · online':''),'friend-identity',()=>showProfile(member.username)));
          row.appendChild(shortBadgeNodes(member.badges,5));
          row.appendChild(button('Message','modal-button primary',()=>{closeModal();openDM(member.username).catch(showRequestError);}));
          list.appendChild(row);
        });
        if(!list.childNodes.length)list.appendChild(element('p','placeholder','No matching Cosmic accounts.'));
      }catch(error){list.replaceChildren(element('p','placeholder',messageFor(error)));}
    };
    async function renderGroupSections(){
      if(!state.modal)return;
      try{
        const [groupData,inviteData]=await Promise.all([request('group-list'),request('group-invites')]);
        groupsList.replaceChildren();
        (groupData.groups||[]).filter(group=>group.status==='accepted').forEach(group=>{
          const row=element('div','console-row');
          row.appendChild(element('strong','',group.name));
          row.appendChild(button('Open group','modal-button primary',()=>{closeModal();openGroup(group).catch(showRequestError);}));
          if(group.role==='owner')row.appendChild(button('Rename','modal-button',async()=>{
            const name=prompt('New group name',group.name);if(!name?.trim())return;
            await request('group-rename',{group_id:group.id,name:name.trim()});await refreshBootstrap(false);renderGroupSections();
          }));
          row.appendChild(button('Leave','modal-button',async()=>{
            if(!confirm('Leave this group conversation?'))return;
            await request('group-leave',{group_id:group.id});
            if(state.channel==='group:'+group.id)setActiveChannel('general');
            await refreshBootstrap(false);renderGroupSections();
          }));
          groupsList.appendChild(row);
        });
        if(!groupsList.childNodes.length)groupsList.appendChild(element('p','placeholder','No group conversations yet. Create one below or accept an invitation.'));
        invitations.replaceChildren();
        (inviteData.invites||[]).forEach(invite=>{
          const row=element('div','console-row');
          row.appendChild(element('strong','',invite.name+' · invited by @'+invite.created_by));
          row.appendChild(button('Accept','modal-button primary',async()=>{
            await request('group-accept',{group_id:invite.id});await refreshBootstrap(false);renderGroupSections();
          }));
          row.appendChild(button('Decline','modal-button',async()=>{
            await request('group-decline',{group_id:invite.id});await renderGroupSections();
          }));
          invitations.appendChild(row);
        });
        if(!invitations.childNodes.length)invitations.appendChild(element('p','placeholder','No pending invitations.'));
      }catch(error){groupsList.replaceChildren(element('p','placeholder',messageFor(error)));}
    }
    search.addEventListener('input',()=>{clearTimeout(timer);timer=setTimeout(()=>draw(),180);});
    content.appendChild(element('h3','settings-section-title','Start a new one-to-one conversation'));
    content.appendChild(search);content.appendChild(list);
    await renderGroupSections();await draw();search.focus();
  }
    async function showStaffConsole() {
    if(!['owner','admin','mod','temp_mod'].includes(state.role))return;
    let data;
    try{data=await request('staff-dashboard');state.lastStaffData=data;}
    catch(error){showRequestError(error);return;}
    const content=openModal('Cosmic moderation console','Review reports and staff actions. Permanent bans block the account and known exclusive network identifiers; shared networks are not blocked to protect other users. Static public pages may still be reachable from another network or direct static-host access.');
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
      if(report.status==='open'&&['owner','admin','mod'].includes(state.role)){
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
      if(['owner','admin','mod'].includes(state.role))row.appendChild(button('Unban','modal-button',async()=>{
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
        item.appendChild(element('div','',pin.content|| (pin.has_attachment?'📷 Image attachment':'Pinned message')));
        panel.appendChild(item);
      });
      panel.hidden=false;
    }catch(error){showRequestError(error);}
  }
  function insertEmojiAtCursor(emoji) {
    const input=$('chat-message-input');
    const start=input.selectionStart??input.value.length,end=input.selectionEnd??input.value.length;
    input.value=input.value.slice(0,start)+emoji+input.value.slice(end);
    input.focus();input.setSelectionRange(start+emoji.length,start+emoji.length);adjustInput();
  }
  function removeEmojiPicker() {
    state.emojiPicker?.remove();
    state.emojiPicker=null;
    if(state.emojiPickerOutsideHandler)document.removeEventListener('pointerdown',state.emojiPickerOutsideHandler,true);
    if(state.emojiPickerKeyHandler)document.removeEventListener('keydown',state.emojiPickerKeyHandler,true);
    state.emojiPickerOutsideHandler=null;state.emojiPickerKeyHandler=null;
    $('chat-emoji-button')?.setAttribute('aria-expanded','false');
  }
  function insertEmoji() {
    if(state.emojiPicker){removeEmojiPicker();return;}
    const picker=element('div','chat-emoji-picker');
    picker.id='chat-emoji-picker';picker.setAttribute('role','group');picker.setAttribute('aria-label','Choose an emoji');
    EMOJI_PICKER_ITEMS.forEach(emoji=>{
      const choice=button(emoji,'chat-emoji-choice',()=>{insertEmojiAtCursor(emoji);removeEmojiPicker();});
      choice.setAttribute('aria-label','Insert '+emoji);choice.title='Insert '+emoji;picker.appendChild(choice);
    });
    $('chat-compose').appendChild(picker);state.emojiPicker=picker;
    $('chat-emoji-button').setAttribute('aria-expanded','true');
    state.emojiPickerOutsideHandler=event=>{
      if(!picker.contains(event.target)&&!$('chat-emoji-button').contains(event.target))removeEmojiPicker();
    };
    state.emojiPickerKeyHandler=event=>{if(event.key==='Escape'){event.preventDefault();removeEmojiPicker();$('chat-emoji-button').focus();}};
    document.addEventListener('pointerdown',state.emojiPickerOutsideHandler,true);
    document.addEventListener('keydown',state.emojiPickerKeyHandler,true);
  }
  function clearSignedOutChat() {
    cleanupVoiceCall(false);if(state.voiceListPoll){clearInterval(state.voiceListPoll);state.voiceListPoll=null;}
    state.account=null;state.boot=null;state.role='member';state.peer='';
    state.channelGeneration+=1;state.messageLoadSequence+=1;state.historyLoadSequence+=1;
    state.messages=[];state.fingerprint='';state.replyTo=null;state.pins=[];
    state.historyAvailable=false;state.historyLoaded=false;state.historyLoading=false;state.loadedChannelKey='';
    state.loading=false;state.initialized=false;state.banned=false;
    closeModal();removeEmojiPicker();
    $('chat-current-user').textContent='Signed out';
    $('chat-current-badges').replaceChildren();
    $('chat-staff-tools').hidden=true;
    $('chat-channel-nav').replaceChildren(element('p','placeholder','Sign in to load Cosmic Chat channels.'));
    $('chat-dm-list').replaceChildren(element('p','placeholder','Sign in to view private conversations.'));
    $('chat-community-list').replaceChildren(element('p','placeholder','Sign in to view private communities.'));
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
      connectRealtime().catch(()=>{});
      loadVoiceCalls().catch(()=>{});
      if(state.voiceListPoll)clearInterval(state.voiceListPoll);
      // Invitations live for 60 seconds. Checking every 20 seconds still gives
      // several chances to see one, without 10,800 requests per idle tab/day.
      // An active call already has its own status poll.
      state.voiceListPoll=setInterval(()=>{if(document.visibilityState==='visible'&&!state.voice.callId)loadVoiceCalls().catch(()=>{});},20000);
      if(state.polling)clearInterval(state.polling);
      if(state.rosterPolling)clearInterval(state.rosterPolling);
      state.polling=setInterval(()=>{
        if(document.visibilityState!=='visible')return;
        if(!state.socket||state.socket.readyState!==WebSocket.OPEN||Date.now()-state.lastRealtimeSync>240000){
          loadMessages(false).catch(error=>{if(error?.status===403||['chat-banned','site-banned'].includes(error?.message)||['chat-banned','site-banned'].includes(error?.payload?.error))showRequestError(error);});
        }
      },120000);
      state.rosterPolling=setInterval(()=>{
        if(document.visibilityState==='visible')refreshBootstrap(false).catch(showRequestError);
      },300000);
    }catch(error){
      if(generation!==state.authGeneration)return;
      if(['chat-banned','site-banned'].includes(error?.payload?.error)||['chat-banned','site-banned'].includes(error?.message)){
        state.banned=true;state.initialized=true;setConnection('Cosmic access restricted');
        const site=error?.payload?.error==='site-banned'||error?.message==='site-banned';
        banner((site?'This account or known network has been permanently blocked from Cosmic. ':'You are banned from Cosmic Chat. ')+'Reason: '+(error.payload?.reason||'not provided')+'.',true,0);
      }else{
        setConnection(error?.message==='unauthorized'?'Sign in required':'Connection error');
        if(error?.message!=='unauthorized')banner(messageFor(error),true,0);
      }
    }finally{if(generation===state.authGeneration)state.loading=false;}
  }
  function activateAccount() {
    cleanupVoiceCall(false);if(state.voiceListPoll){clearInterval(state.voiceListPoll);state.voiceListPoll=null;}
    state.authGeneration+=1;state.channelGeneration+=1;state.messageLoadSequence+=1;state.historyLoadSequence+=1;
    state.initialized=false;state.banned=false;state.loading=false;state.historyLoading=false;
    if(state.polling){clearInterval(state.polling);state.polling=null;}
    if(state.rosterPolling){clearInterval(state.rosterPolling);state.rosterPolling=null;}
    state.socketGeneration++;if(state.socketRetry){clearTimeout(state.socketRetry);state.socketRetry=null;}try{state.socket?.close(1000,'account-changed')}catch(_){}state.socket=null;
    if(!readAccount()){clearSignedOutChat();return;}
    init(true).catch(showRequestError);
  }


  async function showProfile(username){
    if(!username)return;
    let data;try{data=await request('profile',{target:username});}catch(error){showRequestError(error);return;}
    const p=data.profile||{},shownName=chatDisplayName(p.username,p.display_name||p.username),content=openModal(shownName,'Member profile and Cosmic Chat activity');
    const card=element('div','profile-card'),avatar=element('div','profile-avatar',shownName.slice(0,2).toUpperCase());
    avatar.style.setProperty('--profile-name-color',p.name_color||'#c52ac5');
    if(p.avatar_data&&/^data:image\/(?:png|jpeg|webp);base64,/.test(p.avatar_data)){const img=element('img','');img.src=p.avatar_data;img.alt=shownName+' profile picture';avatar.replaceChildren(img);}
    card.appendChild(avatar);
    const head=element('div','profile-main'),title=element('h3','profile-display-name',shownName);title.style.color=p.name_color||'';head.appendChild(title);
    head.appendChild(element('p','profile-username','@'+p.username+' · Level '+(p.level||1)));
    if(p.role_badge)head.appendChild(element('span','role-badge',p.role_badge.icon+' '+p.role_badge.name));
    if(p.title)head.appendChild(element('div','custom-title-chip',p.title));
    head.appendChild(element('p','profile-bio',p.bio||'No description added yet.'));
    card.appendChild(head);content.appendChild(card);
    const xp=Number(p.xp_into_level)||0,required=Math.max(1,Number(p.level_required)||100),progress=Math.max(0,Math.min(1,Number(p.progress)||0)),bar=element('div','profile-xp-track'),fill=element('div','profile-xp-fill');fill.style.width=(progress*100)+'%';bar.appendChild(fill);
    content.appendChild(element('p','profile-xp-copy',(p.xp||0)+' total XP · '+xp+'/'+required+' XP this level · '+(p.xp_to_next??required)+' XP to next level'));content.appendChild(bar);const xpSources=p.xp_breakdown||{};content.appendChild(element('small','profile-xp-breakdown','XP sources · Chat: '+(xpSources.chat_messages||0)+' · Achievements: '+(xpSources.achievements||0)+' · Owner adjustments: '+(xpSources.owner_adjustments||0)));
    const stats=element('div','profile-stats');
    [[p.profile_views||0,'Views'],[p.likes||0,'Likes'],[p.messages_sent||0,'Messages'],[p.streak_days||0,'Day streak']].forEach(([num,label])=>{const item=element('div','profile-stat');item.appendChild(element('strong','',String(num)));item.appendChild(element('span','',label));stats.appendChild(item);});
    content.appendChild(stats);content.appendChild(element('p','profile-joined','Joined '+(p.joined_at?new Date(p.joined_at).toLocaleDateString():'date unavailable')));
    const actions=element('div','modal-actions profile-actions');
    if(!p.is_self){
      const nicknameLabel=element('label','settings-field personal-nickname-field');
      nicknameLabel.appendChild(element('span','','Your personal nickname for this member · visible only to you'));
      const nicknameInput=element('input','modal-input');nicknameInput.type='text';nicknameInput.maxLength=32;nicknameInput.placeholder='Add a private nickname';
      nicknameInput.value=state.boot?.personal_nicknames?.[String(p.username||'').toLowerCase()]||'';
      nicknameLabel.appendChild(nicknameInput);content.appendChild(nicknameLabel);
      content.appendChild(button('Save personal nickname','modal-button primary',async()=>{
        const value=nicknameInput.value.normalize('NFC').trim(),target=String(p.username||'').toLowerCase();
        try{
          if(value){const saved=await request('nickname-save',{target:p.username,nickname:value});state.boot.personal_nicknames={...(state.boot.personal_nicknames||{}),[target]:saved.nickname||value};}
          else{await request('nickname-delete',{target:p.username});const next={...(state.boot.personal_nicknames||{})};delete next[target];state.boot.personal_nicknames=next;}
          title.textContent=chatDisplayName(p.username,p.display_name||p.username);renderMembers();renderSidebar();renderMessages();
          banner(value?'Personal nickname saved. Only you can see it.':"Personal nickname removed. The member's regular name is shown again.");
        }catch(error){showRequestError(error);}
      }));
      actions.appendChild(button(p.liked?'♥ Liked':'♡ Like profile','modal-button',async()=>{try{await request('profile-like',{target:p.username});closeModal();showProfile(p.username);}catch(e){showRequestError(e);}}));
      if(p.request_received)actions.appendChild(button('Accept friend request','modal-button primary',async()=>{try{await request('friend-accept',{target:p.username});closeModal();showProfile(p.username);}catch(e){showRequestError(e);}}));
      else if(p.friends)actions.appendChild(button('Unfriend','modal-button',async()=>{try{await request('friend-remove',{target:p.username});closeModal();showProfile(p.username);}catch(e){showRequestError(e);}}));
      else if(!p.request_sent)actions.appendChild(button('＋ Add friend','modal-button primary',async()=>{try{await request('friend-request',{target:p.username});banner('Friend request sent to @'+p.username+'.');closeModal();showProfile(p.username);}catch(e){showRequestError(e);}}));
      else actions.appendChild(element('span','profile-pending','Friend request sent'));
      actions.appendChild(button('✉ DM','modal-button',()=>{closeModal();openDM(p.username).catch(showRequestError);}));
      actions.appendChild(button('⊘ Block','modal-button danger',async()=>{if(!confirm('Block @'+p.username+' from DMs?'))return;try{await request('block',{peer:p.username});closeModal();banner('@'+p.username+' is blocked.');}catch(e){showRequestError(e);}}));
    }else actions.appendChild(button('Edit my profile & settings','modal-button primary',()=>showChatSettings()));
    content.appendChild(actions);
  }
  async function showLeaderboard(){
    const content=openModal('Cosmic leaderboards','Community rankings update from chat activity. Select a row to open that member’s profile.');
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
        item.addEventListener('click',()=>{closeModal();showProfile(row.username);});
        list.appendChild(item);
      });
      if(!(data[key]||[]).length)list.appendChild(element('p','placeholder','No rankings yet. Send a few chat messages to start earning XP.'));
    };
    draw('levels');
  }
  async function showStreakPanel(){
    const content=openModal('🔥 Your daily streak','See your current streak and claim today once per day.');
    content.appendChild(element('p','placeholder','Loading your streak…'));
    const render=data=>{
      const days=Math.max(0,Math.floor(Number(data.streak_days)||0));
      content.replaceChildren();
      const card=element('section','streak-card');
      card.appendChild(element('div','streak-flame','🔥'));
      const copy=element('div','streak-card-copy');
      copy.appendChild(element('strong','streak-count',days+' day'+(days===1?'':'s')));
      copy.appendChild(element('span','streak-card-label','current streak'));
      card.appendChild(copy);content.appendChild(card);
      const status=data.claimed_today?"Today's streak is claimed. Come back tomorrow to keep it going.":days>0?'Your streak is active. Claim today to keep it going.':'Claim today to start a new streak.';
      content.appendChild(element('p','streak-note',status));
      content.appendChild(element('p','streak-time-note','Daily claims reset at midnight UTC.'));
      const claim=button(data.claimed_today?'✓ Claimed today':"🔥 Claim today's streak",'modal-button primary streak-claim-button',async()=>{
        if(claim.disabled)return;
        claim.disabled=true;claim.textContent='Claiming…';
        try{render(await request('streak-claim'));}
        catch(error){claim.disabled=false;claim.textContent="🔥 Claim today's streak";showRequestError(error);}
      });
      claim.disabled=!!data.claimed_today;content.appendChild(claim);
    };
    try{render(await request('streak-status'));}
    catch(error){content.replaceChildren(element('p','placeholder',messageFor(error)));}
  }
  async function showFriendsPanel(){
    const content=openModal('Friends & requests','Your friends, incoming requests, sent requests, and the full Cosmic member directory. DMs are always one-to-one.');
    const data=await request('friend-list');
    const search=element('input','modal-input');search.type='search';search.placeholder='Search every Cosmic member by name or username';search.autocomplete='off';content.appendChild(search);
    const groups=element('div','friends-groups');content.appendChild(groups);
    const namesMap=new Map((state.boot?.members||[]).map(m=>[m.username,m]));
    const member=name=>namesMap.get(name)||{username:name,display_name:name,role:'member',level:1,online:false};
    const section=title=>{const wrap=element('section','friends-section');wrap.appendChild(element('h3','settings-section-title',title));groups.appendChild(wrap);return wrap};
    const addPersonRow=(wrap,name,actions,prefetched=null)=>{
      const p=prefetched||member(name),row=element('div','friend-row'),identity=button(chatDisplayName(name,p.display_name||p.username),'friend-identity',()=>showProfile(name));
      identity.style.color=p.name_color||'';row.appendChild(identity);row.appendChild(element('span','friend-handle','@'+name));
      if(p.online)row.appendChild(element('span','online-pip online'));
      actions.forEach(([label,handler,klass])=>row.appendChild(button(label,klass||'modal-button',handler)));wrap.appendChild(row);
    };
    let drawGeneration=0,timer=0;
    const draw=async()=>{
      const generation=++drawGeneration;
      const q=search.value.trim().toLowerCase();
      groups.replaceChildren();
      const friends=(data.friends||[]).filter(name=>(name+' '+(member(name).display_name||'')+' '+chatDisplayName(name,'')).toLowerCase().includes(q));
      const incoming=(data.incoming||[]).filter(name=>(name+' '+(member(name).display_name||'')+' '+chatDisplayName(name,'')).toLowerCase().includes(q));
      const outgoing=(data.outgoing||[]).filter(name=>(name+' '+(member(name).display_name||'')+' '+chatDisplayName(name,'')).toLowerCase().includes(q));
      const friendSection=section('Friends · '+friends.length);
      if(!friends.length)friendSection.appendChild(element('p','placeholder','Your friend list is empty. Add members below.'));
      friends.forEach(name=>addPersonRow(friendSection,name,[
        ['✉ DM',()=>{closeModal();openDM(name).catch(showRequestError);}],
        ['View profile',()=>showProfile(name)],
        ['Unfriend',async()=>{await request('friend-remove',{target:name});data.friends=data.friends.filter(n=>n!==name);void draw();},'modal-button danger']
      ]));
      const inSection=section('Incoming requests · '+incoming.length);
      if(!incoming.length)inSection.appendChild(element('p','placeholder','No new friend requests.'));
      incoming.forEach(name=>addPersonRow(inSection,name,[
        ['Accept',async()=>{await request('friend-accept',{target:name});data.incoming=data.incoming.filter(n=>n!==name);if(!data.friends.includes(name))data.friends.push(name);void draw();},'modal-button primary'],
        ['Decline',async()=>{await request('friend-decline',{target:name});data.incoming=data.incoming.filter(n=>n!==name);void draw();}]
      ]));
      const outSection=section('Sent requests · '+outgoing.length);
      if(!outgoing.length)outSection.appendChild(element('p','placeholder','No pending sent requests.'));
      outgoing.forEach(name=>addPersonRow(outSection,name,[['Cancel request',async()=>{await request('friend-cancel',{target:name});data.outgoing=data.outgoing.filter(n=>n!==name);void draw();}]]));
      const allSection=section('Find people');
      const loading=element('p','placeholder','Searching all Cosmic accounts…');allSection.appendChild(loading);
      try{
        const result=await request('member-search',{query:q});
        if(generation!==drawGeneration||!state.modal||!groups.isConnected)return;
        allSection.replaceChildren(element('h3','settings-section-title','Find people'));
        const excluded=new Set([state.boot?.user,...friends,...incoming,...outgoing]);
        const all=(result.members||[]).filter(p=>!excluded.has(p.username));
        if(!all.length)allSection.appendChild(element('p','placeholder','No other matching members.'));
        all.forEach(p=>addPersonRow(allSection,p.username,[
          ['＋ Add',async()=>{await request('friend-request',{target:p.username});if(!data.outgoing.includes(p.username))data.outgoing.push(p.username);void draw();},'modal-button primary'],
          ['✉ DM',()=>{closeModal();openDM(p.username).catch(showRequestError);}]
        ],p));
      }catch(error){
        if(generation!==drawGeneration||!state.modal)return;
        allSection.replaceChildren(element('h3','settings-section-title','Find people'),element('p','placeholder',messageFor(error)));
      }
    };
    search.addEventListener('input',()=>{clearTimeout(timer);timer=setTimeout(()=>{void draw();},180);});
    await draw();search.focus();
  }
    function showChatSettings(){
    const profile=state.boot?.profile||{};
    const content=openModal('Cosmic Chat settings','Profile, appearance, privacy, passwords, backups, blocked members, and account deletion.');
    const section=title=>content.appendChild(element('h3','settings-section-title',title));
    const field=(title,node)=>{const wrap=element('label','settings-field');wrap.appendChild(element('span','',title));wrap.appendChild(node);content.appendChild(wrap);return node};
    const input=(type,value,placeholder='')=>{const n=element('input','modal-input');n.type=type;n.value=value||'';n.placeholder=placeholder;return n};
    const select=(options,value)=>{const n=element('select','modal-input');options.forEach(([v,label])=>{const o=document.createElement('option');o.value=v;o.textContent=label;n.appendChild(o)});n.value=value;return n};
    section('Profile information');
    const display=field('Display name',input('text',profile.display_name||state.boot?.user||'','Up to 32 characters'));display.maxLength=32;
    const bio=field('Brief description',input('text',profile.bio||'','A little about you'));bio.maxLength=240;
    const color=field('Name color',input('color',profile.name_color||'#c52ac5'));
    const avatarFile=field('Profile picture · PNG/JPEG/WebP, up to 480 KB',input('file','','Choose an image'));avatarFile.accept='image/png,image/jpeg,image/webp';
    const avatarStatus=element('p','settings-help',profile.has_avatar?'Profile picture saved.':'No profile picture set.');content.appendChild(avatarStatus);
    let avatarData;
    avatarFile.addEventListener('change',()=>{
      const file=avatarFile.files?.[0];if(!file)return;
      if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>480*1024){avatarStatus.textContent='Choose a PNG, JPEG, or WebP image smaller than 480 KB.';avatarFile.value='';return;}
      const reader=new FileReader();reader.onload=()=>{avatarData=String(reader.result||'');avatarStatus.textContent='New profile picture ready to save.';};reader.onerror=()=>{avatarStatus.textContent='Could not read this image.';};reader.readAsDataURL(file);
    });
    section('Appearance');
    const preference=localStorage.getItem('cosmic-color-mode');
    const theme=field('Theme',select([['light','Light mode'],['dark','Dark mode'],['scheduled','Follow Cosmic’s schedule']],['light','scheduled'].includes(preference)?preference:'dark'));
    const font=field('Font',select([['system','System'],['rounded','Rounded'],['serif','Serif'],['mono','Monospace']],profile.font_family||localStorage.getItem('cosmicChatFontV1')||'system'));
    const size=field('Message size',select([['small','Small'],['medium','Medium'],['large','Large']],profile.message_size||localStorage.getItem('cosmicChatMessageSizeV1')||'medium'));
    section('Privacy');
    const dm=field('Who can DM you?',select([['everyone','Everyone'],['friends','Friends only'],['nobody','No one']],profile.dm_policy||'everyone'));
    const friends=field('Who can friend-request you?',select([['everyone','Everyone'],['friends','People you have messaged'],['nobody','No one']],profile.friend_policy||'everyone'));
    content.appendChild(button('Save profile and preferences','modal-button primary',async()=>{
      try{
        const saved=await request('profile-save',{display_name:display.value,bio:bio.value,name_color:color.value,avatar_data:avatarData,theme:theme.value==='scheduled'?(window.CosmicColorMode?.getMode()||'dark'):theme.value,font_family:font.value,message_size:size.value,dm_policy:dm.value,friend_policy:friends.value});
        state.boot.profile={...(state.boot.profile||{}),...(saved.profile||{})};state.avatarCache.delete(state.boot.user);
        localStorage.setItem('cosmicChatThemeV1',theme.value);localStorage.setItem('cosmic-color-mode',theme.value);window.CosmicColorMode?.refresh();localStorage.setItem('cosmicChatFontV1',font.value);localStorage.setItem('cosmicChatMessageSizeV1',size.value);
        await refreshBootstrap(false);renderMessages(true);banner('Your Cosmic Chat profile and preferences were saved.',false,4500);closeModal();
      }catch(error){showRequestError(error);}
    }));
    section('Password');
    const current=field('Current password',input('password','','Enter current password'));
    const next=field('New password',input('password','','At least 8 characters'));
    const confirmNew=field('Confirm new password',input('password','','Enter it again'));
    content.appendChild(button('Save new password','modal-button primary',async()=>{
      if(next.value.length<8||next.value.length>256){banner('Choose a password between 8 and 256 characters.',true,6000);return;}
      if(next.value!==confirmNew.value){banner('The new passwords do not match.',true,6000);return;}
      try{
        const response=await fetch(API+'/api/accounts/password',{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify({username:state.account.username,account_token:state.account.account_token,current_password:current.value,password:next.value})});
        const result=await response.json();if(!response.ok||!result.ok)throw new Error(result.error||'password-update-failed');
        current.value=next.value=confirmNew.value='';banner('Password updated. Other sessions were signed out.',false,5000);
      }catch(error){banner(error.message==='invalid-current-password'?'Current password is incorrect.':error.message==='weak-password'?'New password must be at least 8 characters.':'Could not update password. Check the current password and retry.',true,8000);}
    }));
    section('Password recovery');
    content.appendChild(element('p','settings-help','Forgot your current password? Ask the Cosmic owner. The owner must enter the admin password below before resetting the account password; this signs out all sessions.'));
    const recoveryUser=field('Username to recover',input('text',state.boot?.user||'','Cosmic username'));
    const adminPassword=field('Owner/admin password',input('password','','Admin password'));
    const recoveryPass=field('New password',input('password','','At least 8 characters'));
    content.appendChild(button('Recover account password','modal-button',async()=>{
      if(recoveryPass.value.length<8){banner('New password must be at least 8 characters.',true,6000);return;}
      try{
        // Back up this browser's current progress before recovery revokes the
        // session token. A conflict is non-destructive: both copies remain and
        // can be reviewed after the next login. A transport/auth error is also
        // non-destructive; never clear any local progress keys here.
        let syncConflict=false;
        try{
          const cloud=await ensureCloudProfileForPasswordRecovery();
          const syncResult=await cloud.sync();
          syncConflict=syncResult?.direction==='conflict';
        }catch(syncError){
          console.warn('Cosmic password recovery could not pre-sync this browser:',syncError?.message||'unknown-error');
        }
        const response=await fetch(API+'/api/accounts/password-recovery',{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify({username:recoveryUser.value,new_password:recoveryPass.value,admin_password:adminPassword.value})});
        const result=await response.json();if(!response.ok||!result.ok)throw new Error(result.error||'recovery-failed');
        // Recovery revokes every server session. Clear only the now-invalid
        // local sign-in token; preserve cosmicDeviceIdV1, sync metadata, saves,
        // and every other progress key. Do not call normal logout here because
        // its sync would use the just-revoked token.
        try{localStorage.removeItem(ACCOUNT_KEY);localStorage.removeItem('cosmicCurrentUserV1');}catch(_){}
        try{sessionStorage.removeItem('cosmicGamesUnlocked');sessionStorage.removeItem('cosmicReturnFromGame');}catch(_){}
        try{window.dispatchEvent(new Event('cosmic-account-logged-out'));window.dispatchEvent(new Event('cosmic-account-changed'));}catch(_){}
        banner(syncConflict
          ?'Password reset completed. Both local and Cloud progress copies were kept; log in again and review the sync conflict.'
          :'Password reset completed. Your device ID and saved progress were kept. Log in again to continue.',false,8000);
        adminPassword.value=recoveryPass.value='';
      }catch(error){banner(error.message==='invalid-admin-password'?'Admin password was not accepted.':error.message==='account-not-found'?'That account was not found.':'Password recovery failed; ask the owner to check the admin password.',true,8000);}
    }));
    section('Backup codes');
    content.appendChild(element('p','settings-help','Generating a new set invalidates every previous code. Save the latest set somewhere safe.'));
    const backupCodesOutput=element('div','backup-codes-output');content.appendChild(backupCodesOutput);
    content.appendChild(button('Generate new backup codes','modal-button',async()=>{
      try{
        const result=await request('backup-codes-generate'),codes=result.codes||[];
        backupCodesOutput.replaceChildren();
        const pre=element('pre','backup-code-list',codes.join('\n'));pre.style.whiteSpace='pre-wrap';backupCodesOutput.appendChild(pre);
        backupCodesOutput.appendChild(button('Copy latest backup codes','modal-button',async()=>{
          try{await navigator.clipboard.writeText(codes.join('\n'));banner('Latest backup codes copied.');}
          catch(_){banner('Select and copy the latest codes manually.',true,5000);}
        }));
      }catch(error){showRequestError(error);}
    }));
    section('Blocked users');
    const blockedWrap=element('div','blocked-list');content.appendChild(blockedWrap);
    request('blocked-list').then(result=>{
      blockedWrap.replaceChildren();
      if(!(result.blocked||[]).length){blockedWrap.appendChild(element('p','settings-help','You have no blocked users.'));return;}
      result.blocked.forEach(row=>{const item=element('div','friend-row');item.appendChild(element('span','',row.username));item.appendChild(button('Unblock','modal-button',async()=>{try{await request('unblock-user',{target:row.username});item.remove();}catch(error){showRequestError(error);}}));blockedWrap.appendChild(item);});
    }).catch(error=>blockedWrap.appendChild(element('p','settings-help',messageFor(error))));
    section('Delete account');
    content.appendChild(element('p','settings-help','This permanently deletes your Cosmic account and associated account data. This action cannot be undone.'));
    const deletePassword=field('Confirm with your password',input('password','','Current account password'));
    content.appendChild(button('Delete my account','modal-button danger',async()=>{
      if(!confirm('Permanently delete account @'+state.boot.user+'? This cannot be undone.'))return;
      try{
        const response=await fetch(API+'/api/accounts/delete',{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify({username:state.account.username,account_token:state.account.account_token,confirm_username:state.account.username,password:deletePassword.value})});
        const result=await response.json();if(!response.ok||!result.ok)throw new Error(result.error||'delete-failed');
        try{localStorage.removeItem(ACCOUNT_KEY)}catch(_){}closeModal();location.reload();
      }catch(error){banner(error.message==='invalid-credentials'?'Account password was not accepted.':'Could not delete account. Confirm your current password and retry.',true,8000);}
    }));
  }
    async function showMentions(){
    const content=openModal('Mentions','Messages that mention your username/display name or @everyone.');content.appendChild(element('p','placeholder','Loading mentions…'));
    try{
      const result=await request('mentions');content.replaceChildren();
      if(!(result.mentions||[]).length){content.appendChild(element('p','placeholder','No mentions found.'));return;}
      result.mentions.forEach(item=>{const row=button('@'+item.username+' · #'+item.channel+'\n'+item.content,'console-row',()=>{closeModal();setActiveChannel(item.channel);});row.style.whiteSpace='pre-wrap';row.appendChild(element('small','settings-help',fmtDate(item.created_at)));content.appendChild(row);});
    }catch(error){content.replaceChildren(element('p','placeholder',messageFor(error)));}
  }
  async function showNotifications(){
    const content=openModal('Notifications','Warnings, friend requests, and other Cosmic updates.');content.appendChild(element('p','placeholder','Loading notifications…'));
    try{
      const result=await request('notifications');content.replaceChildren();
      if(!(result.notifications||[]).length){content.appendChild(element('p','placeholder','You are all caught up.'));return;}
      result.notifications.forEach(note=>{
        const row=element('article','notification-row'+(note.read?' read':''));
        row.appendChild(element('strong','',note.title||note.type||'Notification'));row.appendChild(element('p','',note.body||''));row.appendChild(element('small','settings-help',fmtDate(note.created_at)));
        if(!note.read)row.appendChild(button('Mark read','modal-button',async()=>{try{await request('notification-read',{notification_id:note.id});row.classList.add('read');}catch(error){showRequestError(error);}}));
        if(note.href)row.appendChild(button('Open','modal-button',()=>{closeModal();if(note.href!=='chat.html')location.href=note.href;}));
        content.appendChild(row);
      });
    }catch(error){content.replaceChildren(element('p','placeholder',messageFor(error)));}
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
  $('chat-message-input').addEventListener('input',()=>{adjustInput();sendRealtimeTyping(true);});
  $('chat-message-input').addEventListener('keydown',event=>{
    if(event.key==='Enter'&&!event.shiftKey){event.preventDefault();$('chat-compose').requestSubmit();}
  });
  $('chat-member-search').addEventListener('input',renderMembers);
  $('chat-new-dm').addEventListener('click',()=>showNewDM().catch(showRequestError));
  $('chat-new-community').addEventListener('click',()=>showCommunityManager().catch(showRequestError));
  $('chat-voice-call').addEventListener('click',()=>startVoiceCall().catch(showRequestError));
  $('chat-voice-mute').addEventListener('click',toggleVoiceMute);
  $('chat-voice-end').addEventListener('click',()=>cleanupVoiceCall(true));
  $('chat-open-dms').addEventListener('click',()=>showNewDM().catch(showRequestError));
  $('chat-open-friends').addEventListener('click',()=>showFriendsPanel().catch(showRequestError));
  $('chat-open-leaderboard').addEventListener('click',()=>showLeaderboard().catch(showRequestError));
  $('chat-open-streak').addEventListener('click',()=>showStreakPanel().catch(showRequestError));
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
  const savedMute=localStorage.getItem('cosmicChatMutedV1')==='1';
  document.body.classList.toggle('chat-muted',savedMute);
  $('chat-toggle-mute').textContent=savedMute?'🔇':'🔊';
  const savedFastMode=localStorage.getItem('cosmicChatFastModeV1')==='1';
  document.body.classList.toggle('chat-fast-mode',savedFastMode);
  $('chat-fast-mode').setAttribute('aria-pressed',String(savedFastMode));
  $('chat-open-mentions').addEventListener('click',()=>showMentions().catch(showRequestError));
  $('chat-open-notifications').addEventListener('click',()=>showNotifications().catch(showRequestError));
  $('chat-user').addEventListener('click',()=>showProfile(state.boot?.user||state.account?.username).catch(showRequestError));
  $('chat-refresh').addEventListener('click',()=>activateAccount());
  $('chat-help').addEventListener('click',showHelp);
  $('chat-tour-start').addEventListener('click',startChatTour);
  $('chat-view-badges').addEventListener('click',showBadges);
  $('chat-open-staff').addEventListener('click',()=>showStaffConsole().catch(showRequestError));
  $('chat-pins-toggle').addEventListener('click',()=>{if(!$('chat-pins').hidden)$('chat-pins').hidden=true;else showPins();});
  $('chat-presence-toggle')?.addEventListener('click',()=>{
    const section = $('chat-presence-list');
    if (section) {
      const hidden = section.hidden;
      section.hidden = !hidden;
      $('chat-presence-toggle').textContent = hidden ? '⚙' : '👁';
      $('chat-presence-toggle').title = hidden ? 'Hide live presence' : 'Show live presence';
    }
  });
  $('chat-polls-toggle')?.addEventListener('click',()=>{
    const section = $('chat-polls-list');
    if (section) {
      const hidden = section.hidden;
      section.hidden = !hidden;
      $('chat-polls-toggle').textContent = hidden ? '⚙' : '👁';
      $('chat-polls-toggle').title = hidden ? 'Hide community polls' : 'Show community polls';
    }
  });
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
  window.addEventListener('cosmic-color-mode-changed',applyChatTheme);
  window.addEventListener('storage',event=>{if(event.key==='cosmic-color-mode'||event.key===null)applyChatTheme();if(event.key===ACCOUNT_KEY||event.key==='cosmicCurrentUserV1'||event.key===null)activateAccount();});
  $('chat-sign-out').addEventListener('click',async()=>{
    const button=$('chat-sign-out');
    button.disabled=true;
    try{
      if(window.CosmicAccount?.logout)await window.CosmicAccount.logout();
      else{
        if(window.CosmicCloudProfile?.sync){
          const result=await window.CosmicCloudProfile.sync();
          if(result?.direction==='conflict')try{window.dispatchEvent(new Event('cosmic-account-logout-sync-conflict'));}catch(_){}
        }
        try{localStorage.removeItem(ACCOUNT_KEY);localStorage.removeItem('cosmicCurrentUserV1');sessionStorage.removeItem('cosmicGamesUnlocked');sessionStorage.removeItem('cosmicReturnFromGame');}catch(_){}
        window.dispatchEvent(new Event('cosmic-account-logged-out'));
        window.dispatchEvent(new Event('cosmic-account-changed'));
      }
      location.href='pages/lessons/lessons.html';
    }catch(error){
      button.disabled=false;
      banner('Sign-out paused because Cosmic could not complete its Cloud sync. Your local and Cloud data were kept; check your connection and retry.',true);
    }
  });
  window.addEventListener('beforeunload',()=>{if(state.polling)clearInterval(state.polling);if(state.rosterPolling)clearInterval(state.rosterPolling);state.socketGeneration++;if(state.socketRetry)clearTimeout(state.socketRetry);try{state.socket?.close(1000,'page-unload')}catch(_){}});
  init();
})();
