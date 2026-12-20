/* One game frame at a time. Never mute the surrounding tab or Cosmic music. */
(function(root){
  'use strict';
  if(root.CosmicGameAudio)return;
  const GEOMETRY='https://cosmic-source-geometry-dash.v75ultimate.workers.dev';
  function install(win){
    if(win.__cosmicGameAudio)return win.__cosmicGameAudio;
    const doc=win.document, media=new Map(), buses=new Map();
    let muted=false;
    function track(element){
      if(!muted||!element||typeof element.muted!=='boolean')return;
      if(!media.has(element))media.set(element,element.muted);
      if(!element.muted)element.muted=true;
    }
    // Capture DOM media and Audio() instances that were never appended.
    const mediaProto=win.HTMLMediaElement?.prototype;
    if(mediaProto){
      const play=mediaProto.play;
      mediaProto.play=function(...args){track(this);return play.apply(this,args);};
      doc.addEventListener('play',e=>track(e.target),true);
      doc.addEventListener('volumechange',e=>track(e.target),true);
    }
    // Route Web Audio through a per-context gain before the game makes its
    // startup connections. Do not suspend contexts or disturb in-game clocks.
    const nodeProto=win.AudioNode?.prototype;
    if(nodeProto){
      const connect=nodeProto.connect, disconnect=nodeProto.disconnect;
      nodeProto.connect=function(destination,...args){
        const ctx=this.context;
        // OfflineAudioContext renders assets into a buffer, not to speakers.
        if(destination!==ctx?.destination||!ctx?.createGain||
          (win.OfflineAudioContext && ctx instanceof win.OfflineAudioContext))return connect.call(this,destination,...args);
        let gain=buses.get(ctx);
        if(!gain){gain=ctx.createGain();gain.gain.value=muted?0:1;connect.call(gain,destination);buses.set(ctx,gain);}
        connect.call(this,gain,...args);
        return destination;
      };
      nodeProto.disconnect=function(destination,...args){
        const bus=destination===this.context?.destination&&buses.get(this.context);
        return disconnect.apply(this,bus?[bus,...args]:arguments);
      };
    }
    const set=value=>{
      if(muted===!!value)return;
      muted=!!value;
      for(const gain of buses.values())gain.gain.value=muted?0:1;
      if(muted)doc.querySelectorAll('audio,video').forEach(track);
      else {for(const [element,wasMuted] of media)element.muted=wasMuted;media.clear();}
    };
    win.__cosmicGameAudio={set};
    return win.__cosmicGameAudio;
  }
  function setFrame(frame,value){
    // Accessible locally hosted frames (including blob offline packs).
    function apply(win){
      let document;
      try{document=win.document;if(!document||win.location.href==='about:blank')return false;install(win).set(value);}
      catch(_){return false;}
      for(const child of document.querySelectorAll('iframe')){try{apply(child.contentWindow);}catch(_){}}
      return true;
    }
    if(apply(frame.contentWindow))return true;
    try{
      if(new URL(frame.src).origin!==GEOMETRY)return false;
      frame.contentWindow.postMessage({type:'cosmic-game-audio',muted:!!value},GEOMETRY);
      return 'geometry';
    }catch(_){return false;}
  }
  function setupButton(button,frame,announce=()=>{}){
    let muted=false, available=true, geometryReady=false;
    function render(){
      button.textContent=available&&muted?'🔇':'🔊';
      // Keep the accessible toggle name stable; its pressed state communicates mute.
      button.setAttribute('aria-label','Mute game sound');
      button.setAttribute('aria-pressed',String(available&&muted));
      button.setAttribute('aria-disabled',String(!available));
      button.title=available?(muted?'Unmute game sound':'Mute game sound'):'Sound is controlled inside this externally hosted game';
    }
    function refresh(){
      geometryReady=false;
      const target=setFrame(frame,muted);
      available=target===true;
      button.hidden=target==='geometry'; // Legacy Geometry already has an in-game toggle.
      render();
    }
    root.addEventListener('message',event=>{
      if(event.source!==frame.contentWindow || event.origin!==GEOMETRY || event.data?.type!=='cosmic-game-audio-ready')return;
      geometryReady=true;
      button.hidden=false;
      available=true;
      render();
    });
    button.addEventListener('click',()=>{
      const target=setFrame(frame,!muted);
      available=target===true||(target==='geometry'&&geometryReady);
      if(available)muted=!muted;
      else announce('Use the sound controls inside this externally hosted game.');
      render();
    });
    frame.addEventListener('load',refresh);
    refresh();
    return {reset(){muted=false;refresh();}};
  }
  const RX='<script data-cosmic-game-audio-inline>';
  function inject(html){
    if(html.includes(RX))return html;
    const tag=RX+'('+install.toString()+')(window);'+'</script>';
    const head=html.match(/<head\b[^>]*>/i), first=html.search(/<script\b/i);
    const at=head&&(first<0||head.index<first)?head.index+head[0].length:(html.match(/^\s*<!doctype[^>]*>/i)?.[0].length||0);
    return html.slice(0,at)+tag+html.slice(at);
  }
  root.CosmicGameAudio={setupButton,inject};
  if(root.document?.currentScript?.hasAttribute('data-cosmic-game-audio-receiver'))install(root);
})(globalThis);
