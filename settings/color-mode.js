/* Shared local-clock appearance for Settings, Command Center and Chat. */
(() => {
  if (window.CosmicColorMode) return;
  const script=document.currentScript, root=document.documentElement;
  const defaultMode=script?.dataset.defaultMode==='light'?'light':'dark';
  const modeKey='cosmic-color-mode', scheduleKey='cosmic-color-schedule';
  const defaults={light:'07:00',dark:'19:00'};
  const read=key=>{try{return localStorage.getItem(key);}catch(_){return null;}};
  const isTime=value=>typeof value==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(value);
  function getSchedule(){
    try {
      const value=JSON.parse(read(scheduleKey));
      if(isTime(value?.light)&&isTime(value?.dark)&&value.light!==value.dark)return value;
    } catch(_){}
    return {...defaults};
  }
  const toMinutes=time=>Number(time.slice(0,2))*60+Number(time.slice(3));
  function getMode(now=new Date()){
    const preference=read(modeKey);
    if(preference!=='scheduled')return preference==='light'||preference==='dark'?preference:defaultMode;
    const schedule=getSchedule(), light=toMinutes(schedule.light), dark=toMinutes(schedule.dark);
    const minute=now.getHours()*60+now.getMinutes();
    return (light<dark?minute>=light&&minute<dark:minute>=light||minute<dark)?'light':'dark';
  }
  let timer, lastMode;
  function refresh(){
    clearTimeout(timer);
    const now=new Date(), mode=getMode(now);
    root.dataset.cosmicColorMode=mode;
    if(mode!==lastMode){
      lastMode=mode;
      window.dispatchEvent(new CustomEvent('cosmic-color-mode-changed',{detail:mode}));
    }
    // Recheck at each local minute boundary, not after a fixed number of hours;
    // wake, timezone changes and daylight saving can all move the clock.
    if(read(modeKey)==='scheduled')timer=setTimeout(refresh,60000-now.getSeconds()*1000-now.getMilliseconds());
  }
  window.CosmicColorMode={getMode,getSchedule,isTime,refresh,modeKey,scheduleKey};
  refresh();
  if(script&&!script.hasAttribute('data-mode-only')){
    const link=document.createElement('link');
    link.rel='stylesheet';
    link.href=new URL('settings-light.css?v=4',script.src).href;
    document.head.appendChild(link);
  }
  window.addEventListener('storage',event=>{if(!event.key||event.key===modeKey||event.key===scheduleKey)refresh();});
  window.addEventListener('focus',refresh);
  window.addEventListener('pageshow',refresh);
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')refresh();});
})();
