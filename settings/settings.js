document.addEventListener('DOMContentLoaded', () => {
  const settings = window.CosmicSettings;
  if (!settings) { console.error('Cosmic Settings Engine did not load.'); return; }
  const themes = settings.THEMES;
  const grid = document.getElementById('themeGrid');
  const current = () => localStorage.getItem('cosmic-theme') || 'default';

  Object.entries(themes).forEach(([id, theme]) => {
    const card = document.createElement('button');
    card.type='button'; card.className='theme-card'; card.dataset.theme=id;
    card.innerHTML=`<div class="theme-swatch" style="background:${theme.bg};border:1px solid ${theme.accent};box-shadow:0 0 8px ${theme.accent}55"></div><div class="theme-name">${theme.label}</div>`;
    card.addEventListener('click',()=>{settings.applyTheme(id);settings.applyBackground();markTheme();});
    grid.appendChild(card);
  });
  function markTheme(){document.querySelectorAll('.theme-card').forEach(c=>c.classList.toggle('active',c.dataset.theme===current()));}
  markTheme();

  const colorModeSelect=document.getElementById('colorModeSelect');
  const schedulePanel=document.getElementById('colorSchedule');
  const lightTime=document.getElementById('lightModeTime'),darkTime=document.getElementById('darkModeTime');
  const scheduleStatus=document.getElementById('colorScheduleStatus');
  const color=window.CosmicColorMode;
  const scheduleKey=color?.scheduleKey||'cosmic-color-schedule';
  const syncColorMode=()=>{
    const mode=localStorage.getItem('cosmic-color-mode');
    colorModeSelect.value=mode==='light'||mode==='scheduled'?mode:'dark';
    schedulePanel.hidden=mode!=='scheduled';
    const schedule=color?.getSchedule()||{light:'07:00',dark:'19:00'};
    lightTime.value=schedule.light;darkTime.value=schedule.dark;
    scheduleStatus.textContent='';
  };
  syncColorMode();
  colorModeSelect.addEventListener('change',()=>{
    localStorage.setItem('cosmic-color-mode',colorModeSelect.value);
    syncColorMode();color?.refresh();settings.applyAll();
  });
  for(const input of [lightTime,darkTime])input.addEventListener('change',()=>{
    const light=lightTime.value,dark=darkTime.value;
    if(!color?.isTime(light)||!color.isTime(dark)||light===dark){
      scheduleStatus.textContent='Choose two different times. The last saved schedule is still active.';
      return;
    }
    localStorage.setItem(scheduleKey,JSON.stringify({light,dark}));
    color.refresh();
    scheduleStatus.textContent='Schedule saved.';
  });
  window.addEventListener('storage',e=>{if(!e.key||e.key==='cosmic-color-mode'||e.key===scheduleKey)syncColorMode();});

  const customAccentPicker=document.getElementById('customAccentPicker');
  const resetAccentBtn=document.getElementById('resetAccentBtn');
  const textSizeSelect=document.getElementById('textSizeSelect');
  const fontFamilySelect=document.getElementById('fontFamilySelect');
  const resetCustomizationBtn=document.getElementById('resetCustomizationBtn');
  const syncCustomAppearanceControls=()=>{
    const activeTheme=themes[current()]||themes.default;
    const savedAccent=localStorage.getItem('cosmic-custom-accent')||'';
    if(customAccentPicker)customAccentPicker.value=/^#[0-9a-f]{6}$/i.test(savedAccent)?savedAccent:activeTheme.accent;
    if(textSizeSelect)textSizeSelect.value=localStorage.getItem('cosmic-text-size')||'normal';
    if(fontFamilySelect)fontFamilySelect.value=localStorage.getItem('cosmic-font-family')||'system';
  };
  syncCustomAppearanceControls();
  customAccentPicker?.addEventListener('input',()=>{
    localStorage.setItem('cosmic-custom-accent',customAccentPicker.value);
    settings.applyTheme(current());
    settings.applyBackground();
  });
  resetAccentBtn?.addEventListener('click',()=>{
    localStorage.removeItem('cosmic-custom-accent');
    settings.applyTheme(current());
    settings.applyBackground();
    syncCustomAppearanceControls();
  });
  textSizeSelect?.addEventListener('change',()=>{
    localStorage.setItem('cosmic-text-size',textSizeSelect.value);
    settings.applyCustomization?.();
  });
  fontFamilySelect?.addEventListener('change',()=>{
    localStorage.setItem('cosmic-font-family',fontFamilySelect.value);
    settings.applyCustomization?.();
  });
  resetCustomizationBtn?.addEventListener('click',()=>{
    localStorage.removeItem('cosmic-custom-accent');
    localStorage.removeItem('cosmic-color-mode');
    localStorage.removeItem(scheduleKey);syncColorMode();color?.refresh();
    localStorage.removeItem('cosmic-text-size');
    localStorage.removeItem('cosmic-font-family');
    localStorage.setItem('cosmic-theme','default');
    settings.applyAll();
    markTheme();
    syncCustomAppearanceControls();
  });

  const interactive=document.getElementById('interactiveBgToggle');
  interactive.checked=localStorage.getItem('cosmic-interactive-bg')!=='false';
  interactive.addEventListener('change',()=>{localStorage.setItem('cosmic-interactive-bg',interactive.checked);settings.applyBackground();});

  const anim=document.getElementById('animToggle');
  anim.checked=localStorage.getItem('cosmic-ui-animations')!=='false';
  anim.addEventListener('change',()=>{localStorage.setItem('cosmic-ui-animations',anim.checked);settings.applyBackground();});

  const study=document.getElementById('studyCloakToggle');
  study.checked=localStorage.getItem('disableStudyCloak')==='true';
  study.addEventListener('change',()=>{localStorage.setItem('disableStudyCloak',study.checked);settings.applyStudyCloak();});

  const closeGuard=document.getElementById('closeGuardToggle');
  if(closeGuard){
    closeGuard.checked=localStorage.getItem('cosmic-close-guard')==='true';
    closeGuard.addEventListener('change',()=>{localStorage.setItem('cosmic-close-guard',closeGuard.checked?'true':'false');window.dispatchEvent(new Event('cosmic-exit-warning-changed'));});
  }

  const bgInput=document.getElementById('bgImageInput');
  const bgPreview=document.getElementById('bgImagePreview');
  const savedImage=localStorage.getItem('cosmic-bg-image');
  function showImage(value){bgPreview.classList.toggle('hidden',!value);if(value)bgPreview.style.backgroundImage=`url(\"${value}\")`;}
  showImage(savedImage);
  bgInput.addEventListener('change',()=>{
    const file=bgInput.files&&bgInput.files[0];
    if(!file)return;
    if(!file.type.startsWith('image/')){alert('Please choose an image file.');bgInput.value='';return;}
    if(file.size>2.5*1024*1024){alert('Image is too large. Maximum size is about 2.5 MB.');bgInput.value='';return;}
    const reader=new FileReader();
    reader.onload=()=>{try{localStorage.setItem('cosmic-bg-image',reader.result);showImage(reader.result);settings.applyBackground();}catch{alert('Could not save the image. Browser storage may be full.');}};
    reader.readAsDataURL(file);
  });
  document.getElementById('clearBgImageBtn').addEventListener('click',()=>{localStorage.removeItem('cosmic-bg-image');bgInput.value='';showImage('');settings.applyBackground();});

  const crosshair=document.getElementById('crosshair-style-select');
  crosshair.value=localStorage.getItem('cosmic-crosshair')||'none';
  crosshair.addEventListener('change',()=>{localStorage.setItem('cosmic-crosshair',crosshair.value);settings.applyCrosshair();if(typeof settings.applyCursor==='function')settings.applyCursor();});

  const musicEnable=document.getElementById('musicEnable');
  const musicMute=document.getElementById('musicMute');
  const musicVolume=document.getElementById('musicVolume');
  const musicLabel=document.getElementById('musicVolumeLabel');
  const musicTrack=document.getElementById('musicTrack');
  const musicUpload=document.getElementById('musicUpload');
  const musicStatus=document.getElementById('musicStatus');
  function updateMusicStatus(){
    const custom=localStorage.getItem('cosmic-music-custom');
    const track=localStorage.getItem('cosmic-music-track')||'library-default';
    const enabled=localStorage.getItem('cosmic-music-enabled')==='true';
    if(track==='custom'&&custom)musicStatus.textContent=enabled?'Uploaded MP3 is ready and will play after a user interaction.':'Uploaded MP3 saved. Enable music to play it.';
    else musicStatus.textContent='No bundled Cosmic track is installed yet. Upload an MP3 to use background music.';
  }
  musicEnable.checked=localStorage.getItem('cosmic-music-enabled')==='true';
  musicMute.checked=localStorage.getItem('cosmic-music-muted')==='true';
  musicVolume.value=localStorage.getItem('cosmic-music-volume')||'35';
  musicTrack.value=localStorage.getItem('cosmic-music-track')||'library-default';
  musicLabel.textContent=`${musicVolume.value}%`;
  updateMusicStatus();
  musicEnable.addEventListener('change',()=>{localStorage.setItem('cosmic-music-enabled',musicEnable.checked);settings.applyMusic();updateMusicStatus();});
  musicMute.addEventListener('change',()=>{localStorage.setItem('cosmic-music-muted',musicMute.checked);settings.applyMusic();});
  musicVolume.addEventListener('input',()=>{musicLabel.textContent=`${musicVolume.value}%`;localStorage.setItem('cosmic-music-volume',musicVolume.value);settings.applyMusic();});
  musicTrack.addEventListener('change',()=>{localStorage.setItem('cosmic-music-track',musicTrack.value);settings.applyMusic();updateMusicStatus();});
  musicUpload.addEventListener('change',()=>{
    const file=musicUpload.files&&musicUpload.files[0];
    if(!file)return;
    if(file.size>2.5*1024*1024){alert('MP3 is too large. Maximum size is about 2.5 MB.');musicUpload.value='';return;}
    if(!/audio\/(mpeg|mp3)/.test(file.type)&&!file.name.toLowerCase().endsWith('.mp3')){alert('Please choose an MP3 file.');musicUpload.value='';return;}
    const reader=new FileReader();
    reader.onload=()=>{try{localStorage.setItem('cosmic-music-custom',reader.result);localStorage.setItem('cosmic-music-track','custom');localStorage.setItem('cosmic-music-enabled','true');musicTrack.value='custom';musicEnable.checked=true;settings.applyMusic();updateMusicStatus();}catch{alert('Could not save the MP3. Browser storage may be full.');}};
    reader.readAsDataURL(file);
  });

  const autoCloakGrid=document.getElementById('autoCloakGrid');
  const autoCloakStatus=document.getElementById('autoCloakStatus');
  function markAutoCloak(){
    const policy=window.CosmicAutoCloak;
    const pref=policy?.getPreference()||{enabled:true,type:'blank'};
    const current=pref.enabled?(pref.type||'blank'):'off';
    autoCloakGrid?.querySelectorAll('[data-auto-cloak]').forEach(card=>{
      if(card.dataset.autoCloak==='off'){
        card.hidden=!policy?.canTurnOff();
        card.style.display=card.hidden?'none':'';
      }
      const active=card.dataset.autoCloak===current;
      card.classList.toggle('active',active);
      card.setAttribute('aria-checked',active?'true':'false');
    });
    if(autoCloakStatus){
      autoCloakStatus.textContent=current==='off'
        ?'Auto cloak is off. Cosmic will open normally.'
        :'Auto cloak: '+(current==='blank'?'About:Blank.':'Blob.')+' Cosmic attempts to open the cloak immediately; a click may be required if popups are blocked.';
    }
  }
  autoCloakGrid?.querySelectorAll('[data-auto-cloak]').forEach(card=>{
    card.addEventListener('click',()=>{
      const type=card.dataset.autoCloak;
      window.CosmicAutoCloak?.setPreference(type);
      markAutoCloak();
    });
  });
  window.addEventListener('cosmic-account-authenticated',markAutoCloak);
  window.addEventListener('cosmic-account-logged-out',markAutoCloak);
  window.addEventListener('cosmic-account-verification-pending',markAutoCloak);
  window.addEventListener('cosmic-cloud-sync-complete',markAutoCloak);
  window.addEventListener('storage',event=>{
    if(event.key===null||['cosmicCloudAccountV1','cosmicAutoCloakV3','cosmicOwnerAutoCloakV1'].includes(event.key))markAutoCloak();
  });
  markAutoCloak();

  const cloakSelect=document.getElementById('cloakSelect');
  const cloakGrid=document.getElementById('cloakGrid');
  const cloakStatus=document.getElementById('cloakStatus');
  const availableCloakPresets=settings.TAB_CLOAK_PRESETS||{};
  const cloakPresets=[
    {id:'none',label:'None',description:'Restore Cosmic’s original tab title and icon',title:'',url:'',icon:'',accent:'#64748b',iconClass:'fa-ban'},
    ...Object.entries(availableCloakPresets).map(([id,preset])=>({id,...preset}))
  ];
  const savedCloak=localStorage.getItem('savedCloak')||'none';
  cloakSelect.value=cloakPresets.some(p=>p.id===savedCloak)?savedCloak:'none';

  function markCloakSelection(id){
    cloakGrid.querySelectorAll('.cloak-card').forEach(card=>{
      const active=card.dataset.cloak===id;
      card.classList.toggle('active',active);
      card.setAttribute('aria-checked',active?'true':'false');
    });
  }
  function selectCloak(id){
    const preset=cloakPresets.find(item=>item.id===id);
    if(id!=='none'&&!preset){
      if(cloakStatus)cloakStatus.textContent='That tab preset is not available. Reload Settings to refresh the preset list.';
      return;
    }
    const previous=localStorage.getItem('savedCloak')||'none';
    try{
      if(id==='none')localStorage.removeItem('savedCloak');
      else localStorage.setItem('savedCloak',id);
      settings.applyCloak();
      if(id!=='none'&&document.title!==preset.title)throw new Error('Cosmic could not apply the selected tab title.');
      cloakSelect.value=id;
      markCloakSelection(id);
      if(cloakStatus)cloakStatus.textContent=id==='none'?'Original Cosmic tab title and icon restored.':preset.label+' tab title and icon applied.';
    }catch(error){
      try{
        if(previous==='none')localStorage.removeItem('savedCloak');
        else localStorage.setItem('savedCloak',previous);
        settings.applyCloak();
      }catch(restoreError){console.error('Could not restore the previous Tab Cloak setting.',restoreError);}
      cloakSelect.value=previous;
      markCloakSelection(previous);
      console.error('Could not apply the Tab Cloak preset.',error);
      if(cloakStatus)cloakStatus.textContent='Could not apply that tab preset. Please try again.';
    }
  }
  function addCloakFallback(iconWrap,iconClass){
    const glyph=document.createElement('i');
    glyph.className='fas '+(iconClass||'fa-globe');
    glyph.setAttribute('aria-hidden','true');
    iconWrap.appendChild(glyph);
  }

  cloakPresets.forEach(preset=>{
    const {id,label,description,title,url,icon,fallbackIcon,accent,iconClass}=preset;
    const card=document.createElement('button');
    card.type='button';
    card.className='cloak-card';
    card.dataset.cloak=id;
    if(url)card.dataset.siteUrl=url;
    card.title=url?label+' · '+url:label;
    card.setAttribute('role','radio');
    card.setAttribute('aria-checked',id===cloakSelect.value?'true':'false');

    const iconWrap=document.createElement('span');
    iconWrap.className='cloak-icon';
    iconWrap.style.setProperty('--cloak-accent',accent||'#64748b');
    if(icon){
      const image=document.createElement('img');
      image.className='cloak-image';
      image.alt='';
      image.loading='lazy';
      image.decoding='async';
      image.src=icon;
      image.addEventListener('error',()=>{
        if(fallbackIcon&&image.src!==fallbackIcon){
          image.src=fallbackIcon;
          return;
        }
        image.remove();
        addCloakFallback(iconWrap,iconClass);
      });
      iconWrap.appendChild(image);
    }else{
      addCloakFallback(iconWrap,iconClass);
    }

    const copy=document.createElement('span');
    copy.className='cloak-copy';
    const name=document.createElement('strong');
    name.textContent=label;
    const detail=document.createElement('small');
    detail.textContent=description||(title?'Tab title: '+title:'No tab title or icon override');
    copy.append(name,detail);

    const check=document.createElement('span');
    check.className='cloak-check';
    const checkIcon=document.createElement('i');
    checkIcon.className='fas fa-check';
    checkIcon.setAttribute('aria-hidden','true');
    check.appendChild(checkIcon);

    card.append(iconWrap,copy,check);
    card.addEventListener('click',()=>selectCloak(id));
    cloakGrid.appendChild(card);
  });
  markCloakSelection(cloakSelect.value);
  if(!Object.keys(availableCloakPresets).length&&cloakStatus){
    cloakStatus.textContent='Tab presets could not load. Reload Settings to refresh them.';
    console.error('Cosmic Settings did not receive the shared Tab Cloak preset registry.');
  }

  const panicKey=document.getElementById('panicKeyInput'),panicUrl=document.getElementById('panicUrlInput');
  const panicMode=document.getElementById('panicModeSelect'),panicDecoy=document.getElementById('panicDecoySelect'),previewDecoyBtn=document.getElementById('previewDecoyBtn');
  panicKey.value=localStorage.getItem('cosmic-panic-key')||'`';
  panicUrl.value=localStorage.getItem('cosmic-panic-url')||'';
  if(panicMode){
    panicMode.value=localStorage.getItem('cosmic-panic-mode')||(panicUrl.value?'redirect':'decoy');
    panicMode.addEventListener('change',()=>{localStorage.setItem('cosmic-panic-mode',panicMode.value);settings.applyPanicShortcut();});
  }
  if(panicDecoy){
    const templates=window.CosmicPanic?.templates||{};
    Object.entries(templates).forEach(([id,tpl])=>{
      const opt=document.createElement('option');opt.value=id;opt.textContent=tpl.label||id;panicDecoy.appendChild(opt);
    });
    panicDecoy.value=localStorage.getItem('cosmic-panic-decoy-template')||'goguardian';
    panicDecoy.addEventListener('change',()=>{localStorage.setItem('cosmic-panic-decoy-template',panicDecoy.value);});
  }
  previewDecoyBtn?.addEventListener('click',()=>{
    const tplId=panicDecoy?.value||localStorage.getItem('cosmic-panic-decoy-template')||'goguardian';
    window.CosmicPanic?.preview?.(tplId);
  });
  panicKey.addEventListener('keydown',e=>{e.preventDefault();if(['Escape','Shift','Control','Alt','Meta'].includes(e.key))return;panicKey.value=e.key;localStorage.setItem('cosmic-panic-key',e.key);settings.applyPanicShortcut();panicKey.blur();});
  panicUrl.addEventListener('change',()=>{localStorage.setItem('cosmic-panic-url',panicUrl.value.trim());settings.applyPanicShortcut();});
  document.addEventListener('click',()=>window.CosmicCloudProfile?.scheduleSync?.(2500),{passive:true});
  document.addEventListener('change',()=>window.CosmicCloudProfile?.scheduleSync?.(1500),{passive:true});

  document.getElementById('clearDataBtn').addEventListener('click',()=>{
    if(!confirm('Reset all Cosmic settings saved in this browser?'))return;
    Object.keys(localStorage).filter(k=>k.startsWith('cosmic-')||['disableStudyCloak','savedCloak','cosmicAutoCloakV3','cosmicOwnerAutoCloakV1'].includes(k)).forEach(k=>localStorage.removeItem(k));
    alert('Cosmic settings reset. Reloading…'); location.reload();
  });
  document.getElementById('backButton').addEventListener('click',()=>{if(history.length>1)history.back();else window.location.href='../pages/lessons/lessons.html';});
});
