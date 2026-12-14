/* Download/session protocol adapted from Ultimate-Guy/music (Apache-2.0),
 * js/source-picker.js and js/playback-session.js. No remote player code is run.
 */
(() => {
  'use strict';
  const origin='https://apiv2.monochrome.st';
  const max=96*1024*1024;
  const validId=id=>typeof id==='string'&&/^(?:\d{1,25}|x:[A-Za-z0-9_-]{1,128})$/.test(id);
  const formats={'audio/mpeg':'mp3','audio/flac':'flac','audio/x-flac':'flac','audio/wav':'wav','audio/x-wav':'wav','audio/mp4':'m4a','audio/aac':'aac','audio/ogg':'ogg','audio/webm':'weba'};
  let session, until=0, script, pending;
  async function verify(){
    const config=await fetch('/api/music/download-config',{credentials:'same-origin',signal:AbortSignal.timeout(8000)});
    if(!config.ok)throw new Error('Could not check the provider download configuration.');
    const {playbackSiteKey:key}=await config.json();
    if(typeof key!=='string'||!/^[0-9A-Za-z_-]{12,80}$/.test(key))throw new Error('This song needs Monochrome verification, but no site key is configured for Cosmic.');
    if(!window.turnstile){
      script??=new Promise((resolve,reject)=>{
        const el=document.createElement('script');
        el.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
        el.async=true;el.onload=resolve;el.onerror=()=>{el.remove();reject(new Error('Could not load the provider verification.'));};
        document.head.append(el);
      }).catch(error=>{script=null;throw error;});
      await Promise.race([script,new Promise((_,reject)=>setTimeout(()=>reject(new Error('Provider verification did not load.')),10000))]);
    }
    if(!window.turnstile)throw new Error('Provider verification is unavailable.');
    const box=document.createElement('div');box.className='provider-verification';document.body.append(box);
    let widget,timer;
    try{
      const token=await new Promise((resolve,reject)=>{
        const unavailable=()=>reject(new Error('Monochrome could not verify this browser for downloading.'));
        timer=setTimeout(unavailable,45000);
        widget=window.turnstile.render(box,{sitekey:key,appearance:'interaction-only',callback:resolve,'error-callback':unavailable,'timeout-callback':unavailable});
      });
      const response=await fetch(origin+'/session',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token}),credentials:'omit',redirect:'error',signal:AbortSignal.timeout(10000)});
      if(!response.ok)throw new Error('Monochrome did not authorize the download session.');
      const data=await response.json();
      if(typeof data.session!=='string'||!data.session||data.session.length>4096)throw new Error('Monochrome did not provide a download session.');
      session=data.session;until=Number(data.expires)*1000||0;
      return session;
    }finally{clearTimeout(timer);if(widget!==undefined)window.turnstile.remove(widget);box.remove();}
  }
  async function openFile(id,signal){
    const url=new URL(`${origin}/listen/${encodeURIComponent(id)}`);
    // This is the same full-file endpoint used by the fork's download action.
    // Do not send Range headers, forge Origin, or work around authorization.
    url.searchParams.set('q','high');
    if(until>Date.now()+30000&&session)url.searchParams.set('s',session);
    const options={cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal};
    let response=await fetch(url,options);
    if(response.status===401||response.status===403){
      await response.body?.cancel();
      session=null;until=0;
      pending??=verify().finally(()=>{pending=null;});
      url.searchParams.set('s',await pending);
      response=await fetch(url,options);
    }
    return response;
  }
  async function download(row,onProgress=()=>{}){
    if(!validId(row.id))throw new Error('Invalid Monochrome recording.');
    const response=await openFile(row.id,AbortSignal.timeout(150000));
    const type=(response.headers.get('Content-Type')||'').split(';')[0].trim().toLowerCase();
    const extension=formats[type];
    const header=response.headers.get('Content-Length'),expected=header===null?null:Number(header);
    if(response.status!==200||!extension||!response.body||response.headers.has('Content-Range')||(expected!==null&&(!Number.isSafeInteger(expected)||expected<1||expected>max))){
      await response.body?.cancel();
      if(response.status===401||response.status===403)throw new Error('Monochrome did not authorize this download.');
      if(response.status===429)throw new Error('Monochrome is limiting downloads. Try again later.');
      throw new Error('Monochrome did not return a downloadable audio file for this song.');
    }
    const reader=response.body.getReader(),chunks=[];
    let bytes=0;
    try{
      while(true){
        const {done,value}=await reader.read();if(done)break;
        bytes+=value.byteLength;
        if(bytes>max){await reader.cancel();throw new Error('This song exceeds the 96 MiB download limit.');}
        chunks.push(value);onProgress(bytes,expected);
      }
    }finally{reader.releaseLock();}
    if(!bytes||(expected!==null&&bytes!==expected))throw new Error('The song download was incomplete.');
    const file=new File(chunks,`${row.artist} - ${row.title}.${extension}`,{type});
    Object.defineProperty(file,'cosmicSourceKey',{value:`monochrome/${row.id}`});
    return file;
  }
  window.CosmicMonochrome=Object.freeze({download});
})();
