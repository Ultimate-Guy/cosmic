(() => {
  'use strict';
  if (window.CosmicMusicPlayer) return;
  if (!document.currentScript.hasAttribute('data-cosmic-site-music')) {
    try { if (sessionStorage.getItem('cosmicGamesAccessGrantedV1') !== '1') return; } catch { return; }
  }
  const root = new URL('../', document.currentScript.src);
  const preference = 'cosmic-music-continue-v1';
  const checkpoint = 'cosmic-music-session-v1';
  const get = (store,key) => { try { return window[store].getItem(key); } catch { return null; } };
  const enabled = () => get('localStorage',preference)==='true';
  const store = (storage,key,value) => { try {
    if (value === null) window[storage].removeItem(key); else window[storage].setItem(key,value);
    return true;
  } catch { return false; } };
  const library = document.querySelector('.player audio');
  const audio = library || document.createElement('audio');
  audio.preload = 'metadata';
  audio.volume=.8;
  if (!library) { audio.hidden = true; audio.id = 'cosmic-saved-audio'; document.body.append(audio); }
  let packs = [], mode = 'idle', failure = '', selected = null, url = '', suspended = false, resumeOnShow = false, reading;
  let savedLoader;
  const listeners = new Set();
  const keyFor = (pack,index) => JSON.stringify([pack.id,index,pack.tracks[index].name]);
  const currentPack = () => packs.find(pack=>pack.id===selected?.id);
  function state() { return {audio,packs,selected,pack:currentPack(),mode,failure}; }
  function update(type) { for (const listener of listeners) listener(state(),type); }
  function persist(playing = !audio.paused) {
    if (suspended || !enabled() || !selected) return;
    store('sessionStorage',checkpoint,JSON.stringify({key:selected.key, time:audio.currentTime, volume:audio.volume,playing:playing && !audio.ended}));
  }
  function savedMusic() {
    if (window.CosmicSavedMusic) return Promise.resolve(window.CosmicSavedMusic);
    if (!savedLoader) savedLoader = new Promise((resolve,reject)=>{
      const script = document.createElement('script');
      script.src = new URL('scripts/cosmic-offline-music.js?v=3',root);
      script.onload = () => window.CosmicSavedMusic ? resolve(window.CosmicSavedMusic) : reject(new Error('Library unavailable'));
      script.onerror = reject;
      document.head.append(script);
    }).catch(error=>{savedLoader=null;throw error;});
    return savedLoader;
  }
  function refresh() {
    if (reading) return reading;
    if (mode !== 'ready') { mode='loading';update('library'); }
    reading = (async()=>{
      try {
        packs=(await (await savedMusic()).readPacks()).filter(pack=>pack.tracks?.length);
        if (selected && !packs.some(pack=>pack.id===selected.id && pack.tracks[selected.index]?.name===selected.name)) reset();
        mode='ready';
      } catch { if (mode!=='ready') mode='error'; }
      finally { reading=null;update('library'); }
    })();
    return reading;
  }
  function mediaSession() {
    if (!('mediaSession' in navigator) || (!selected && !mediaSet)) return;
    try {
      navigator.mediaSession.metadata = selected && typeof MediaMetadata==='function' ? new MediaMetadata({title:selected.name,album:currentPack()?.name || 'Cosmic Music'}) : null;
      mediaSet = !!selected;
      for (const [action,handler] of Object.entries({play:start,pause:()=>audio.pause(),previoustrack:()=>step(-1),nexttrack:()=>step(1),seekto:event=>seek(event.seekTime)})) {
        try { navigator.mediaSession.setActionHandler(action,selected?handler:null); } catch {}
      }
    } catch {}
  }
  let mediaSet = false;
  function reset() {
    if (selected && !suspended && enabled()) store('sessionStorage',checkpoint,null);
    selected=null;failure='';audio.pause();audio.removeAttribute('src');audio.load();
    if (url) URL.revokeObjectURL(url);
    url='';mediaSession();update('track');
  }
  function start() {
    if (!selected) return;
    const expected = url;
    if (failure) { failure='';update('progress'); }
    audio.play().catch(error=>{
      if (url!==expected || suspended || error.name==='AbortError') return;
      failure = error.name==='NotAllowedError' ? 'Press Play to resume.' : 'This track could not be played.';
      // Retain the checkpoint but do not retry automatically on another navigation.
      persist(false);update('progress');
    });
  }
  function play(pack,index,{time=0,autoplay=true}={}) {
    const track=pack?.tracks[index];
    if (!(track?.blob instanceof Blob)) return;
    reset();
    selected={id:pack.id,index,key:keyFor(pack,index),name:track.name};
    const nextUrl=url=URL.createObjectURL(track.blob);
    audio.src=url;
    if (Number.isFinite(time) && time>0) audio.addEventListener('loadedmetadata',()=>{
      if (nextUrl===url && Number.isFinite(audio.duration)) audio.currentTime=Math.min(time,audio.duration);
    },{once:true});
    mediaSession();update('track');
    if (autoplay) start(); else persist(false);
  }
  function step(offset) { if (selected) play(currentPack(),selected.index+offset); }
  function toggle() { if (audio.paused) { if (selected) start(); else play(packs[0],0); } else audio.pause(); }
  function seek(seconds) { if (Number.isFinite(seconds) && Number.isFinite(audio.duration)) audio.currentTime=Math.max(0,Math.min(seconds,audio.duration)); }
  function setVolume(value) { if (Number.isFinite(value)) audio.volume=Math.max(0,Math.min(1,value)); }
  function setEnabled(on) {
    if (!store('localStorage',preference,on?'true':null)) return false;
    if (on) persist(); else {
      store('sessionStorage',checkpoint,null);
      if (!library) audio.pause();
    }
    window.CosmicSettings?.applyMusic?.();
    update('setting');return true;
  }
  for (const type of ['timeupdate','loadedmetadata','durationchange','play','pause','playing','ended','volumechange']) audio.addEventListener(type,()=>{
    if (type==='ended' && selected && currentPack()?.tracks[selected.index+1]) { step(1);return; }
    if (['playing','pause','ended','volumechange'].includes(type)) persist();
    if (type==='playing' || type==='pause' || type==='ended') {
      if (mediaSet) try { navigator.mediaSession.playbackState=audio.paused || audio.ended ? 'paused' : 'playing'; } catch {}
    }
    update(type==='playing'?'playing':'progress');
  });
  window.addEventListener('pagehide',()=>{
    resumeOnShow=!audio.paused && !audio.ended;
    if (selected) persist();suspended=true;audio.pause();
  });
  window.addEventListener('pageshow',event=>{
    suspended=false;
    if (event.persisted) {
      // Back/forward cache keeps old documents. Reconcile from the latest
      // tab checkpoint rather than playing a stale copy of the old track.
      if (enabled()) { resetWithoutCheckpoint();void restore(); }
      else if (library && resumeOnShow) start();
    }
  });
  function resetWithoutCheckpoint() { suspended=true;reset();suspended=false; }
  window.addEventListener('storage',event=>{
    if (event.key && event.key!==preference) return;
    if (!enabled()) {
      store('sessionStorage',checkpoint,null);
      if (!library) audio.pause();
    }
    update('setting');
  });
  async function restore() {
    if (!enabled()) return;
    const value=get('sessionStorage',checkpoint);
    if (!value) return;
    try {
      const data=JSON.parse(value);
      if (typeof data.key!=='string') return;
      await refresh();
      if (selected || suspended || !enabled() || get('sessionStorage',checkpoint)!==value) return;
      const [id,index]=JSON.parse(data.key);
      const pack=packs.find(pack=>pack.id===id);
      if (!Number.isInteger(index) || !pack?.tracks[index] || keyFor(pack,index)!==data.key) return;
      setVolume(data.volume);play(pack,index,{time:data.time,autoplay:data.playing===true});
    } catch {}
  }
  window.CosmicMusicPlayer=Object.freeze({root,state,refresh,play,step,toggle,seek,setVolume,enabled,setEnabled,keyFor,subscribe(listener){listeners.add(listener);listener(state(),'init');return ()=>listeners.delete(listener);}});
  void restore();
})();
