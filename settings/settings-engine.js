(function () {
  const THEMES={default:{label:'Cosmic Default',bg:'#061410',accent:'#2dccff'},crimson:{label:'Crimson',bg:'#0d0606',accent:'#ff3b3b'},purple:{label:'NXOS Purple',bg:'#0b0813',accent:'#8b00ff'},cyan:{label:'Cyber Cyan',bg:'#041018',accent:'#00f2ff'},emerald:{label:'Matrix Green',bg:'#04140c',accent:'#00ff88'},midnight:{label:'Midnight',bg:'#000000',accent:'#888888'},ocean:{label:'Ocean',bg:'#051425',accent:'#0088ff'},amber:{label:'Amber',bg:'#1a1005',accent:'#ffb020'},rose:{label:'Rose',bg:'#1a0a12',accent:'#ff5ca8'},vampire:{label:'Vampire',bg:'#0d0202',accent:'#ff0000'},forest:{label:'Forest',bg:'#030c05',accent:'#00cc44'},cyberpunk:{label:'Cyberpunk',bg:'#1c0024',accent:'#fcee0a'},toxic:{label:'Toxic',bg:'#0f1402',accent:'#a3ff00'},solar:{label:'Solar',bg:'#140700',accent:'#ff5500'},ice:{label:'Ice',bg:'#0f191c',accent:'#00f3ff'},arcade:{label:'Arcade',bg:'#120421',accent:'#ff007f'},bubblegum:{label:'Bubblegum',bg:'#3d2b34',accent:'#ffb7b2'},desert:{label:'Desert Strike',bg:'#211e14',accent:'#d4af37'},royal:{label:'Royal Luxury',bg:'#1b0a24',accent:'#ffd700'},ghost:{label:'Ghostly',bg:'#1d242a',accent:'#708090'},espresso:{label:'Cocoa Espresso',bg:'#1c140f',accent:'#875c36'},copper:{label:'Chrono Copper',bg:'#241610',accent:'#b87333'},eclipse:{label:'Crimson Eclipse',bg:'#101017',accent:'#800020'},cotton:{label:'Cotton Candy',bg:'#1b2836',accent:'#ffa6c9'},moonlight:{label:'Moonlight',bg:'#101420',accent:'#7b92b5'},neon:{label:'Neon Pulse',bg:'#090314',accent:'#00ffef'},rgb:{label:'Fading RGB',bg:'#050505',accent:'#00ffef'},matrix:{label:'Matrix Rain',bg:'#000000',accent:'#00ff00'},cosmic:{label:'Cosmic Void',bg:'#0b0414',accent:'#7f00ff'},magma:{label:'Magma Core',bg:'#260f02',accent:'#ff3b00'},glacial:{label:'Glacial Shard',bg:'#122028',accent:'#7fe9ff'},titanium:{label:'Industrial Titanium',bg:'#161618',accent:'#c0c0c0'},aurora:{label:'Aurora Sky',bg:'#0c1520',accent:'#00ffa6'},starforge:{label:'Starforge',bg:'#140024',accent:'#ff00c8'},lab:{label:'Laboratory Sterile',bg:'#181b20',accent:'#c8e6ff'},dragon:{label:'Dragon Scale',bg:'#141c10',accent:'#cc0000'},storm:{label:'Stormfront',bg:'#111923',accent:'#8bb8ff'}};
  const get=(key,fallback)=>localStorage.getItem(key)??fallback;
  const root=document.documentElement;
  const originalTitle=document.title||'Cosmic';
  let originalFaviconLinks=null;
  let generatedCloakIcon=null;
  // One shared preset registry drives both Settings cards and the live tab favicon.
  // Keep the legacy "google" id so existing saved preferences continue to work.
  const TAB_CLOAK_PRESETS = Object.freeze({
    google: {
      label: 'Google Search',
      description: 'Tab title: Google Search',
      url: 'https://www.google.com/',
      title: 'Google Search',
      icon: '',
      fallbackIcon: 'data:image/png;base64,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',
      accent: '#4285f4',
      iconClass: 'fa-magnifying-glass'
    },
    classroom: {
      label: 'Google Classroom',
      description: 'Tab title: Home',
      url: 'https://classroom.google.com/',
      title: 'Home',
      icon: 'https://ssl.gstatic.com/classroom/ic_product_classroom_32.png',
      fallbackIcon: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAYAAACqaXHeAAACJElEQVR4nO2bsU7DMBCGL6jiDViKxMRaMaCyI/oIIB6ApW+BeIsuPEAFj0DVHcSAujIh0aVvgCqFKZbj2uezneTi2N/kytf0vz/nc5QmRVmWkDJH3AK4Sd6Akc+XxvNNB9fNdjEpXOILag/oc9ImKGaQlkCMyQPQdFsNiDX5Cpt+dAn4JP9zdynGZy+faOzX94MYX5w/o7Gn109i/Lt+dJVlXA5GA1yTlxNXUY2QE1dRjZATV3E1QmeCdgnEXvYmdHkdGBBa9rZ57Oyr89jZp8zrUPNL/kIoGyB/8F37tm4vz9u6vTxva3I+uwFAPU+vS+GK7WIixvsVLQ4AYDejx06XtNjxfGMORKhtg9QKUEXK7FfHYjy6+UOPs5tdifHJ2zsaO13eivHH/asxjmpEtSUGVYAOW9IytqRlsKRDcG6C2NnvA676gitALk0uQqojb4PcArjJBnAL4CYbwC2Am2wAtwBusgHcArjJBnAL4CYbwC2Am2wAtwBusgHcArjJBnAL4CZ5A4LvCrd1v74rkq8AZwN8/4PrCld9yVeA74OSANCvv8l8KzOoCfr8KMW0LpdZ8ksgG8AtgJvkDWj8CRGA8N0B+37TDbLxCmh7a2z6+DUDXF82iBU5z+R7QOMGtH0R0/TxtY/LD/VpcYDDZa6tgKH2AvL7AqbgmDHlg/aAoZiA5WFtgrGbYNNP2gViNYGim/zipEyfd4nW3hwdKslfCf4DQHC+Xe+9yukAAAAASUVORK5CYII=',
      accent: '#1967d2',
      iconClass: 'fa-chalkboard'
    },
    drive: {
      label: 'Google Drive',
      description: 'Tab title: Home- Google Drive',
      url: 'https://drive.google.com/',
      title: 'Home- Google Drive',
      icon: 'https://ssl.gstatic.com/images/branding/product/2x/hh_drive_36dp.png',
      fallbackIcon: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAYAAACqaXHeAAACL0lEQVR4nO1by1EEIRB9WCbiwVAMwCg2A8sQLDMwCgMwlD0YynixKeYLDd3QMPNOWyuz0+/TME6Bm6YJZ8ZD6wJa4zHzOsuxcZzBHAEskw4R1hkVI7UFeiG/RLTuWAJ6JR6COGym4SgBI5APsclnT4DRyBNWvE6/DG4JMKr7hBm/5SQoTt59vLLGT+/f0iVs3gb/k6JqC3DJ4/cT7nbXKWYH1xwQfBaNf477/to6KZgApQTUjnEJdFrg6Y03PnCfUEtEcQF6ch8QFsDd7iLuz35PGW1XgQPyBG0RxATIct8AxASYvp55FyS4T9BMgVwCuOu+EbSZAxjuE7RSICJAr+4DLRKQ4T5BIwXFArDcLyDv7ycsQpEAPUefUK8FBNwnSKYgW4AR3AdqJUDQfYJUCrIEGMV9oEICNF9ySqSALcBI7gPKCSD32f8oMVCaApYAHPeX0bcqwvVaPHVgifv+e4MpuBKQMkjCff93Yym4EhAbIOm+H2coBVEBOE9yVh6SOCI0awHNFHCQJIBWCiy0wjUJpg4cNQWnT4ALtssn7RDRWBbxw9rfzMfLLjXXPgHtyAPIaIEenwuOoJ6AQxEauw9kCiDyns8AeWAugFpFRluhbKdoUQqMuA9UfA7wKTBEHlgLwKqu0sZmDXieWwnQs8iG+7Mi3M7ByZHPDMwE2JsDlK1qhhWvo0lwNBE2+cSOzdFFPbfEoZGpy2CvaYjWzTk6G/6Y5USonR3Ovoll/AHoJ56wGo4H3AAAAABJRU5ErkJggg==',
      accent: '#0f9d58',
      iconClass: 'fa-hard-drive'
    },
    mail: {
      label: 'Google',
      description: 'Tab title: Google',
      url: 'https://google.com/',
      title: 'Google',
      icon: 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcQ-F3_6hB9cUkv5vxi_GjFofm5vzlirScxhq6A6x3R_XdlkCr0lhjO4p04&s=10',
      fallbackIcon: 'data:image/png;base64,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',
      accent: '#4285f4',
      iconClass: 'fa-envelope'
    },
    canvas: {
      label: 'Canvas',
      description: 'Tab title: Dashboard',
      url: 'https://forsyth.instructure.com/',
      title: 'Dashboard',
      icon: 'https://du11hjcvx0uqb.cloudfront.net/dist/images/favicon-e10d657a73.ico',
      fallbackIcon: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAYAAACqaXHeAAACEklEQVR4nO1b2ZWDMBAz+7YN+qAQyqQQ+qAQ9ot9TuJjxpZ8Rr8JY0toxjYDy33fZmb81J5AbUwvwG/qhde+NZc763Eu2msWTQ1okbQPUjHEKdATeWPk8406oDfiLoTcEHTACOSNCfPwCjAK+Qc+PtMvg04BRrv7D1y8PopgCfLrcQZ/v/aNPf5/UUzeCCkHzPo/UxCqAFrisTgMIV5qANL+KPKMmDZPuAMYxF3xUW6ALoNs8oyxYAKUJI8cE5IC2onE7KuJtx5nVjpkO0Az2WvfRJOV/i9lDu8osg9IvUPPdcz0ynKAZGKIah2LUSUFSpEPxdKmigu00yBj12bHRMWn1ADm3h0dO8kBNdZ8FuApwD7KovF9IqS9oKb9GWNDHVDC/utxQoUoshNkwBah6lmgBeS4olsHuJDiiqEESEmFIQTIqQHdCjDtM0HECdCGWoCaW116X2BGwAXo7aSYJEBvJ74QKCnAdAH6LECrAezeYPXOkCQNkCK4YiHckOWAUiLEYjTfGEnt6JZYUbJrgLaFJSGltXb1s8C1b+qGJgrNNEZq7A0QY3b3TBA9FrwIsju61M5Qyvv2PrB7gzko9p4gyg3dvif44J1A7TdFbTi/Fxj1XWFjPtPcuQoga0FLcPH6PhHy/TCaC3x8gg4YRYQQD/Fncz0WRskNFNeA3twgna/qw0kbLTqC/uXoiJh+GfwDIk4DIyQ4wikAAAAASUVORK5CYII=',
      accent: '#e66000',
      iconClass: 'fa-layer-group'
    },
    clever: {
      label: 'Clever',
      description: 'Tab title: Clever | Portal',
      url: 'https://clever.com/',
      title: 'Clever | Portal',
      icon: 'https://assets.clever.com/favicon.ico',
      accent: '#2563eb',
      iconClass: 'fa-graduation-cap'
    },
    khan: {
      label: 'Khan Academy',
      description: 'Tab title: Dashboard | Khan Academy',
      url: 'https://www.khanacademy.org/',
      title: 'Dashboard | Khan Academy',
      icon: 'https://cdn.kastatic.org/images/favicon.ico',
      accent: '#14bf96',
      iconClass: 'fa-leaf'
    },
    docs: {
      label: 'Google Docs',
      description: 'Tab title: Untitled document - Google Docs',
      url: 'https://docs.google.com/',
      title: 'Untitled document - Google Docs',
      icon: 'https://ssl.gstatic.com/docs/documents/images/kix-favicon-2023q4.ico',
      accent: '#4285f4',
      iconClass: 'fa-file-lines'
    },
    slides: {
      label: 'Google Slides',
      description: 'Tab title: Untitled presentation - Google Slides',
      url: 'https://docs.google.com/presentation/',
      title: 'Untitled presentation - Google Slides',
      icon: 'https://ssl.gstatic.com/docs/presentations/images/favicon-2023q4.ico',
      accent: '#f4b400',
      iconClass: 'fa-display'
    },
    sheets: {
      label: 'Google Sheets',
      description: 'Tab title: Untitled spreadsheet - Google Sheets',
      url: 'https://docs.google.com/spreadsheets/',
      title: 'Untitled spreadsheet - Google Sheets',
      icon: 'https://ssl.gstatic.com/docs/spreadsheets/images/favicon-2023q4.ico',
      accent: '#0f9d58',
      iconClass: 'fa-table'
    },
    desmos: {
      label: 'Desmos Graphing',
      description: 'Tab title: Desmos | Graphing Calculator',
      url: 'https://www.desmos.com/calculator',
      title: 'Desmos | Graphing Calculator',
      icon: 'https://www.desmos.com/assets/img/apps/graphing/favicon.ico',
      accent: '#2f72dc',
      iconClass: 'fa-chart-line'
    },
    edpuzzle: {
      label: 'Edpuzzle',
      description: 'Tab title: Edpuzzle',
      url: 'https://edpuzzle.com/',
      title: 'Edpuzzle',
      icon: 'https://edpuzzle.com/favicon.ico',
      accent: '#2563eb',
      iconClass: 'fa-puzzle-piece'
    },
    ixl: {
      label: 'IXL Learning',
      description: 'Tab title: IXL | Math, Language Arts, Science',
      url: 'https://www.ixl.com/',
      title: 'IXL | Math, Language Arts, Science',
      icon: 'https://www.ixl.com/favicon.ico',
      accent: '#54b728',
      iconClass: 'fa-square-check'
    },
    schoology: {
      label: 'Schoology',
      description: 'Tab title: Home | Schoology',
      url: 'https://app.schoology.com/',
      title: 'Home | Schoology',
      icon: 'https://asset-cdn.schoology.com/sites/all/themes/schoology_theme/favicon.ico',
      accent: '#0284c7',
      iconClass: 'fa-school'
    },
    wikipedia: {
      label: 'Wikipedia',
      description: 'Tab title: Wikipedia, the free encyclopedia',
      url: 'https://en.wikipedia.org/',
      title: 'Wikipedia, the free encyclopedia',
      icon: 'https://en.wikipedia.org/static/favicon/wikipedia.ico',
      accent: '#3366cc',
      iconClass: 'fa-book-open'
    },
    brainly: {
      label: 'Brainly',
      description: 'Tab title: Brainly - Homework Help',
      url: 'https://brainly.com/',
      title: 'Brainly - Homework Help',
      icon: 'https://brainly.com/favicon.ico',
      accent: '#0ea5e9',
      iconClass: 'fa-brain'
    },
    gimkit: {
      label: 'Gimkit',
      description: 'Tab title: Gimkit - live learning game show',
      url: 'https://www.gimkit.com/',
      title: 'Gimkit - live learning game show',
      icon: 'https://www.gimkit.com/favicon.ico',
      accent: '#4f46e5',
      iconClass: 'fa-bolt'
    },
    blooket: {
      label: 'Blooket',
      description: 'Tab title: Blooket',
      url: 'https://www.blooket.com/',
      title: 'Blooket',
      icon: 'https://www.blooket.com/favicon.ico',
      accent: '#0891b2',
      iconClass: 'fa-cubes'
    },
    quizlet: {
      label: 'Quizlet',
      description: 'Tab title: Quizlet: Study Tools & Flashcards',
      url: 'https://quizlet.com/',
      title: 'Quizlet: Study Tools & Flashcards',
      icon: 'https://quizlet.com/favicon.ico',
      accent: '#4255ff',
      iconClass: 'fa-clone'
    }
  });
  const CROSSHAIRS={original:['+', '#2dccff'], 'cyan-hud':['⊕','#00f2ff'], 'red-reticle':['⊙','#ff3b3b'], 'gold-lock':['✣','#ffd700'], 'minimal-dot':['•','#ffffff'], 'neon-pulse':['✦','#00ffef'], 'mono-sharp':['×','#ffffff'], 'purple-tactical':['⊹','#a855f7']};
  let cloakObserver=null;
  let musicReady=false;

  function applyTheme(name){
    const key=Object.prototype.hasOwnProperty.call(THEMES,name)?name:'default',t=THEMES[key];
    localStorage.setItem('cosmic-theme',key); root.dataset.cosmicTheme=key;
    const customAccent=get('cosmic-custom-accent','').trim();
    const accent=/^#[0-9a-f]{6}$/i.test(customAccent)?customAccent:t.accent;
    root.style.setProperty('--cosmic-bg',t.bg); root.style.setProperty('--cosmic-accent',accent); root.style.setProperty('--accent',accent);
    root.style.setProperty('--card-border',accent+'66'); root.style.setProperty('--card-hover',accent+'22'); root.style.setProperty('--bg',t.bg);
    const body=document.body;
    if(body){body.dataset.cosmicTheme=key;body.style.setProperty('--cosmic-bg',t.bg);body.style.setProperty('--cosmic-accent',accent);body.style.setProperty('--accent',accent);}
    root.classList.toggle('cosmic-rgb-theme',key==='rgb'&&!customAccent);
  }

  function applyCustomization(){
    const size=get('cosmic-text-size','normal');
    const sizeMap={small:'14px',normal:'',large:'18px'};
    root.style.fontSize=Object.prototype.hasOwnProperty.call(sizeMap,size)?sizeMap[size]:'';
    const font=get('cosmic-font-family','system');
    const fontMap={
      system:'',
      inter:'"Inter",system-ui,-apple-system,sans-serif',
      mono:'ui-monospace,SFMono-Regular,Menlo,Consolas,monospace',
      serif:'Georgia,"Times New Roman",serif',
      rounded:'"Trebuchet MS","Segoe UI",system-ui,sans-serif'
    };
    const chosen=Object.prototype.hasOwnProperty.call(fontMap,font)?fontMap[font]:'';
    if(document.body){
      document.body.style.fontFamily=chosen;
    }
  }

  function applyBackground(){
    const body=document.body; if(!body)return;
    const image=get('cosmic-bg-image','');
    const interactive=get('cosmic-interactive-bg','true')==='true';
    const animations=get('cosmic-ui-animations','true')==='true';
    body.classList.toggle('cosmic-interactive-bg',interactive);
    body.classList.toggle('cosmic-no-animations',!animations);
    body.classList.toggle('cosmic-custom-background',!!image);
    const bg=getComputedStyle(root).getPropertyValue('--cosmic-bg').trim()||'#061410';
    const accent=getComputedStyle(root).getPropertyValue('--cosmic-accent').trim()||'#2dccff';
    body.style.setProperty('background-color',bg,'important');
    const x=body.style.getPropertyValue('--cosmic-mx')||'20%';
    const y=body.style.getPropertyValue('--cosmic-my')||'20%';
    const layers=[];
    if(interactive)layers.push(`radial-gradient(circle at ${x} ${y}, color-mix(in srgb, ${accent} 14%, transparent), transparent 30%)`,`radial-gradient(circle at 80% 80%, color-mix(in srgb, ${accent} 8%, transparent), transparent 35%)`);
    if(image)layers.push('linear-gradient(rgba(0,0,0,.48),rgba(0,0,0,.48))',`url("${image}")`);
    body.style.setProperty('background-image',layers.length?layers.join(','):'none','important');
    body.style.setProperty('background-attachment',image?'fixed':'scroll','important');
    body.style.setProperty('background-size',image?'cover':'auto','important');
    body.style.setProperty('background-position','center','important');
    body.style.setProperty('background-repeat',image?'no-repeat':'','important');
  }

  function makeCloakIcon(accent){
    const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="${accent}"/><text x="32" y="43" text-anchor="middle" font-family="Arial,sans-serif" font-size="34" font-weight="700" fill="white">C</text></svg>`;
    return 'data:image/svg+xml;charset=UTF-8,'+encodeURIComponent(svg);
  }

  function rememberOriginalFavicons(){
    if(originalFaviconLinks)return;
    originalFaviconLinks=new Map(
      Array.from(document.querySelectorAll('link[rel~="icon"]'))
        .map(link=>[link,link.getAttribute('href')])
    );
  }

  function setDocumentFavicon(href,fallbackHref){
    rememberOriginalFavicons();
    let links=Array.from(document.querySelectorAll('link[rel~="icon"]'));
    if(!links.length){
      generatedCloakIcon=document.createElement('link');
      generatedCloakIcon.rel='icon';
      generatedCloakIcon.dataset.cosmicCloak='true';
      document.head.appendChild(generatedCloakIcon);
      links=[generatedCloakIcon];
      originalFaviconLinks.set(generatedCloakIcon,null);
    }
    links.forEach(link=>{
      if(!originalFaviconLinks.has(link))originalFaviconLinks.set(link,link.getAttribute('href'));
      link.dataset.cosmicCloak='true';
      link.onerror=fallbackHref?()=>{
        link.onerror=null;
        setDocumentFavicon(fallbackHref,null);
        syncTopLevelTab(true,document.title,fallbackHref,fallbackHref);
      }:null;
      link.href=href;
    });
  }

  function restoreDocumentFavicons(){
    rememberOriginalFavicons();
    originalFaviconLinks.forEach((href,link)=>{
      if(!link.isConnected)return;
      if(href===null)link.removeAttribute('href');
      else link.setAttribute('href',href);
      delete link.dataset.cosmicCloak;
      link.onerror=null;
    });
    if(generatedCloakIcon){
      generatedCloakIcon.remove();
      generatedCloakIcon=null;
    }
  }

  function syncTopLevelTab(enabled,title,icon,fallbackIcon){
    if(window.top===window)return;
    try{
      window.top.postMessage({
        type:'cosmic-tab-cloak',
        enabled:enabled===true,
        title:String(title||'Cosmic').slice(0,120),
        icon:icon||'',
        fallbackIcon:fallbackIcon||''
      },'*');
    }catch(error){
      console.warn('Cosmic could not sync the tab appearance to its cloak window.',error);
    }
  }

  function applyCloak(){
    const cloak=get('savedCloak','none');
    if(!document.head)return;
    const preset=TAB_CLOAK_PRESETS[cloak];
    if(cloak==='none'||!preset){
      document.title=originalTitle;
      restoreDocumentFavicons();
      syncTopLevelTab(false,originalTitle,'','');
    }else{
      document.title=preset.title;
      const fallbackIcon=preset.fallbackIcon||makeCloakIcon(preset.accent);
      const iconUrl=preset.icon||fallbackIcon;
      setDocumentFavicon(iconUrl,fallbackIcon);
      syncTopLevelTab(true,preset.title,iconUrl,fallbackIcon);
    }
    if(!cloakObserver){
      cloakObserver=new MutationObserver(()=>{
        const activeCloak=get('savedCloak','none');
        const activePreset=TAB_CLOAK_PRESETS[activeCloak];
        if(activeCloak==='none'||!activePreset)return;
        if(document.title!==activePreset.title)document.title=activePreset.title;
        const fallbackIcon=activePreset.fallbackIcon||makeCloakIcon(activePreset.accent);
        const activeIconUrl=activePreset.icon||fallbackIcon;
        const links=Array.from(document.querySelectorAll('link[rel~="icon"]'));
        if(!links.length||links.some(link=>link.getAttribute('href')!==activeIconUrl)){
          setDocumentFavicon(activeIconUrl,fallbackIcon);
          syncTopLevelTab(true,activePreset.title,activeIconUrl,fallbackIcon);
        }
      });
      cloakObserver.observe(document.head,{childList:true,subtree:true,characterData:true});
    }
  }

  function applyStudyCloak(){
    const body=document.body;if(!body)return;
    const disabled=get('disableStudyCloak','false')==='true';
    body.classList.toggle('cosmic-study-cloak-disabled',disabled);
    const hide=()=>{const el=document.getElementById('educational-cloak');if(el)el.style.display=disabled?'none':'';};
    hide();
    if(!body.dataset.cosmicStudyObserver){const observer=new MutationObserver(hide);observer.observe(body,{childList:true,subtree:true});body.dataset.cosmicStudyObserver='true';}
  }

  function applyCrosshair(){
    const body=document.body;if(!body)return;
    const selected=get('cosmic-crosshair','none');
    const style=CROSSHAIRS[selected];
    let el=document.getElementById('cosmic-crosshair');
    // Unknown values fail closed too: never leave an unwanted marker at screen center.
    if(selected==='none'||!style){if(el)el.remove();return;}
    if(!el){
      el=document.createElement('div');
      el.id='cosmic-crosshair';
      el.setAttribute('aria-hidden','true');
      el.dataset.cosmicCrosshair='true';
      body.appendChild(el);
      Object.assign(el.style,{position:'fixed',left:'50%',top:'50%',transform:'translate(-50%,-50%)',zIndex:'2147482999',pointerEvents:'none',userSelect:'none',font:'700 24px/1 system-ui,sans-serif',textAlign:'center'});
    }
    const [symbol,color]=style;
    el.textContent=symbol;
    el.style.color=color;
    el.style.textShadow=`0 0 7px ${color}`;
  }

  function applyCursor(){
    const selected=get('cosmic-crosshair','none');
    const style=CROSSHAIRS[selected];
    let tag=document.getElementById('cosmic-custom-cursor-style');
    if(selected==='none'||!style){
      if(tag)tag.remove();
      document.documentElement.style.cursor='';
      return;
    }
    const [symbol,color]=style;
    const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32"><text x="16" y="21" text-anchor="middle" font-family="system-ui,sans-serif" font-size="22" font-weight="700" fill="${color}">${symbol}</text></svg>`;
    const url=`url("data:image/svg+xml,${encodeURIComponent(svg)}") 16 16, crosshair`;
    if(!tag){
      tag=document.createElement('style');
      tag.id='cosmic-custom-cursor-style';
      document.head.appendChild(tag);
    }
    tag.textContent=`html,body,a,button,[role="button"]{cursor:${url}!important;}`;
  }

  function ensureMusicElement(){
    const body=document.body;if(!body)return null;
    let audio=document.getElementById('cosmic-background-audio');
    if(!audio){audio=document.createElement('audio');audio.id='cosmic-background-audio';audio.loop=true;audio.preload='auto';audio.setAttribute('aria-hidden','true');audio.style.display='none';body.appendChild(audio);}
    return audio;
  }

  function applyMusic(){
    const audio=ensureMusicElement();if(!audio)return;
    const enabled=get('cosmic-music-enabled','false')==='true';
    const muted=get('cosmic-music-muted','false')==='true';
    const volume=Math.max(0,Math.min(1,Number(get('cosmic-music-volume','35'))/100));
    const track=get('cosmic-music-track','library-default');
    const custom=get('cosmic-music-custom','');
    audio.volume=volume;audio.muted=muted;
    const src=track==='custom'?custom:'';
    if(audio.dataset.cosmicSrc!==src){audio.dataset.cosmicSrc=src;audio.src=src;if(src)audio.load();}
    if(!enabled||!src){audio.pause();return;}
    if(musicReady)audio.play().catch(()=>{});
  }

  function enableMusicGesture(){if(musicReady)return;musicReady=true;applyMusic();document.removeEventListener('pointerdown',enableMusicGesture,true);document.removeEventListener('keydown',enableMusicGesture,true);}

  function applyPanicShortcut(){
    if(window.__cosmicPanicHandler){
      window.removeEventListener('keydown',window.__cosmicPanicHandler,true);
      window.__cosmicPanicHandler=null;
    }
    if(window.CosmicPanic&&typeof window.CosmicPanic.install==='function'){
      window.CosmicPanic.install();
      return;
    }
    window.__cosmicPanicHandler=e=>{const key=localStorage.getItem('cosmic-panic-key'),url=localStorage.getItem('cosmic-panic-url');if(!key||!url||e.key!==key)return;const target=document.activeElement;if(target&&['INPUT','TEXTAREA','SELECT'].includes(target.tagName))return;e.preventDefault();e.stopPropagation();try{window.top.location.assign(url);}catch{window.location.assign(url);}};
    window.addEventListener('keydown',window.__cosmicPanicHandler,true);
  }

  function installStyle(){
    if(document.getElementById('cosmic-settings-engine-style'))return;
    const style=document.createElement('style');style.id='cosmic-settings-engine-style';
    style.textContent=`:root{--cosmic-bg:#061410;--cosmic-accent:#2dccff;--accent:#2dccff}.cosmic-rgb-theme{animation:cosmicRgb 7s linear infinite}@keyframes cosmicRgb{0%{--cosmic-accent:#ff0055;--accent:#ff0055}33%{--cosmic-accent:#00ff88;--accent:#00ff88}66%{--cosmic-accent:#0088ff;--accent:#0088ff}100%{--cosmic-accent:#ff0055;--accent:#ff0055}}body.cosmic-interactive-bg{background-color:var(--cosmic-bg)!important}.cosmic-study-cloak-disabled #educational-cloak{display:none!important}body.cosmic-custom-background{background-color:var(--cosmic-bg)!important}`;
    (document.head||document.documentElement).appendChild(style);
  }

  function applyAll(){applyTheme(get('cosmic-theme','default'));applyCustomization();applyBackground();applyCloak();applyStudyCloak();applyCrosshair();applyCursor();applyMusic();applyPanicShortcut();}

  function boot(){
    installStyle();
    window.CosmicSettings={THEMES,TAB_CLOAK_PRESETS,applyTheme,applyCustomization,applyBackground,applyCloak,applyStudyCloak,applyCrosshair,applyCursor,applyMusic,applyPanicShortcut,applyAll};
    applyAll();
    // A newly opened Auto Cloak shell requests the saved tab appearance again
    // after its iframe has loaded, avoiding a lost first postMessage.
    window.addEventListener('message',event=>{
      if(window.top===window||event.source!==window.top||event.origin!==location.origin||
         event.data?.type!=='cosmic-request-tab-cloak')return;
      applyCloak();
    });
    document.addEventListener('pointerdown',enableMusicGesture,true);
    document.addEventListener('keydown',enableMusicGesture,true);
    document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')applyMusic();});
    window.addEventListener('storage',e=>{if(!e.key||e.key.startsWith('cosmic-')||e.key==='savedCloak'||e.key==='disableStudyCloak')applyAll();});
  }

  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();
