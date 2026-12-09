(function () {
  const THEMES={default:{label:'Cosmic Default',bg:'#061410',accent:'#2dccff'},crimson:{label:'Crimson',bg:'#0d0606',accent:'#ff3b3b'},purple:{label:'NXOS Purple',bg:'#0b0813',accent:'#8b00ff'},cyan:{label:'Cyber Cyan',bg:'#041018',accent:'#00f2ff'},emerald:{label:'Matrix Green',bg:'#04140c',accent:'#00ff88'},midnight:{label:'Midnight',bg:'#000000',accent:'#888888'},ocean:{label:'Ocean',bg:'#051425',accent:'#0088ff'},amber:{label:'Amber',bg:'#1a1005',accent:'#ffb020'},rose:{label:'Rose',bg:'#1a0a12',accent:'#ff5ca8'},vampire:{label:'Vampire',bg:'#0d0202',accent:'#ff0000'},forest:{label:'Forest',bg:'#030c05',accent:'#00cc44'},cyberpunk:{label:'Cyberpunk',bg:'#1c0024',accent:'#fcee0a'},toxic:{label:'Toxic',bg:'#0f1402',accent:'#a3ff00'},solar:{label:'Solar',bg:'#140700',accent:'#ff5500'},ice:{label:'Ice',bg:'#0f191c',accent:'#00f3ff'},arcade:{label:'Arcade',bg:'#120421',accent:'#ff007f'},bubblegum:{label:'Bubblegum',bg:'#3d2b34',accent:'#ffb7b2'},desert:{label:'Desert Strike',bg:'#211e14',accent:'#d4af37'},royal:{label:'Royal Luxury',bg:'#1b0a24',accent:'#ffd700'},ghost:{label:'Ghostly',bg:'#1d242a',accent:'#708090'},espresso:{label:'Cocoa Espresso',bg:'#1c140f',accent:'#875c36'},copper:{label:'Chrono Copper',bg:'#241610',accent:'#b87333'},eclipse:{label:'Crimson Eclipse',bg:'#101017',accent:'#800020'},cotton:{label:'Cotton Candy',bg:'#1b2836',accent:'#ffa6c9'},moonlight:{label:'Moonlight',bg:'#101420',accent:'#7b92b5'},neon:{label:'Neon Pulse',bg:'#090314',accent:'#00ffef'},rgb:{label:'Fading RGB',bg:'#050505',accent:'#00ffef'},matrix:{label:'Matrix Rain',bg:'#000000',accent:'#00ff00'},cosmic:{label:'Cosmic Void',bg:'#0b0414',accent:'#7f00ff'},magma:{label:'Magma Core',bg:'#260f02',accent:'#ff3b00'},glacial:{label:'Glacial Shard',bg:'#122028',accent:'#7fe9ff'},titanium:{label:'Industrial Titanium',bg:'#161618',accent:'#c0c0c0'},aurora:{label:'Aurora Sky',bg:'#0c1520',accent:'#00ffa6'},starforge:{label:'Starforge',bg:'#140024',accent:'#ff00c8'},lab:{label:'Laboratory Sterile',bg:'#181b20',accent:'#c8e6ff'},dragon:{label:'Dragon Scale',bg:'#141c10',accent:'#cc0000'},storm:{label:'Stormfront',bg:'#111923',accent:'#8bb8ff'}};
  const get=(key,fallback)=>localStorage.getItem(key)??fallback;
  const root=document.documentElement;
  const originalTitle=document.title||'Cosmic';
  let originalFaviconLinks=null;
  const originalFaviconMeta=new WeakMap();
  let generatedCloakIcon=null;
  let activeCloakIconUrl='';
  let activeCloakFallbackUrl='';
  let activeCloakIconSeq=0;
  function makeBrandedSvgIcon(bg,content){
    const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="${bg}"/>${content}</svg>`;
    return 'data:image/svg+xml;charset=UTF-8,'+encodeURIComponent(svg);
  }
  const GOOGLE_PNG='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAA10lEQVR42u2XMQ7CMAxFu/RGcIFyBM7EXTgEp2GqOjGwMYBgiiLH/na+pVTC0t+qvpc0TZxp2lPd18cbSSrYKqqIB0wXiYJbIjT4djqq6ZZowS2wJQJJsOBhCSZck4BHz4ars+CBtwp5RpwFafSv2/wLCi8l3L9mC14GebF3f3AJsIsmsFyecP4C+xU4XM/uRdYt8IXW6YGbArWEJIBIoHBxN0QENInQ94/MQpnI4lNPxLp6BeDjWGtIogLUrsgrkNIXSiIWOKUzTm/Lh7iYDHE1G+Zymlkf5WK0v7YyhmQAAAAASUVORK5CYII=';
  // One shared preset registry drives both Settings cards and the live tab favicon.
  // Keep the legacy "google" id so existing saved preferences continue to work.
  const TAB_CLOAK_PRESETS = Object.freeze({
    google: {
      label: 'Google Search',
      description: 'Tab title: Google Search',
      url: 'https://www.google.com/',
      title: 'Google Search',
      icon: 'https://www.google.com/favicon.ico',
      fallbackIcon: GOOGLE_PNG,
      accent: '#4285f4',
      iconClass: 'fa-magnifying-glass'
    },
    classroom: {
      label: 'Google Classroom',
      description: 'Tab title: Home',
      url: 'https://classroom.google.com/',
      title: 'Home',
      icon: 'https://ssl.gstatic.com/classroom/ic_product_classroom_32.png',
      fallbackIcon: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAAcElEQVR42mNgGAU4wJctDP+piQfMYpIcQmvLCToCpoB/bgRNMF4HILuQ1g7A6ohRB5DjAGRAdwdgA3RzAD4w6oCRkQZGdi4gBtDMAaQAqjuAHDDqgNHqeGQ6AF96INgwpZcDBm+zfMA7JoOiazbiAAAXWnPTc/ffOwAAAABJRU5ErkJggg==',
      accent: '#1967d2',
      iconClass: 'fa-chalkboard'
    },
    drive: {
      label: 'Google Drive',
      description: 'Tab title: Home- Google Drive',
      url: 'https://drive.google.com/',
      title: 'Home- Google Drive',
      icon: 'https://ssl.gstatic.com/images/branding/product/2x/hh_drive_36dp.png',
      fallbackIcon: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAAoElEQVR42t3Xuw2AMAxAwTTU7MQULMQYbMJYdBRBFKAUjok/ODaWXKJ3AoFISp4nK02XKAuTjaZrvIoICTi24VkRQBoXI6gXjusMAqiImIArfq8UEQ9QxjUQJAAUxwAtCBVA7ZVUBWBx7LvwhogBaIlzEf4BlDgHgQJqcS4AQqCAadnVtxnwRRxC+AWYPwKru/C/n9KwZwO/RzMXh1PrOQGJzrG2AYv27wAAAABJRU5ErkJggg==',
      accent: '#0f9d58',
      iconClass: 'fa-hard-drive'
    },
    mail: {
      label: 'Google',
      description: 'Tab title: Google',
      url: 'https://google.com/',
      title: 'Google',
      icon: 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcQ-F3_6hB9cUkv5vxi_GjFofm5vzlirScxhq6A6x3R_XdlkCr0lhjO4p04&s=10',
      fallbackIcon: GOOGLE_PNG,
      accent: '#4285f4',
      iconClass: 'fa-envelope'
    },
    canvas: {
      label: 'Canvas',
      description: 'Tab title: Canvas LMS',
      url: 'https://forsyth.instructure.com/',
      title: 'Canvas LMS',
      icon: 'https://du11hjcvx0uqb.cloudfront.net/dist/images/favicon-e10d657a73.ico',
      fallbackIcon: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAAvklEQVR42tWXwQ2AIAxF2cch3H8MPXl0A01MSIzS9ltK+iXhIEH+o6WllPKntm77gfShwlYLBUFFLZhh4ss8XT0cAtl1FUcgKkiYuAcAgmiZXRLRAKRx0x2a+HNBdLwFAZveWgxxTeufJsQXAGnXbgAt5DQzW9+SxV5noSfZ9CQpV9xHzVMBEL8jAHA03AE8J98TEbwA6S6gOIQpYZiaiNJTMcVllH4dUxQk6SUZRVFKUZZTPEwonmY0j9OR7QS9vAxDOfgXjgAAAABJRU5ErkJggg==',
      accent: '#e66000',
      iconClass: 'fa-layer-group'
    },
    clever: {
      label: 'Clever',
      description: 'Tab title: Clever | Portal',
      url: 'https://clever.com/',
      title: 'Clever | Portal',
      icon: 'https://assets.clever.com/favicon.ico',
      fallbackIcon: makeBrandedSvgIcon('#2563eb','<text x="32" y="45" text-anchor="middle" font-family="Arial,sans-serif" font-size="38" font-weight="800" fill="#fff">C</text>'),
      accent: '#2563eb',
      iconClass: 'fa-graduation-cap'
    },
    khan: {
      label: 'Khan Academy',
      description: 'Tab title: Dashboard | Khan Academy',
      url: 'https://www.khanacademy.org/',
      title: 'Dashboard | Khan Academy',
      icon: 'https://cdn.kastatic.org/images/favicon.ico',
      fallbackIcon: makeBrandedSvgIcon('#0a2a66','<path d="M32 14c9 5 14 14 14 24 0 6-5 12-14 12s-14-6-14-12c0-10 5-19 14-24z" fill="#14bf96"/><circle cx="32" cy="24" r="4.5" fill="#fff"/>'),
      accent: '#14bf96',
      iconClass: 'fa-leaf'
    },
    docs: {
      label: 'Google Docs',
      description: 'Tab title: Untitled document - Google Docs',
      url: 'https://docs.google.com/',
      title: 'Untitled document - Google Docs',
      icon: 'https://ssl.gstatic.com/docs/documents/images/kix-favicon-2023q4.ico',
      fallbackIcon: makeBrandedSvgIcon('#4285f4','<rect x="18" y="20" width="28" height="4" rx="2" fill="#fff"/><rect x="18" y="30" width="28" height="4" rx="2" fill="#fff"/><rect x="18" y="40" width="20" height="4" rx="2" fill="#fff"/>'),
      accent: '#4285f4',
      iconClass: 'fa-file-lines'
    },
    slides: {
      label: 'Google Slides',
      description: 'Tab title: Untitled presentation - Google Slides',
      url: 'https://docs.google.com/presentation/',
      title: 'Untitled presentation - Google Slides',
      icon: 'https://ssl.gstatic.com/docs/presentations/images/favicon-2023q4.ico',
      fallbackIcon: makeBrandedSvgIcon('#f4b400','<rect x="14" y="18" width="36" height="28" rx="4" fill="none" stroke="#fff" stroke-width="4"/><rect x="20" y="25" width="24" height="14" rx="2" fill="#fff"/>'),
      accent: '#f4b400',
      iconClass: 'fa-display'
    },
    sheets: {
      label: 'Google Sheets',
      description: 'Tab title: Untitled spreadsheet - Google Sheets',
      url: 'https://docs.google.com/spreadsheets/',
      title: 'Untitled spreadsheet - Google Sheets',
      icon: 'https://ssl.gstatic.com/docs/spreadsheets/images/favicon-2023q4.ico',
      fallbackIcon: makeBrandedSvgIcon('#0f9d58','<rect x="15" y="17" width="34" height="30" rx="3" fill="none" stroke="#fff" stroke-width="4"/><line x1="15" y1="27" x2="49" y2="27" stroke="#fff" stroke-width="3.5"/><line x1="15" y1="37" x2="49" y2="37" stroke="#fff" stroke-width="3.5"/><line x1="29" y1="17" x2="29" y2="47" stroke="#fff" stroke-width="3.5"/>'),
      accent: '#0f9d58',
      iconClass: 'fa-table'
    },
    desmos: {
      label: 'Desmos Graphing',
      description: 'Tab title: Desmos | Graphing Calculator',
      url: 'https://www.desmos.com/calculator',
      title: 'Desmos | Graphing Calculator',
      icon: 'https://www.desmos.com/assets/img/apps/graphing/favicon.ico',
      fallbackIcon: makeBrandedSvgIcon('#1a73e8','<path d="M12 44 Q24 14 34 32 T52 18" fill="none" stroke="#fff" stroke-width="4.5" stroke-linecap="round"/>'),
      accent: '#2f72dc',
      iconClass: 'fa-chart-line'
    },
    edpuzzle: {
      label: 'Edpuzzle',
      description: 'Tab title: Edpuzzle',
      url: 'https://edpuzzle.com/',
      title: 'Edpuzzle',
      icon: 'https://edpuzzle.com/favicon.ico',
      fallbackIcon: makeBrandedSvgIcon('#2563eb','<text x="32" y="45" text-anchor="middle" font-family="Arial,sans-serif" font-size="36" font-weight="800" fill="#fff">e</text>'),
      accent: '#2563eb',
      iconClass: 'fa-puzzle-piece'
    },
    ixl: {
      label: 'IXL Learning',
      description: 'Tab title: IXL | Math, Language Arts, Science',
      url: 'https://www.ixl.com/',
      title: 'IXL | Math, Language Arts, Science',
      icon: 'https://www.ixl.com/favicon.ico',
      fallbackIcon: makeBrandedSvgIcon('#54b728','<text x="32" y="41" text-anchor="middle" font-family="Arial,sans-serif" font-size="24" font-weight="900" fill="#fff">IXL</text>'),
      accent: '#54b728',
      iconClass: 'fa-square-check'
    },
    schoology: {
      label: 'Schoology',
      description: 'Tab title: Home | Schoology',
      url: 'https://app.schoology.com/',
      title: 'Home | Schoology',
      icon: 'https://asset-cdn.schoology.com/sites/all/themes/schoology_theme/favicon.ico',
      fallbackIcon: makeBrandedSvgIcon('#0284c7','<circle cx="32" cy="32" r="21" fill="none" stroke="#fff" stroke-width="3.5"/><text x="32" y="42" text-anchor="middle" font-family="Arial,sans-serif" font-size="29" font-weight="800" fill="#fff">S</text>'),
      accent: '#0284c7',
      iconClass: 'fa-school'
    },
    wikipedia: {
      label: 'Wikipedia',
      description: 'Tab title: Wikipedia, the free encyclopedia',
      url: 'https://en.wikipedia.org/',
      title: 'Wikipedia, the free encyclopedia',
      icon: 'https://en.wikipedia.org/static/favicon/wikipedia.ico',
      fallbackIcon: makeBrandedSvgIcon('#f8fafc','<rect x="2" y="2" width="60" height="60" rx="12" fill="none" stroke="#cbd5e1" stroke-width="3"/><text x="32" y="44" text-anchor="middle" font-family="Georgia,serif" font-size="34" font-weight="700" fill="#0f172a">W</text>'),
      accent: '#3366cc',
      iconClass: 'fa-book-open'
    },
    brainly: {
      label: 'Brainly',
      description: 'Tab title: Brainly - Homework Help',
      url: 'https://brainly.com/',
      title: 'Brainly - Homework Help',
      icon: 'https://brainly.com/favicon.ico',
      fallbackIcon: makeBrandedSvgIcon('#0f172a','<text x="32" y="44" text-anchor="middle" font-family="Arial,sans-serif" font-size="36" font-weight="900" fill="#4ade80">B</text>'),
      accent: '#0ea5e9',
      iconClass: 'fa-brain'
    },
    gimkit: {
      label: 'Gimkit',
      description: 'Tab title: Gimkit - live learning game show',
      url: 'https://www.gimkit.com/',
      title: 'Gimkit - live learning game show',
      icon: 'https://www.gimkit.com/favicon.ico',
      fallbackIcon: makeBrandedSvgIcon('#1e1b4b','<text x="32" y="45" text-anchor="middle" font-family="Arial,sans-serif" font-size="36" font-weight="800" fill="#a5b4fc">G</text>'),
      accent: '#4f46e5',
      iconClass: 'fa-bolt'
    },
    blooket: {
      label: 'Blooket',
      description: 'Tab title: Blooket',
      url: 'https://www.blooket.com/',
      title: 'Blooket',
      icon: 'https://www.blooket.com/favicon.ico',
      fallbackIcon: makeBrandedSvgIcon('#0bc2cf','<text x="32" y="45" text-anchor="middle" font-family="Arial,sans-serif" font-size="36" font-weight="900" fill="#fff">B</text>'),
      accent: '#0891b2',
      iconClass: 'fa-cubes'
    },
    quizlet: {
      label: 'Quizlet',
      description: 'Tab title: Quizlet: Study Tools & Flashcards',
      url: 'https://quizlet.com/',
      title: 'Quizlet: Study Tools & Flashcards',
      icon: 'https://quizlet.com/favicon.ico',
      fallbackIcon: makeBrandedSvgIcon('#4255ff','<text x="32" y="44" text-anchor="middle" font-family="Arial,sans-serif" font-size="36" font-weight="800" fill="#fff">Q</text>'),
      accent: '#4255ff',
      iconClass: 'fa-clone'
    }
  });
  const CROSSHAIRS={original:['+', '#2dccff'], 'cyan-hud':['⊕','#00f2ff'], 'red-reticle':['⊙','#ff3b3b'], 'gold-lock':['✣','#ffd700'], 'minimal-dot':['•','#ffffff'], 'neon-pulse':['✦','#00ffef'], 'mono-sharp':['×','#ffffff'], 'purple-tactical':['⊹','#a855f7']};
  let cloakObserver=null;
  let lastAppliedCloak=null;
  let musicReady=false;

  function applyTheme(name){
    const key=Object.prototype.hasOwnProperty.call(THEMES,name)?name:'default',t=THEMES[key];
    localStorage.setItem('cosmic-theme',key); root.dataset.cosmicTheme=key;
    const customAccent=get('cosmic-custom-accent','').trim();
    const accent=/^#[0-9a-f]{6}$/i.test(customAccent)?customAccent:t.accent;
    const mode=window.CosmicColorMode?.getMode()||(get('cosmic-color-mode','dark')==='light'?'light':'dark');
    const background=mode==='light'?'#eef5f8':t.bg;
    root.dataset.cosmicColorMode=mode;
    root.style.setProperty('--cosmic-bg',background); root.style.setProperty('--cosmic-accent',accent); root.style.setProperty('--accent',accent);
    root.style.setProperty('--card-border',accent+'66'); root.style.setProperty('--card-hover',accent+'22'); root.style.setProperty('--bg',background);
    const body=document.body;
    if(body){body.dataset.cosmicTheme=key;body.dataset.cosmicColorMode=mode;body.style.setProperty('--cosmic-bg',background);body.style.setProperty('--cosmic-accent',accent);body.style.setProperty('--accent',accent);}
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
    if(image)layers.push(root.dataset.cosmicColorMode==='light'?'linear-gradient(rgba(255,255,255,.85),rgba(255,255,255,.85))':'linear-gradient(rgba(0,0,0,.48),rgba(0,0,0,.48))',`url("${image}")`);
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
    const links=Array.from(document.querySelectorAll('link[rel~="icon"],link[rel="apple-touch-icon"]'));
    originalFaviconLinks=new Map(
      links.map(link=>{
        originalFaviconMeta.set(link,{type:link.getAttribute('type'),sizes:link.getAttribute('sizes')});
        return [link,link.getAttribute('href')];
      })
    );
  }

  function writeLinkHref(links,targetHref){
    links.forEach(link=>{
      if(!originalFaviconLinks.has(link)){
        originalFaviconLinks.set(link,link.getAttribute('href'));
        originalFaviconMeta.set(link,{type:link.getAttribute('type'),sizes:link.getAttribute('sizes')});
      }
      link.dataset.cosmicCloak='true';
      link.removeAttribute('type');
      link.removeAttribute('sizes');
      if(link.getAttribute('href')!==targetHref)link.href=targetHref;
    });
  }

  function setDocumentFavicon(href,fallbackHref){
    rememberOriginalFavicons();
    let links=Array.from(document.querySelectorAll('link[rel~="icon"],link[rel="apple-touch-icon"]'));
    if(!links.length){
      generatedCloakIcon=document.createElement('link');
      generatedCloakIcon.rel='icon';
      generatedCloakIcon.dataset.cosmicCloak='true';
      document.head.appendChild(generatedCloakIcon);
      links=[generatedCloakIcon];
      originalFaviconLinks.set(generatedCloakIcon,null);
    }
    const seq=++activeCloakIconSeq;
    const safeFallback=typeof fallbackHref==='string'&&fallbackHref?fallbackHref:'';
    activeCloakIconUrl=href||'';
    activeCloakFallbackUrl=safeFallback||activeCloakIconUrl;
    if(!href||href.startsWith('data:image/')||typeof Image!=='function'){
      writeLinkHref(links,href||safeFallback);
      return;
    }
    if(safeFallback)writeLinkHref(links,safeFallback);
    else writeLinkHref(links,href);
    links.forEach(link=>{
      link.onerror=safeFallback?()=>{
        if(seq!==activeCloakIconSeq)return;
        link.onerror=null;
        activeCloakIconUrl=safeFallback;
        writeLinkHref(links,safeFallback);
        syncTopLevelTab(true,document.title,safeFallback,safeFallback);
      }:null;
    });
    try{
      const probe=new Image();
      probe.onload=()=>{
        if(seq!==activeCloakIconSeq)return;
        const currentLinks=Array.from(document.querySelectorAll('link[rel~="icon"],link[rel="apple-touch-icon"]'));
        writeLinkHref(currentLinks.length?currentLinks:links,href);
      };
      probe.onerror=()=>{
        if(seq!==activeCloakIconSeq||!safeFallback)return;
        activeCloakIconUrl=safeFallback;
        const currentLinks=Array.from(document.querySelectorAll('link[rel~="icon"],link[rel="apple-touch-icon"]'));
        writeLinkHref(currentLinks.length?currentLinks:links,safeFallback);
      };
      probe.src=href;
    }catch(_){}
  }

  function restoreDocumentFavicons(){
    rememberOriginalFavicons();
    activeCloakIconSeq++;
    activeCloakIconUrl='';
    activeCloakFallbackUrl='';
    originalFaviconLinks.forEach((href,link)=>{
      if(!link.isConnected)return;
      const meta=originalFaviconMeta.get(link);
      if(meta){
        if(meta.type===null)link.removeAttribute('type');else link.setAttribute('type',meta.type);
        if(meta.sizes===null)link.removeAttribute('sizes');else link.setAttribute('sizes',meta.sizes);
      }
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
    const changed=lastAppliedCloak!==cloak;
    lastAppliedCloak=cloak;
    if(cloak==='none'||!preset){
      document.title=originalTitle;
      if(changed)restoreDocumentFavicons();
      syncTopLevelTab(false,originalTitle,'','');
    }else{
      document.title=preset.title;
      const fallbackIcon=preset.fallbackIcon||makeCloakIcon(preset.accent);
      const iconUrl=preset.icon||fallbackIcon;
      if(changed)setDocumentFavicon(iconUrl,fallbackIcon);
      syncTopLevelTab(true,preset.title,iconUrl,fallbackIcon);
    }
    if(!cloakObserver){
      cloakObserver=new MutationObserver(()=>{
        const activeCloak=get('savedCloak','none');
        const activePreset=TAB_CLOAK_PRESETS[activeCloak];
        if(activeCloak==='none'||!activePreset)return;
        if(document.title!==activePreset.title)document.title=activePreset.title;
        const fallbackIcon=activePreset.fallbackIcon||makeCloakIcon(activePreset.accent);
        const activeIconUrl=activeCloakIconUrl||activePreset.icon||fallbackIcon;
        const allowed=new Set([activeIconUrl,fallbackIcon].filter(Boolean));
        const links=Array.from(document.querySelectorAll('link[rel~="icon"]'));
        if(!links.length||links.some(link=>!allowed.has(link.getAttribute('href')))){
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

  const engineSrc=document.currentScript?.src || new URL('/settings/settings-engine.js',location.origin).href;
  function installStyle(){
    if(document.getElementById('cosmic-settings-engine-style'))return;
    const style=document.createElement('style');style.id='cosmic-settings-engine-style';
    style.textContent=`:root{--cosmic-bg:#061410;--cosmic-accent:#2dccff;--accent:#2dccff}.cosmic-rgb-theme{animation:cosmicRgb 7s linear infinite}@keyframes cosmicRgb{0%{--cosmic-accent:#ff0055;--accent:#ff0055}33%{--cosmic-accent:#00ff88;--accent:#00ff88}66%{--cosmic-accent:#0088ff;--accent:#0088ff}100%{--cosmic-accent:#ff0055;--accent:#ff0055}}body.cosmic-interactive-bg{background-color:var(--cosmic-bg)!important}.cosmic-study-cloak-disabled #educational-cloak{display:none!important}body.cosmic-custom-background{background-color:var(--cosmic-bg)!important}`;
    (document.head||document.documentElement).appendChild(style);
    const light=document.createElement('link');light.rel='stylesheet';light.href=new URL('settings-light.css?v=2',engineSrc).href;
    (document.head||document.documentElement).appendChild(light);
  }

  function applyAll(){applyTheme(get('cosmic-theme','default'));applyCustomization();applyBackground();applyCloak();applyStudyCloak();applyCrosshair();applyCursor();applyMusic();applyPanicShortcut();}

  function boot(){
    installStyle();
    window.CosmicSettings={THEMES,TAB_CLOAK_PRESETS,applyTheme,applyCustomization,applyBackground,applyCloak,applyStudyCloak,applyCrosshair,applyCursor,applyMusic,applyPanicShortcut,applyAll};
    applyAll();
    const refreshTheme=()=>{applyTheme(get('cosmic-theme','default'));applyBackground();};
    window.addEventListener('cosmic-color-mode-changed',refreshTheme);
    if(!window.CosmicColorMode){
      const colorMode=document.createElement('script');
      colorMode.src=new URL('color-mode.js?v=2',engineSrc).href;
      colorMode.setAttribute('data-mode-only','');
      document.head.appendChild(colorMode);
    }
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

  // Apply a saved title before deferred page scripts or slow resources finish.
  if(get('savedCloak','none')!=='none')applyCloak();
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();
