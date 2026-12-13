(() => {
  'use strict';
  const root = new URL('../',document.currentScript.src);
  const key = 'cosmic-music-continue-v1';
  const check = 'cosmic-music-session-v1';
  const read = (store,id) => { try { return window[store].getItem(id); } catch { return null; } };
  const entryPage = document.currentScript.hasAttribute('data-cosmic-site-music');
  if ((!entryPage && read('sessionStorage','cosmicGamesAccessGrantedV1')!=='1') || document.getElementById('cosmic-music-overlay')) return;
  let otherFrame = false;
  try { otherFrame = window.top!==window && window.top.location.origin===location.origin && !!window.top.document.querySelector('iframe#game,iframe#appframe,iframe[data-cosmic-game-frame]'); } catch {}
  if (otherFrame) return;
  const setting = document.getElementById('continueSavedMusic');
  const savedPage = !!document.querySelector('.player #current-track');

  const loadPlayer = () => window.CosmicMusicPlayer ? Promise.resolve(window.CosmicMusicPlayer) : pending ||= new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src=new URL('scripts/cosmic-music-player.js?v=2',root);
    if (entryPage) script.setAttribute('data-cosmic-site-music','');
    script.onload=()=>window.CosmicMusicPlayer ? resolve(window.CosmicMusicPlayer) : reject(new Error('Player unavailable'));
    script.onerror=reject;
    document.head.append(script);
  }).catch(error=>{pending=null;throw error;});
  let pending, player, attached=false, lastQueue='';
  if (setting) {
    const sync=()=>{setting.checked=read('localStorage',key)==='true';};
    sync();
    window.addEventListener('storage',e=>{if (!e.key || e.key===key) sync();});
    window.addEventListener('pageshow',sync);
    setting.addEventListener('change',async()=>{
      const on=setting.checked;
      setting.disabled=true;
      const status=document.getElementById('continueSavedMusicStatus');
      try {
        const engine=await loadPlayer();
        status.textContent=engine.setEnabled(on) ? (on?'Background playback enabled for saved tracks.':'Background playback turned off.') : 'This browser could not save the setting.';
      } catch { status.textContent='The music player could not start.'; }
      finally { sync();setting.disabled=false; }
    });
  }
  const css=document.createElement('link');
  css.rel='stylesheet';css.href=new URL('music/mini-player.css?v=3',root);document.head.append(css);
  const overlay=document.createElement('div');
  overlay.id='cosmic-music-overlay';overlay.hidden=true;
  overlay.classList.toggle('over-player',savedPage);
  overlay.innerHTML=`<button type="button" id="cosmic-music-button" aria-expanded="false" aria-controls="cosmic-music-panel">♫ Music</button>
  <section id="cosmic-music-panel" aria-labelledby="cosmic-mini-title" hidden>
    <header><h2 id="cosmic-mini-title">Cosmic Music</h2><button type="button" data-mini="close" aria-label="Close Music">×</button></header>
    <div class="mini-current"><span aria-hidden="true">♫</span><div><strong data-mini="track">Nothing playing</strong><p data-mini="pack">Play a saved track to start.</p></div></div>
    <div class="mini-controls"><button type="button" data-mini="previous" disabled>Previous</button><button type="button" data-mini="play" disabled>Play</button><button type="button" data-mini="next" disabled>Next</button></div>
    <label class="mini-slider"><span>Progress</span><input type="range" data-mini="seek" min="0" max="1000" value="0" disabled></label>
    <label class="mini-slider"><span>Volume</span><input type="range" data-mini="volume" min="0" max="100" value="80"></label>
    <p data-mini="status" role="status"></p>
    <h3 data-mini="queue-title">Saved music</h3><ul data-mini="queue"></ul>
    <footer><a data-mini="library">Open Listening Room</a><a data-mini="settings">Music settings</a></footer>
  </section>`;
  const button=overlay.querySelector('#cosmic-music-button'), panel=overlay.querySelector('section');
  const find=name=>overlay.querySelector(`[data-mini="${name}"]`);
  find('library').href=new URL('music/index.html',root);
  find('settings').href=new URL('settings/settings.html#saved-music-background',root);
  document.body.append(overlay);
  overlay.hidden=false;
  function place() {
    overlay.classList.toggle('near-home',!!document.getElementById('cosmic-game-home') || !!document.getElementById('cosmic-home-button') || !!document.getElementById('home') && !!document.querySelector('iframe,canvas'));
  }
  place();
  window.addEventListener('load',place,{once:true});
  const positionKey='cosmic-music-button-position-v1';
  let position=null, drag=null, suppressClick=false;
  try { const saved=JSON.parse(read('localStorage',positionKey));if(Number.isFinite(saved?.x)&&Number.isFinite(saved?.y)) position=saved; } catch {}
  function setPosition(x,y) {
    const width=button.offsetWidth,height=button.offsetHeight;
    const left=Math.max(8,Math.min(x,innerWidth-width-8));
    const top=Math.max(8,Math.min(y,innerHeight-height-8));
    overlay.classList.add('user-position');
    overlay.style.left=left+'px';overlay.style.top=top+'px';overlay.style.bottom='auto';
    const panelWidth=Math.min(320,innerWidth-24);
    overlay.style.setProperty('--mini-offset',Math.max(12,Math.min(left,innerWidth-panelWidth-12))-left+'px');
    overlay.classList.toggle('opens-down',top<innerHeight/2);
    overlay.style.setProperty('--mini-space',Math.max(80,(top<innerHeight/2?innerHeight-top-height:top)-18)+'px');
    return {x:left,y:top};
  }
  function fitPosition(){if(position)setPosition(position.x,position.y);}
  fitPosition();css.addEventListener('load',fitPosition,{once:true});
  window.addEventListener('resize',fitPosition);
  button.addEventListener('pointerdown',event=>{
    if(event.button!==0 || !event.isPrimary)return;
    suppressClick=false;
    const rect=button.getBoundingClientRect();
    drag={id:event.pointerId,x:event.clientX,y:event.clientY,left:rect.left,top:rect.top,moved:false};
    button.setPointerCapture(event.pointerId);
  });
  button.addEventListener('pointermove',event=>{
    if(drag?.id!==event.pointerId)return;
    const dx=event.clientX-drag.x,dy=event.clientY-drag.y;
    if (!drag.moved && Math.hypot(dx,dy)<7) return;
    drag.moved=true;
    position=setPosition(drag.left+dx,drag.top+dy);
  });
  function finishDrag(event){
    if(drag?.id!==event.pointerId)return;
    suppressClick=drag.moved;drag=null;
    if(suppressClick)try{localStorage.setItem(positionKey,JSON.stringify(position));}catch{}
  }
  button.addEventListener('pointerup',finishDrag);
  button.addEventListener('pointercancel',finishDrag);
  button.addEventListener('lostpointercapture',finishDrag);
  function render({audio,packs,selected,pack,mode,failure}) {
    const play=find('play'), playing=!!selected && !audio.paused && !audio.ended;
    const setText=(node,text)=>{if(node.textContent!==text)node.textContent=text;};
    setText(play,playing?'Pause':'Play');
    play.disabled=!selected && !packs.length;
    setText(find('track'),selected?.name || 'Nothing playing');
    setText(find('pack'),pack?.name || 'Play a saved track to start.');
    find('previous').disabled=!selected || selected.index===0;
    find('next').disabled=!selected || !pack?.tracks[selected.index+1];
    const seek=find('seek');seek.disabled=!(audio.duration>0 && Number.isFinite(audio.duration));
    seek.value=seek.disabled?0:Math.round(audio.currentTime/audio.duration*1000);
    find('volume').value=Math.round(audio.volume*100);
    setText(find('status'),failure || (mode==='loading'?'Loading saved tracks…':mode==='error'?'Saved music could not be loaded.':mode==='ready' && !packs.length?'Import music in Cosmic Studio to get started.':''));
    const items = pack && selected ? pack.tracks.slice(selected.index+1).map((track,i)=>({pack,track,index:selected.index+1+i})) : packs.flatMap(pack=>pack.tracks.map((track,index)=>({pack,track,index}))).slice(0,24);
    const title=selected?'Up next in this pack':'Saved music';
    setText(find('queue-title'),title);
    const queueId=JSON.stringify([title,mode,items.map(({pack,track,index})=>[pack.id,track.name,index])]);
    if (lastQueue===queueId) return;
    lastQueue=queueId;
    const list=find('queue');list.replaceChildren();
    if (selected && !items.length) { const li=document.createElement('li');li.textContent='End of this pack.';list.append(li); }
    for (const {pack,track,index} of items) {
      const li=document.createElement('li'), action=document.createElement('button');
      action.type='button';action.textContent=track.name;
      action.onclick=()=>{player.play(player.state().packs.find(item=>item.id===pack.id),index);find('play').focus();};li.append(action);list.append(li);
    }
  }
  async function open() {
    panel.hidden=false;button.setAttribute('aria-expanded','true');find('close').focus();
    find('status').textContent='Loading saved tracks…';
    try {
      player=await loadPlayer();
      if (!attached) { attached=true;player.subscribe(render); }
      await player.refresh();
    } catch { find('status').textContent='The music player could not start.'; }
  }
  function close(restoreFocus=true) {
    panel.hidden=true;button.setAttribute('aria-expanded','false');if (restoreFocus) button.focus();
  }
  button.onclick=event=>{
    if(suppressClick && event.detail!==0){suppressClick=false;return;}
    suppressClick=false;
    if(panel.hidden)void open();else close();
  };
  find('close').onclick=()=>close();
  find('previous').onclick=()=>player?.step(-1);
  find('next').onclick=()=>player?.step(1);
  find('play').onclick=()=>player?.toggle();
  find('seek').oninput=event=>{if (player) player.seek(Number(event.target.value)/1000*player.state().audio.duration);};
  find('volume').oninput=event=>player?.setVolume(Number(event.target.value)/100);
  overlay.addEventListener('keydown',event=>{if (!panel.hidden && event.key==='Escape'){event.stopPropagation();close();}});
  document.addEventListener('pointerdown',event=>{if (!panel.hidden && !overlay.contains(event.target)) close(false);});
  if (!savedPage && read('localStorage',key)==='true' && read('sessionStorage',check)) void loadPlayer().catch(()=>{});
})();
